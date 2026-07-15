// Reshape the Meraki-style topology into the exact frames Grafana's Node Graph
// panel wants: a "nodes" array (id/title/subtitle/mainstat + arc__* for the
// colored status ring + detail__* for the hover panel) and an "edges" array
// (id/source/target). One org-wide graph across all networks, rooted at an
// Internet cloud node so the three sites join into a single tree.

import {
  networks,
  devices,
  NETWORK_LINKS,
  DISCOVERED,
  deviceBySerial,
  macToDerivedId,
} from "./data.js";

// The node graph fills each node from a data-driven `color` field (HTML color
// string). One color per Meraki status, plus a neutral color for infra nodes
// (Internet cloud + discovered ISP routers).
const STATUS_COLOR = {
  online: "#73BF69",   // green
  alerting: "#FF9830", // orange
  offline: "#F2495C",  // red
  dormant: "#8E8E8E",  // grey
};
const INFRA_COLOR = "#5794F2"; // blue

function deviceNodeId(serial) {
  return macToDerivedId(deviceBySerial(serial).mac);
}

function networkName(networkId) {
  return networks.find((n) => n.id === networkId)?.name ?? networkId;
}

export function graphNodes() {
  const nodes = [];

  // Root: the Internet cloud.
  nodes.push({
    id: "internet",
    title: "Internet",
    subtitle: "WAN",
    mainstat: "up",
    secondarystat: "cloud",
    color: INFRA_COLOR,
    detail__type: "cloud",
    detail__network: "—",
  });

  // Discovered upstream (non-Meraki ISP) routers.
  for (const [key, info] of Object.entries(DISCOVERED)) {
    nodes.push({
      id: key.toLowerCase(),
      title: info.name,
      subtitle: info.platform,
      mainstat: "discovered",
      secondarystat: info.platform,
      color: INFRA_COLOR,
      detail__type: "discovered (LLDP/CDP)",
      detail__mgmt_ip: info.mgmt,
      detail__network: "—",
    });
  }

  // Meraki devices — filled with the color for their status.
  for (const d of devices) {
    nodes.push({
      id: macToDerivedId(d.mac),
      title: d.name,
      subtitle: `${d.model} · ${d.productType}`,
      mainstat: d.status,
      secondarystat: d.model,
      color: STATUS_COLOR[d.status] ?? INFRA_COLOR,
      detail__serial: d.serial,
      detail__model: d.model,
      detail__product: d.productType,
      detail__status: d.status,
      detail__lan_ip: d.lanIp,
      detail__network: networkName(d.networkId),
    });
  }

  return nodes;
}

// High-level status counts for the KPI stat panels. Single object so each
// stat panel can select one field.
export function statusCounts() {
  const counts = { total: devices.length, online: 0, alerting: 0, offline: 0, dormant: 0 };
  for (const d of devices) {
    if (counts[d.status] !== undefined) counts[d.status] += 1;
  }
  return counts;
}

export function graphEdges() {
  const edges = [];
  let n = 0;

  // Each network's ISP router uplinks to the Internet cloud.
  const seenIsp = new Set();
  for (const links of Object.values(NETWORK_LINKS)) {
    for (const [, , toKey] of links) {
      if (DISCOVERED[toKey] && !seenIsp.has(toKey)) {
        seenIsp.add(toKey);
        edges.push({
          id: `e${n++}`,
          source: "internet",
          target: toKey.toLowerCase(),
          mainstat: "WAN",
        });
      }
    }
  }

  // Intra-network physical links.
  for (const [networkId, links] of Object.entries(NETWORK_LINKS)) {
    for (const [fromSerial, fromPort, toKey, toPort, vlan] of links) {
      const source = deviceNodeId(fromSerial);
      const target = DISCOVERED[toKey] ? toKey.toLowerCase() : deviceNodeId(toKey);
      edges.push({
        id: `e${n++}`,
        source,
        target,
        mainstat: vlan ? `vlan ${vlan}` : "trunk",
        secondarystat: `${fromPort} → ${toPort}`,
        detail__network: networkName(networkId),
      });
    }
  }

  return edges;
}
