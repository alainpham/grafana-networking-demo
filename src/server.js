// Mock Cisco Meraki Dashboard API + a Grafana Node Graph feed.
//
//   Meraki-shaped (a subset of the real v1 paths):
//     GET /api/v1/organizations
//     GET /api/v1/organizations/:orgId/networks
//     GET /api/v1/organizations/:orgId/devices
//     GET /api/v1/organizations/:orgId/devices/statuses
//     GET /api/v1/networks/:networkId/vlans
//     GET /api/v1/networks/:networkId/topology/linkLayer
//     GET /api/v1/devices/:serial/lldpCdp
//
//   Grafana Node Graph feed (Infinity data source):
//     GET /grafana/nodes
//     GET /grafana/edges

import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ORG_ID,
  networks,
  devices,
  deviceStatuses,
  vlansByNetwork,
  topologyForNetwork,
  lldpCdpForDevice,
  setDeviceStatus,
  VALID_STATUSES,
} from "./data.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
import { graphNodes, graphEdges, statusCounts } from "./grafana.js";

const app = express();
app.use(cors());
app.use(express.json());

// Simple request log so the demo is legible in the terminal.
app.use((req, _res, next) => {
  console.log(`${new Date().toISOString()}  ${req.method} ${req.url}`);
  next();
});

const api = express.Router();

api.get("/organizations", (_req, res) => {
  res.json([{ id: ORG_ID, name: "Meraki Demo Org", url: "https://dashboard.meraki.com/o/demo/manage/organization/overview" }]);
});

api.get("/organizations/:orgId/networks", (req, res) => {
  res.json(networks.filter((n) => n.organizationId === req.params.orgId));
});

api.get("/organizations/:orgId/devices", (_req, res) => {
  res.json(devices);
});

api.get("/organizations/:orgId/devices/statuses", (_req, res) => {
  res.json(deviceStatuses());
});

api.get("/networks/:networkId/vlans", (req, res) => {
  const vlans = vlansByNetwork[req.params.networkId];
  if (!vlans) return res.status(404).json({ errors: ["Network not found"] });
  res.json(vlans);
});

api.get("/networks/:networkId/topology/linkLayer", (req, res) => {
  if (!networks.some((n) => n.id === req.params.networkId)) {
    return res.status(404).json({ errors: ["Network not found"] });
  }
  res.json(topologyForNetwork(req.params.networkId));
});

api.get("/devices/:serial/lldpCdp", (req, res) => {
  const result = lldpCdpForDevice(req.params.serial);
  if (!result) return res.status(404).json({ errors: ["Device not found"] });
  res.json(result);
});

app.use("/api/v1", api);

// --- Grafana Node Graph feed ---
app.get("/grafana/nodes", (_req, res) => res.json(graphNodes()));
app.get("/grafana/edges", (_req, res) => res.json(graphEdges()));
app.get("/grafana/status-counts", (_req, res) => res.json(statusCounts()));

// --- Demo control: change a device's status at runtime ---
app.post("/control/devices/:serial/status", (req, res) => {
  const { status } = req.body ?? {};
  const result = setDeviceStatus(req.params.serial, status);
  if (result === null) return res.status(404).json({ errors: ["Device not found"] });
  if (result === false) {
    return res.status(400).json({ errors: [`Invalid status. Use one of: ${VALID_STATUSES.join(", ")}`] });
  }
  res.json({ serial: result.serial, status: result.status });
});

// Serve the control panel (public/index.html) at the root.
app.use(express.static(path.join(__dirname, "..", "public")));

// Endpoint listing (moved off "/" so the control page can live there).
app.get("/info", (_req, res) => {
  res.json({
    name: "Meraki Mock API",
    orgId: ORG_ID,
    endpoints: [
      "/api/v1/organizations",
      `/api/v1/organizations/${ORG_ID}/networks`,
      `/api/v1/organizations/${ORG_ID}/devices`,
      `/api/v1/organizations/${ORG_ID}/devices/statuses`,
      "/api/v1/networks/N_hq_campus/vlans",
      "/api/v1/networks/N_hq_campus/topology/linkLayer",
      "/api/v1/devices/Q2MS-HQ01-CORE1/lldpCdp",
      "/grafana/nodes",
      "/grafana/edges",
      "/grafana/status-counts",
      "POST /control/devices/:serial/status",
    ],
    validStatuses: VALID_STATUSES,
  });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`Meraki mock API listening on http://localhost:${PORT}`);
});
