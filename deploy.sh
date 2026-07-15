#!/usr/bin/env bash
#
# deploy.sh — Deploy the Meraki mock API to a remote Docker VM and expose it to
# Grafana Cloud through Private Datasource Connect (PDC), then provision the
# Infinity datasource + topology dashboard on the Cloud stack.
#
# Flow:
#   1. Build & run the mock API container on the VM (via SSH + Docker).
#   2. Mint a PDC signing token for the stack (grafana.com Access Policies API).
#   3. Run the grafana/pdc-agent container on the VM (same Docker network as the
#      API) so Cloud can reach the private API.
#   4. Install the Infinity plugin + create the PDC-routed datasource on Cloud.
#   5. Push the dashboard (URLs rewritten to the API's in-network address).
#
# Usage:
#   ./deploy.sh [all|api|pdc|provision]     (default: all)
#
# Prereqes: gcx (authenticated to the stack), ssh access to the VM, python3.

set -euo pipefail

# Load secrets from .env (if present) so tokens stay out of the script and repo.
# See .env.example for what to put there.
_SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -f "$_SCRIPT_DIR/.env" ]; then set -a; . "$_SCRIPT_DIR/.env"; set +a; fi

# ============================================================================
# CONFIG — edit these
# ============================================================================

# --- Grafana Cloud stack ---
GRAFANA_URL="https://codersandbox.grafana.net"   # stack URL
STACK_SLUG="codersandbox"                         # stack slug
STACK_ID="1293994"                                # hosted-grafana id (== gcloud-hosted-grafana-id)
STACK_REGION="prod-eu-west-2"                      # stack region (grafana.com API region param)

# --- PDC (Private Datasource Connect) ---
# The pdc-agent "-cluster" value. It's shown in the stack under:
#   Connections > Private data source connections > Configuration Details.
# Newer/BYOC clusters use the regional dot format; older ones the flat dash
# format. Defaults to the region slug, which is correct for most stacks.
PDC_CLUSTER="prod-eu-west-2"
PDC_AGENT_IMAGE="grafana/pdc-agent:latest"

# A pre-existing PDC signing token. If set, token creation is skipped.
PDC_TOKEN="${PDC_TOKEN:-}"

# grafana.com Access Policy token used to MINT the PDC token. Needs scopes:
#   accesspolicies:read, accesspolicies:write, accesspolicies:delete
# Create one at: https://grafana.com/orgs/<org>/access-policies
# Only required when PDC_TOKEN is empty. Never hard-code it in the repo — pass
# it in the environment:  GCOM_API_TOKEN=glc_xxx ./deploy.sh
GCOM_API_TOKEN="${GCOM_API_TOKEN:-}"

# --- Target VM (Docker over SSH) ---
VM_SSH="alain_pham_grafana_com@34.38.212.11"
SSH_OPTS="-o StrictHostKeyChecking=accept-new -o ConnectTimeout=20"
DOCKER_NET="meraki-net"
API_CONTAINER="meraki-mock-api"
API_IMAGE="meraki-mock-api:latest"
API_PORT="4000"                 # also published on the VM so the control page is reachable
PDC_CONTAINER="pdc-agent"
REMOTE_DIR="meraki-mock"        # build context dir on the VM (under \$HOME)

# In-network URL the Cloud datasource reaches THROUGH pdc-agent. Because the
# agent shares DOCKER_NET with the API container, it resolves the container name.
MOCK_API_INTERNAL_URL="http://${API_CONTAINER}:${API_PORT}"

# --- Grafana provisioning ---
DS_NAME="Meraki Mock (PDC)"
DS_UID="meraki-infinity"        # must match the datasource uid used in the dashboard
INFINITY_PLUGIN_ID="yesoreyeram-infinity-datasource"
PLUGIN_VERSION=""               # empty = latest

# ============================================================================
# Internals
# ============================================================================
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DASHBOARD_SRC="${PROJECT_DIR}/grafana/provisioning/dashboards/meraki-topology.json"
GCOM_API="https://grafana.com/api/v1"
STEP="${1:-all}"

c_blue()  { printf '\033[1;34m%s\033[0m\n' "$*"; }
c_green() { printf '\033[1;32m%s\033[0m\n' "$*"; }
c_red()   { printf '\033[1;31m%s\033[0m\n' "$*" >&2; }
die()     { c_red "ERROR: $*"; exit 1; }

remote() { ssh $SSH_OPTS "$VM_SSH" "$@"; }

# gcx api wrapper — uses gcx's configured auth against the stack's Grafana API.
gcx_api() { gcx api "$@"; }

