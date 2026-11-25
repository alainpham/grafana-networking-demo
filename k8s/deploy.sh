#!/bin/sh
# Deploys the Meraki mock API and the PDC agent to a Kubernetes cluster reached over SSH.
#   ./k8s/deploy.sh                 -> target $DVM, else $dvm (user@host running kubectl)
#
# Needs PDC_TOKEN in .env (git-ignored): a PDC signing token for the PDC network the Cloud
# datasource "Meraki Mock (PDC)" uses. Get one in Grafana Cloud:
#   Connections > Private data source connections > (that network) > Configuration details
#   > "Generate token". Then add the line PDC_TOKEN=... to .env.
set -eu
cd "$(dirname "$0")/.."

HOST="${DVM:-${dvm:-}}"
[ -n "$HOST" ] || { echo "Set dvm (or DVM) to user@host of the VM" >&2; exit 1; }
STACK_ID="${STACK_ID:-1293994}"          # codersandbox hosted-grafana id
PDC_CLUSTER="${PDC_CLUSTER:-prod-eu-west-2}"

if [ -f .env ]; then set -a; . ./.env; set +a; fi

{
  cat k8s/meraki.yaml
  if [ -n "${PDC_TOKEN:-}" ]; then
    echo '---'
    # Built locally, sent over ssh on stdin: the token never appears on a command line.
    printf '%s\n' \
      "apiVersion: v1" "kind: Secret" "metadata:" "  name: pdc-agent" "  namespace: meraki" \
      "type: Opaque" "stringData:" \
      "  cluster: \"$PDC_CLUSTER\"" \
      "  hosted-grafana-id: \"$STACK_ID\"" \
      "  token: \"$PDC_TOKEN\""
  else
    echo "WARNING: PDC_TOKEN not set in .env; the pdc-agent will wait for the Secret 'pdc-agent'" >&2
  fi
} | ssh -o BatchMode=yes "$HOST" 'kubectl apply -f -'

# Restart the agent so a new token is picked up, then show its status.
ssh -o BatchMode=yes "$HOST" 'kubectl -n meraki rollout restart deploy/pdc-agent >/dev/null 2>&1 || true
  kubectl -n meraki rollout status deploy/meraki-mock-api --timeout=120s
  kubectl -n meraki get pods'
