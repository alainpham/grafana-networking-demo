// Deterministic mock dataset shaped like the Cisco Meraki Dashboard API.
// One organization, three networks, a realistic mix of appliances (MX routers),
// switches (MS) and wireless APs (MR), VLANs, and an LLDP/CDP-derived topology
// that connects them. Statuses are baked in so the node graph has something to
// color: online / alerting / offline / dormant.

const ORG_ID = "org-548291";

// ---------------------------------------------------------------------------
// Networks
// ---------------------------------------------------------------------------
export const networks = [
  {
    id: "N_hq_campus",
    organizationId: ORG_ID,
    name: "HQ Campus",
    productTypes: ["appliance", "switch", "wireless"],
    timeZone: "America/Los_Angeles",
    tags: ["hq", "primary"],
    url: "https://dashboard.meraki.com/n/hq/manage/nodes/list",
  },
  {
    id: "N_branch_west",
    organizationId: ORG_ID,
    name: "Branch - West",
    productTypes: ["appliance", "switch", "wireless"],
    timeZone: "America/Los_Angeles",
    tags: ["branch"],
    url: "https://dashboard.meraki.com/n/bw/manage/nodes/list",
  },
  {
    id: "N_datacenter",
    organizationId: ORG_ID,
    name: "Datacenter",
    productTypes: ["appliance", "switch"],
    timeZone: "America/New_York",
    tags: ["dc", "core"],
    url: "https://dashboard.meraki.com/n/dc/manage/nodes/list",
  },
];