preflight() {
  command -v gcx  >/dev/null || die "gcx not found in PATH"
  command -v ssh  >/dev/null || die "ssh not found in PATH"
  command -v python3 >/dev/null || die "python3 not found in PATH"
  [ -f "$DASHBOARD_SRC" ] || die "dashboard not found: $DASHBOARD_SRC"
  c_green "✔ preflight ok (gcx context: $(gcx config current-context 2>/dev/null))"
}

# ----------------------------------------------------------------------------
# 1. Deploy the mock API on the VM
# ----------------------------------------------------------------------------
deploy_api() {
  c_blue "==> [1/5] Deploying mock API to ${VM_SSH}"
  remote "docker network inspect ${DOCKER_NET} >/dev/null 2>&1 || docker network create ${DOCKER_NET}"

  # Ship the build context and build/run on the VM.
  tar czf - -C "$PROJECT_DIR" Dockerfile src public package.json package-lock.json \
    | remote "rm -rf ~/${REMOTE_DIR} && mkdir -p ~/${REMOTE_DIR} && tar xzf - -C ~/${REMOTE_DIR}"

  remote "cd ~/${REMOTE_DIR} \
    && docker build -t ${API_IMAGE} . \
    && docker rm -f ${API_CONTAINER} >/dev/null 2>&1 || true \
    && docker run -d --name ${API_CONTAINER} --network ${DOCKER_NET} \
         --restart unless-stopped -p ${API_PORT}:${API_PORT} ${API_IMAGE}"

  # Smoke test from inside the VM.
  remote "sleep 2 && curl -fsS http://localhost:${API_PORT}/grafana/status-counts" >/dev/null \
    && c_green "✔ mock API running on the VM (control page: http://${VM_SSH#*@}:${API_PORT})" \
    || die "mock API did not respond on the VM"
}

