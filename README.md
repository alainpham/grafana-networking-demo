# Meraki Topology Demo — Mock API + Grafana Node Graph

A self-contained demo that **mocks the Cisco Meraki Dashboard API** (devices,
networks, VLANs, and an LLDP/CDP link-layer topology) and visualizes the result
as a **Grafana Node Graph** colored by device status.

```
┌────────────────────┐        HTTP (Infinity DS)        ┌──────────────────────┐
│  Mock Meraki API   │  ───────────────────────────▶    │  Grafana Node Graph  │
│  Node + Express    │   /grafana/nodes  /grafana/edges  │  (status-colored)    │
│  :4000             │   /api/v1/... (Meraki-shaped)     │  :3000               │
└────────────────────┘                                   └──────────────────────┘
```
![alt text](image.png)
![alt text](image-1.png)
## Run it

```bash
docker compose up -d --build
```

- Grafana:   http://localhost:3000  → dashboard **"Meraki Topology (Mock)"**
  (anonymous admin, no login) — uid `meraki-topology`
- Control panel:  http://localhost:4000  → table of all devices; change any
  device's status from the dropdown and it flows into the dashboard on the next
  refresh (dashboard auto-refreshes every 30s, or hit refresh).
- Mock API:  http://localhost:4000/info  (endpoint listing)

Tear down: `docker compose down`.

Run the API alone (no Docker): `npm install && npm start`.

## What's in the mock

One organization (`org-548291`), three networks, 11 Meraki devices:

| Network       | Devices                                                      |
|---------------|-------------------------------------------------------------|
| HQ Campus     | MX250 gateway, MS425 core, 2× MS225 access, 2× MR46 AP      |
| Branch - West | MX68 gateway, MS120 access, MR36 AP                         |
| Datacenter    | MX450 gateway, 2× MS410 ToR                                 |

Each network's MX uplinks to a **discovered (non-Meraki) ISP router** via
LLDP/CDP, and all three join a single **Internet** cloud node so the whole org
is one connected graph. Statuses are baked in to exercise every color:
`online` (green), `alerting` (orange), `offline` (red), `dormant` (grey).

## Endpoints

**Meraki-shaped** (subset of the real v1 API, matches `spec3.json`):

| Path | Returns |
|------|---------|
| `GET /api/v1/organizations` | the demo org |
| `GET /api/v1/organizations/:orgId/networks` | the 3 networks |
| `GET /api/v1/organizations/:orgId/devices` | all devices |
| `GET /api/v1/organizations/:orgId/devices/statuses` | per-device status |
| `GET /api/v1/networks/:networkId/vlans` | appliance VLANs |
| `GET /api/v1/networks/:networkId/topology/linkLayer` | LLDP/CDP `{nodes, links}` |
| `GET /api/v1/devices/:serial/lldpCdp` | per-port neighbours |

**Grafana feed** (pre-shaped for the Node Graph panel):

| Path | Returns |
|------|---------|
| `GET /grafana/nodes` | node frame — `id, title, subtitle, mainstat, color, detail__*` |
| `GET /grafana/edges` | edge frame — `id, source, target, mainstat` |
| `GET /grafana/status-counts` | `{ total, online, alerting, offline, dormant }` for the KPI stats |
| `POST /control/devices/:serial/status` | change a device's status at runtime (body: `{"status":"offline"}`) — powers the control panel |

Status changes are held in memory, so they persist until the API container
restarts (`docker compose restart api` resets to the seed data).

### Change a device's status with curl

Set a specific device offline (or `online` / `alerting` / `dormant`):

```bash
curl -X POST http://localhost:4000/control/devices/Q2MX-HQ01-GW01/status \
  -H 'Content-Type: application/json' \
  -d '{"status":"offline"}'
```

Toggle one device between online/offline (reads its current status, sends the opposite):

```bash
S=Q2MX-HQ01-GW01; C=$(curl -s http://localhost:4000/api/v1/organizations/org-548291/devices | python3 -c "import sys,json;print(next(d['status'] for d in json.load(sys.stdin) if d['serial']=='$S'))"); curl -s -X POST http://localhost:4000/control/devices/$S/status -H 'Content-Type: application/json' -d "{\"status\":\"$([ "$C" = online ] && echo offline || echo online)\"}"
```

Serials come from `GET /api/v1/organizations/org-548291/devices` (e.g.
`Q2MX-HQ01-GW01` gateway, `Q2MS-HQ01-CORE1` core switch). The change shows up in
the Grafana dashboard on its next refresh (auto every 30s).

Each node carries a data-driven **`color`** field (an HTML color string) so the
Node Graph panel fills the node body with its status color — green `online`,
orange `alerting`, red `offline`, grey `dormant`, blue for infra (Internet /
discovered ISP routers). No dashboard overrides needed; the color travels with
the data.

## How the graph is wired in Grafana

- Data source: **Infinity** (`yesoreyeram-infinity-datasource`), auto-provisioned.
- The Node Graph panel runs two Infinity queries — one against `/grafana/nodes`,
  one against `/grafana/edges`. Grafana auto-detects which frame is nodes vs
  edges (edges = the frame with `source` + `target`).
- Everything (data source, dashboard) is provisioned from
  `grafana/provisioning/`, so the dashboard is live on first boot.

## View the control panel on the VM

The VM's port 4000 isn't exposed publicly, so tunnel it over SSH:

```bash
./tunnel.sh            # localhost:4000 -> VM:4000  (Ctrl+C to close)
./tunnel.sh 4400       # use a different local port if 4000 is taken
```

Then open `http://localhost:4000` (or `:4400`) to drive the deployed instance —
status changes there flow into the Grafana Cloud dashboard through PDC.

## Deploy to Grafana Cloud via PDC

`deploy.sh` deploys the mock API to a remote Docker VM and exposes it to a
Grafana Cloud stack through **Private Datasource Connect (PDC)** — no public
ingress required. Edit the CONFIG block at the top of the script (stack id,
region, VM SSH target, PDC cluster), then:

```bash
# 1. Build & run the mock API on the VM (SSH + Docker)
./deploy.sh api

# 2. Mint a PDC signing token + run grafana/pdc-agent on the VM.
#    Put your grafana.com token in .env first (see .env.example for how):
cp .env.example .env    # then edit GCOM_API_TOKEN
./deploy.sh pdc
#    (deploy.sh auto-loads .env; or pass inline: GCOM_API_TOKEN=glc_xxx ./deploy.sh pdc)

# 3. Install the Infinity plugin, create the PDC-routed datasource, push the dashboard
./deploy.sh provision

# ...or all three at once:
GCOM_API_TOKEN=glc_xxx ./deploy.sh all
```

How it fits together:
- The API container and the `pdc-agent` container share a Docker network
  (`meraki-net`), so the agent resolves the API by container name.
- The Cloud **Infinity datasource** sets `jsonData.enableSecureSocksProxy: true`,
  which routes its queries through PDC to `http://meraki-mock-api:4000` on the VM.
- The dashboard is pushed with its query URLs rewritten to that in-network
  address. Instance provisioning uses `gcx api` (the stack's authenticated
  connection); the PDC token is minted via the grafana.com Access Policies API.

## Editing the topology

All data lives in `src/data.js`:
- `devices` — add/remove devices, flip a `status` to recolor a node.
- `NETWORK_LINKS` — `[fromSerial, fromPort, toSerial, toPort, nativeVlan]` edges.
- `DISCOVERED` — non-Meraki neighbours found via LLDP/CDP.

`src/grafana.js` reshapes that into the node/edge frames. Restart the API
(`docker compose restart api`) and refresh the dashboard.