// ---------------------------------------------------------------------------
// Devices
//   productType: appliance (MX) | switch (MS) | wireless (MR)
//   status:      online | alerting | offline | dormant
// ---------------------------------------------------------------------------
export const devices = [
  // --- HQ Campus ---
  {
    serial: "Q2MX-HQ01-GW01", name: "HQ-MX250-Gateway", model: "MX250",
    mac: "88:15:44:00:01:01", networkId: "N_hq_campus", productType: "appliance",
    status: "online", lanIp: "10.10.0.1", publicIp: "203.0.113.10",
    address: "500 Terry Francois Blvd, San Francisco, CA", lat: 37.7701, lng: -122.3878,
    firmware: "appliance-18-107-2", tags: ["gateway", "hq"],
  },
  {
    serial: "Q2MS-HQ01-CORE1", name: "HQ-MS425-Core", model: "MS425-32",
    mac: "88:15:44:00:01:02", networkId: "N_hq_campus", productType: "switch",
    status: "online", lanIp: "10.10.0.2", publicIp: "203.0.113.10",
    firmware: "switch-15-21-1", tags: ["core", "hq"],
  },
  {
    serial: "Q2MS-HQ01-ACC1", name: "HQ-MS225-Access-1", model: "MS225-48LP",
    mac: "88:15:44:00:01:03", networkId: "N_hq_campus", productType: "switch",
    status: "alerting", lanIp: "10.10.0.3", publicIp: "203.0.113.10",
    firmware: "switch-15-21-1", tags: ["access", "hq"],
  },
  {
    serial: "Q2MS-HQ01-ACC2", name: "HQ-MS225-Access-2", model: "MS225-48LP",
    mac: "88:15:44:00:01:04", networkId: "N_hq_campus", productType: "switch",
    status: "online", lanIp: "10.10.0.4", publicIp: "203.0.113.10",
    firmware: "switch-15-21-1", tags: ["access", "hq"],
  },
  {
    serial: "Q2MR-HQ01-AP01", name: "HQ-MR46-AP-Lobby", model: "MR46",
    mac: "88:15:44:00:01:05", networkId: "N_hq_campus", productType: "wireless",
    status: "online", lanIp: "10.10.20.11", publicIp: "203.0.113.10",
    firmware: "wireless-29-7-1", tags: ["ap", "hq"],
  },
  {
    serial: "Q2MR-HQ01-AP02", name: "HQ-MR46-AP-Eng", model: "MR46",
    mac: "88:15:44:00:01:06", networkId: "N_hq_campus", productType: "wireless",
    status: "offline", lanIp: "10.10.20.12", publicIp: "203.0.113.10",
    firmware: "wireless-29-7-1", tags: ["ap", "hq"],
  },

  // --- Branch - West ---
  {
    serial: "Q2MX-BW01-GW01", name: "BW-MX68-Gateway", model: "MX68",
    mac: "88:15:44:00:02:01", networkId: "N_branch_west", productType: "appliance",
    status: "online", lanIp: "10.20.0.1", publicIp: "203.0.113.20",
    address: "1 Market St, Oakland, CA", lat: 37.8044, lng: -122.2712,
    firmware: "appliance-18-107-2", tags: ["gateway", "branch"],
  },
  {
    serial: "Q2MS-BW01-ACC1", name: "BW-MS120-Access", model: "MS120-8LP",
    mac: "88:15:44:00:02:02", networkId: "N_branch_west", productType: "switch",
    status: "online", lanIp: "10.20.0.2", publicIp: "203.0.113.20",
    firmware: "switch-15-21-1", tags: ["access", "branch"],
  },
  {
    serial: "Q2MR-BW01-AP01", name: "BW-MR36-AP", model: "MR36",
    mac: "88:15:44:00:02:03", networkId: "N_branch_west", productType: "wireless",
    status: "dormant", lanIp: "10.20.20.11", publicIp: "203.0.113.20",
    firmware: "wireless-29-7-1", tags: ["ap", "branch"],
  },

  // --- Datacenter ---
  {
    serial: "Q2MX-DC01-GW01", name: "DC-MX450-Gateway", model: "MX450",
    mac: "88:15:44:00:03:01", networkId: "N_datacenter", productType: "appliance",
    status: "online", lanIp: "10.30.0.1", publicIp: "198.51.100.30",
    address: "60 Hudson St, New York, NY", lat: 40.7178, lng: -74.0092,
    firmware: "appliance-18-107-2", tags: ["gateway", "dc"],
  },
  {
    serial: "Q2MS-DC01-TOR1", name: "DC-MS410-ToR-1", model: "MS410-16",
    mac: "88:15:44:00:03:02", networkId: "N_datacenter", productType: "switch",
    status: "online", lanIp: "10.30.0.2", publicIp: "198.51.100.30",
    firmware: "switch-15-21-1", tags: ["tor", "dc"],
  },
  {
    serial: "Q2MS-DC01-TOR2", name: "DC-MS410-ToR-2", model: "MS410-16",
    mac: "88:15:44:00:03:03", networkId: "N_datacenter", productType: "switch",
    status: "alerting", lanIp: "10.30.0.3", publicIp: "198.51.100.30",
    firmware: "switch-15-21-1", tags: ["tor", "dc"],
  },
];

// Stable "last reported" timestamps per status (fixed so restarts are stable).
const LAST_REPORTED = {
  online: "2026-07-15T09:58:00Z",
  alerting: "2026-07-15T09:57:30Z",
  offline: "2026-07-15T06:12:44Z",
  dormant: "2026-07-14T22:03:10Z",
};

export const VALID_STATUSES = ["online", "alerting", "offline", "dormant"];

// Mutate a device's status in place (demo control). Returns the device on
// success, null if the serial is unknown, false if the status is invalid.
export function setDeviceStatus(serial, status) {
  const d = deviceBySerial(serial);
  if (!d) return null;
  if (!VALID_STATUSES.includes(status)) return false;
  d.status = status;
  return d;
}

export function deviceStatuses() {
  return devices.map((d) => ({
    name: d.name,
    serial: d.serial,
    mac: d.mac,
    publicIp: d.publicIp,
    networkId: d.networkId,
    status: d.status,
    lastReportedAt: LAST_REPORTED[d.status],
    lanIp: d.lanIp,
    productType: d.productType,
    model: d.model,
    tags: d.tags,
  }));
}