# ----------------------------------------------------------------------------
# 2. Mint a PDC signing token (grafana.com Access Policies API)
# ----------------------------------------------------------------------------
create_pdc_token() {
  c_blue "==> [2/5] Ensuring PDC signing token"
  if [ -n "$PDC_TOKEN" ]; then
    c_green "✔ using pre-supplied PDC_TOKEN"
    return
  fi
  [ -n "$GCOM_API_TOKEN" ] || die "PDC_TOKEN empty and GCOM_API_TOKEN not set — cannot mint a PDC token.
  Create a grafana.com access-policy token (scopes: accesspolicies:read/write/delete) and re-run:
    GCOM_API_TOKEN=glc_xxx ./deploy.sh"

  # A datasource with plain `enableSecureSocksProxy: true` routes to the stack's
  # DEFAULT PDC network. An agent joins a network by the access policy that
  # signs its token (there is no -network flag), so the token MUST come from the
  # default network's policy — usually named "pdc-<slug>-default". Minting under
  # a brand-new policy makes the agent join a different network the datasource
  # never queries (symptom: "network unreachable" / "no response received").
  PDC_TOKEN="$(GCOM_API_TOKEN="$GCOM_API_TOKEN" STACK_ID="$STACK_ID" STACK_REGION="$STACK_REGION" \
      GCOM_API="$GCOM_API" STACK_SLUG="$STACK_SLUG" python3 - <<'PY'
import os, json, sys, urllib.request, urllib.error, time

api     = os.environ["GCOM_API"]
region  = os.environ["STACK_REGION"]
tok     = os.environ["GCOM_API_TOKEN"]
stack   = os.environ["STACK_ID"]
slug    = os.environ["STACK_SLUG"]
default = f"pdc-{slug}-default"
H = {"Authorization": f"Bearer {tok}", "Content-Type": "application/json"}

def call(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(f"{api}{path}", data=data, headers=H, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        try:    return e.code, json.load(e)
        except Exception: return e.code, {"raw": e.read().decode()[:400]}

st, body = call("GET", f"/accesspolicies?region={region}")
if st != 200:
    sys.exit(f"list accesspolicies failed ({st}): {body}")
items = body.get("items", [])

def scoped_to_stack(i):
    return any(r.get("type") == "stack" and str(r.get("identifier")) == str(stack)
               for r in i.get("realms", []))
def is_pdc(i):
    return "pdc-signing" in " ".join(i.get("scopes", []))

# Prefer the stack's default PDC network policy; else any pdc-signing policy on
# this stack; else create one (first-time PDC setup).
ap = next((i for i in items if i.get("name") == default and scoped_to_stack(i)), None)
if not ap:
    ap = next((i for i in items if is_pdc(i) and scoped_to_stack(i)), None)
if ap:
    sys.stderr.write(f"using PDC network policy: {ap.get('name')}\n")
    ap_id = ap["id"]
else:
    sys.stderr.write(f"no PDC network found — creating {default}\n")
    st, body = call("POST", f"/accesspolicies?region={region}", {
        "name": default, "displayName": f"PDC {slug} default",
        "realms": [{"type": "stack", "identifier": stack, "labelPolicies": []}],
        "scopes": ["pdc-signing:write"],
    })
    if st not in (200, 201):
        sys.exit(f"create accesspolicy failed ({st}): {body}")
    ap_id = body["id"]

tname = f"meraki-pdc-{int(time.time())}"
st, body = call("POST", f"/tokens?region={region}",
                {"accessPolicyId": ap_id, "name": tname, "displayName": tname})
if st not in (200, 201) or "token" not in body:
    sys.exit(f"create token failed ({st}): {body}")
print(body["token"])
PY
)"
  [ -n "$PDC_TOKEN" ] || die "failed to obtain PDC token"
  c_green "✔ PDC token minted (default network)"
}

# ----------------------------------------------------------------------------
# 3. Deploy the pdc-agent on the VM
# ----------------------------------------------------------------------------
deploy_pdc_agent() {
  c_blue "==> [3/5] Deploying pdc-agent to the VM"
  [ -n "$PDC_TOKEN" ] || die "no PDC token available"
  remote "docker rm -f ${PDC_CONTAINER} >/dev/null 2>&1 || true \
    && docker run -d --name ${PDC_CONTAINER} --network ${DOCKER_NET} --restart unless-stopped \
         ${PDC_AGENT_IMAGE} \
         -token '${PDC_TOKEN}' \
         -cluster '${PDC_CLUSTER}' \
         -gcloud-hosted-grafana-id '${STACK_ID}'"
  remote "sleep 3 && docker logs --tail 15 ${PDC_CONTAINER} 2>&1 | sed 's/^/    [pdc-agent] /'" || true
  c_green "✔ pdc-agent started"
}

# Is a plugin loaded on the running instance? Echoes "1" if present, else "0".
plugin_installed() {
  gcx api /api/plugins --jq "[.[] | select(.id==\"$1\")] | length" 2>/dev/null | tr -dc '0-9' | head -c1
}

# Is a plugin registered on the stack per grafana.com? (source of truth; the
# instance may lag by ~1 min after install). Echoes "1"/"0"; "0" if no token.
gcom_plugin_installed() {
  [ -n "$GCOM_API_TOKEN" ] || { echo 0; return; }
  curl -fsS "${GCOM_API%/v1}/instances/${STACK_SLUG}/plugins" \
       -H "Authorization: Bearer ${GCOM_API_TOKEN}" 2>/dev/null \
    | python3 -c "import sys,json; d=json.load(sys.stdin); items=d.get('items',d if isinstance(d,list) else []); print(1 if any(str(i.get('pluginSlug'))=='$1' for i in items) else 0)" 2>/dev/null \
    || echo 0
}

# ----------------------------------------------------------------------------
# Ensure the Infinity datasource plugin is installed on the stack.
# Cloud stacks deny plugin install over the instance API unless the caller has
# the plugins:install RBAC permission, so we try that first (works for admin
# tokens) and fall back to the grafana.com instances plugins API. Verification
# accepts grafana.com as the source of truth, because a freshly-installed plugin
# can take ~1 minute to load into the running instance.
# ----------------------------------------------------------------------------
ensure_infinity_plugin() {
  if [ "$(plugin_installed "$INFINITY_PLUGIN_ID")" = "1" ]; then
    c_green "✔ Infinity plugin already installed"
    return
  fi
  if [ "$(gcom_plugin_installed "$INFINITY_PLUGIN_ID")" = "1" ]; then
    c_green "✔ Infinity plugin installed on the stack (still loading into the instance — may take ~1 min)"
    return
  fi
  c_blue "   Infinity plugin not installed — installing (${INFINITY_PLUGIN_ID})"

  # Attempt 1: instance API via gcx (succeeds if the gcx token has plugins:install).
  if gcx api "/api/plugins/${INFINITY_PLUGIN_ID}/install" -d "{\"version\":\"${PLUGIN_VERSION}\"}" >/dev/null 2>&1; then
    c_green "   install requested via gcx (instance API)"
  # Attempt 2: grafana.com instances plugins API (needs a token with stack-plugins:write).
  # HTTP 409 means it is already installed — treat as success.
  elif [ -n "$GCOM_API_TOKEN" ]; then
    local code
    code="$(curl -s -o /dev/null -w '%{http_code}' -X POST \
        "${GCOM_API%/v1}/instances/${STACK_SLUG}/plugins" \
        -H "Authorization: Bearer ${GCOM_API_TOKEN}" -H "Content-Type: application/json" \
        -d "{\"plugin\":\"${INFINITY_PLUGIN_ID}\",\"version\":\"${PLUGIN_VERSION}\"}")"
    case "$code" in
      200|201|409) c_green "   install accepted via grafana.com API (HTTP ${code})" ;;
      *)           c_red   "   grafana.com install returned HTTP ${code}" ;;
    esac
  fi

  # Verify: accept either the instance loading it or grafana.com confirming it.
  for _ in $(seq 1 20); do
    if [ "$(plugin_installed "$INFINITY_PLUGIN_ID")" = "1" ]; then
      c_green "✔ Infinity plugin installed and loaded"; return
    fi
    if [ "$(gcom_plugin_installed "$INFINITY_PLUGIN_ID")" = "1" ]; then
      c_green "✔ Infinity plugin installed on the stack (loading into the instance — may take ~1 min)"; return
    fi
    sleep 3
  done

  die "Infinity plugin is still not installed. The available credentials lack
  permission to install plugins. Fix one of:
    - grant the gcx user the 'plugins:install' role on the stack, or
    - set GCOM_API_TOKEN to a grafana.com token with 'stack-plugins:write', or
    - install it manually at ${GRAFANA_URL}/plugins/${INFINITY_PLUGIN_ID}
      (or the grafana.com Cloud portal > ${STACK_SLUG} > Plugins),
  then re-run: ./deploy.sh provision"
}