// ---------------------------------------------------------------------------
// VLANs (appliance VLANs, per network)
// ---------------------------------------------------------------------------
export const vlansByNetwork = {
  N_hq_campus: [
    { id: 1, name: "Management", subnet: "10.10.0.0/24", applianceIp: "10.10.0.1", networkId: "N_hq_campus" },
    { id: 10, name: "Corp", subnet: "10.10.10.0/24", applianceIp: "10.10.10.1", networkId: "N_hq_campus" },
    { id: 20, name: "Wireless", subnet: "10.10.20.0/24", applianceIp: "10.10.20.1", networkId: "N_hq_campus" },
    { id: 30, name: "Guest", subnet: "10.10.30.0/24", applianceIp: "10.10.30.1", networkId: "N_hq_campus" },
    { id: 99, name: "IoT", subnet: "10.10.99.0/24", applianceIp: "10.10.99.1", networkId: "N_hq_campus" },
  ],
  N_branch_west: [
    { id: 1, name: "Management", subnet: "10.20.0.0/24", applianceIp: "10.20.0.1", networkId: "N_branch_west" },
    { id: 20, name: "Wireless", subnet: "10.20.20.0/24", applianceIp: "10.20.20.1", networkId: "N_branch_west" },
    { id: 30, name: "Guest", subnet: "10.20.30.0/24", applianceIp: "10.20.30.1", networkId: "N_branch_west" },
  ],
  N_datacenter: [
    { id: 1, name: "Management", subnet: "10.30.0.0/24", applianceIp: "10.30.0.1", networkId: "N_datacenter" },
    { id: 100, name: "Compute", subnet: "10.30.100.0/24", applianceIp: "10.30.100.1", networkId: "N_datacenter" },
    { id: 200, name: "Storage", subnet: "10.30.200.0/24", applianceIp: "10.30.200.1", networkId: "N_datacenter" },
  ],
};

// ---------------------------------------------------------------------------
// Topology (LLDP/CDP link layer)
//   Physical connections between devices, plus an upstream "discovered" node
//   (a non-Meraki ISP router) and, at the org level, the Internet cloud.
//   Each link declares the two ends (device + port).
// ---------------------------------------------------------------------------

// [fromSerial, fromPort, toSerial, toPort, nativeVlan]
const NETWORK_LINKS = {
  N_hq_campus: [
    ["Q2MX-HQ01-GW01", "wan0", "ISP-HQ", "ge-0/0/1", 0],
    ["Q2MX-HQ01-GW01", "port3", "Q2MS-HQ01-CORE1", "1", 1],
    ["Q2MS-HQ01-CORE1", "2", "Q2MS-HQ01-ACC1", "49", 1],
    ["Q2MS-HQ01-CORE1", "3", "Q2MS-HQ01-ACC2", "49", 1],
    ["Q2MS-HQ01-ACC1", "12", "Q2MR-HQ01-AP01", "wired0", 20],
    ["Q2MS-HQ01-ACC2", "18", "Q2MR-HQ01-AP02", "wired0", 20],
  ],
  N_branch_west: [
    ["Q2MX-BW01-GW01", "wan0", "ISP-BW", "ge-0/0/4", 0],
    ["Q2MX-BW01-GW01", "port2", "Q2MS-BW01-ACC1", "8", 1],
    ["Q2MS-BW01-ACC1", "3", "Q2MR-BW01-AP01", "wired0", 20],
  ],
  N_datacenter: [
    ["Q2MX-DC01-GW01", "wan0", "ISP-DC", "et-0/0/0", 0],
    ["Q2MX-DC01-GW01", "port5", "Q2MS-DC01-TOR1", "1", 1],
    ["Q2MX-DC01-GW01", "port6", "Q2MS-DC01-TOR2", "1", 1],
    ["Q2MS-DC01-TOR1", "16", "Q2MS-DC01-TOR2", "16", 1],
  ],
};

// Non-Meraki upstream routers discovered via LLDP/CDP.
const DISCOVERED = {
  "ISP-HQ": { name: "isp-edge-sfo.example.net", platform: "Juniper MX", mgmt: "203.0.113.9" },
  "ISP-BW": { name: "isp-edge-oak.example.net", platform: "Cisco ASR", mgmt: "203.0.113.19" },
  "ISP-DC": { name: "isp-edge-nyc.example.net", platform: "Arista DCS", mgmt: "198.51.100.29" },
};