# ----------------------------------------------------------------------------
# 4 & 5. Provision the datasource + dashboard on Grafana Cloud
# ----------------------------------------------------------------------------
provision_cloud() {
  c_blue "==> [4/5] Ensuring Infinity plugin + PDC datasource on ${STACK_SLUG}"
  ensure_infinity_plugin

  # Recreate the datasource so the run is idempotent.
  gcx_api "/api/datasources/uid/${DS_UID}" -X DELETE >/dev/null 2>&1 || true
  local ds_payload
  ds_payload="$(DS_NAME="$DS_NAME" DS_UID="$DS_UID" PLUGIN="$INFINITY_PLUGIN_ID" python3 - <<'PY'
import os, json
print(json.dumps({
    "name": os.environ["DS_NAME"],
    "uid":  os.environ["DS_UID"],
    "type": os.environ["PLUGIN"],
    "access": "proxy",
    "isDefault": False,
    # enableSecureSocksProxy routes this datasource's traffic through PDC.
    "jsonData": {"enableSecureSocksProxy": True},
}))
PY
)"
  echo "$ds_payload" | gcx_api "/api/datasources" -d @- >/dev/null \
    && c_green "✔ datasource '${DS_NAME}' created (PDC-routed, uid=${DS_UID})" \
    || die "datasource creation failed"

  c_blue "==> [5/5] Pushing dashboard"
  # Rewrite the dashboard's query URLs to the in-network API address and wrap
  # it for the dashboards API.
  local dash_file
  dash_file="$(mktemp)"
  SRC="$DASHBOARD_SRC" INTERNAL_URL="$MOCK_API_INTERNAL_URL" DS_UID="$DS_UID" python3 - "$dash_file" <<'PY'
import os, json, sys
src   = json.load(open(os.environ["SRC"]))
raw   = json.dumps(src).replace("http://api:4000", os.environ["INTERNAL_URL"])
dash  = json.loads(raw)
dash["id"] = None            # let Grafana assign an id
dash.pop("version", None)
json.dump({"dashboard": dash, "overwrite": True, "folderUid": ""}, open(sys.argv[1], "w"))
PY
  gcx_api "/api/dashboards/db" -d "@${dash_file}" >/dev/null \
    && c_green "✔ dashboard pushed" || die "dashboard push failed"
  rm -f "$dash_file"

  c_green "✔ Open: ${GRAFANA_URL}/d/meraki-topology"
}

# ============================================================================
# Run
# ============================================================================
preflight
case "$STEP" in
  api)        deploy_api ;;
  pdc)        create_pdc_token; deploy_pdc_agent ;;
  provision)  provision_cloud ;;
  all)        deploy_api; create_pdc_token; deploy_pdc_agent; provision_cloud ;;
  *)          die "unknown step '$STEP' (use: all|api|pdc|provision)" ;;
esac
c_green "Done."