function deviceBySerial(serial) {
  return devices.find((d) => d.serial === serial);
}

function macToDerivedId(mac) {
  return mac.replace(/:/g, "").toLowerCase();
}

// Build the Meraki-shaped linkLayer topology for a single network.
export function topologyForNetwork(networkId) {
  const links = NETWORK_LINKS[networkId] || [];
  const nodeMap = new Map();

  const ensureDeviceNode = (serial, isRoot = false) => {
    if (nodeMap.has(serial)) return;
    const d = deviceBySerial(serial);
    nodeMap.set(serial, {
      derivedId: macToDerivedId(d.mac),
      mac: d.mac,
      type: "device",
      root: isRoot,
      device: {
        serial: d.serial,
        name: d.name,
        model: d.model,
        productType: d.productType,
        status: d.status,
        lastReportedAt: LAST_REPORTED[d.status],
      },
    });
  };

  const ensureDiscoveredNode = (key) => {
    if (nodeMap.has(key)) return;
    const info = DISCOVERED[key];
    nodeMap.set(key, {
      derivedId: key.toLowerCase(),
      type: "discovered",
      root: false,
      discovered: {
        lldp: { systemName: info.name, systemDescription: info.platform, managementAddress: info.mgmt, systemCapabilities: ["router"] },
        cdp: { platform: info.platform, deviceId: info.name, managementAddress: info.mgmt, capabilities: ["router"] },
      },
    });
  };

  // The appliance (MX) is the root of each network's topology.
  const gateway = devices.find((d) => d.networkId === networkId && d.productType === "appliance");
  if (gateway) ensureDeviceNode(gateway.serial, true);

  const outLinks = [];
  for (const [fromSerial, fromPort, toKey, toPort, vlan] of links) {
    ensureDeviceNode(fromSerial);
    const toIsDiscovered = !!DISCOVERED[toKey];
    if (toIsDiscovered) ensureDiscoveredNode(toKey);
    else ensureDeviceNode(toKey);

    const endFor = (key, port) => {
      const node = nodeMap.get(key);
      const end = {
        node: { derivedId: node.derivedId, type: node.type },
        discovered: { lldp: { portId: port }, cdp: { portId: port, nativeVlan: vlan } },
      };
      if (node.type === "device") {
        const d = deviceBySerial(key);
        end.device = { serial: d.serial, name: d.name };
      }
      return end;
    };

    outLinks.push({
      ends: [endFor(fromSerial, fromPort), endFor(toKey, toPort)],
      lastReportedAt: LAST_REPORTED.online,
    });
  }

  return { nodes: [...nodeMap.values()], links: outLinks, errors: [] };
}

// LLDP/CDP neighbours for a single device (per-port view).
export function lldpCdpForDevice(serial) {
  const d = deviceBySerial(serial);
  if (!d) return null;
  const ports = {};
  for (const [nid, links] of Object.entries(NETWORK_LINKS)) {
    if (nid !== d.networkId) continue;
    for (const [fromSerial, fromPort, toKey, toPort] of links) {
      if (fromSerial === serial) {
        const neighbor = DISCOVERED[toKey] ? DISCOVERED[toKey].name : deviceBySerial(toKey)?.name;
        ports[fromPort] = { lldp: { portId: toPort, systemName: neighbor }, cdp: { portId: toPort, deviceId: neighbor } };
      } else if (toKey === serial) {
        const neighbor = deviceBySerial(fromSerial)?.name;
        ports[toPort] = { lldp: { portId: fromPort, systemName: neighbor }, cdp: { portId: fromPort, deviceId: neighbor } };
      }
    }
  }
  return { sourceMac: d.mac, ports };
}

export { ORG_ID, DISCOVERED, NETWORK_LINKS, deviceBySerial, macToDerivedId };
