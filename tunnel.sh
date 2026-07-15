#!/usr/bin/env bash
#
# tunnel.sh — SSH local port-forward to view the mock API's control panel
# (running on the VM's port 4000) at http://localhost:<port>.
#
# The VM's port 4000 isn't exposed publicly (GCP firewall), so this tunnels it
# over SSH. Runs in the foreground; press Ctrl+C to close the tunnel.
#
# Usage:
#   ./tunnel.sh            # forwards localhost:4000 -> VM:4000
#   ./tunnel.sh 4400       # use a different LOCAL port (e.g. if 4000 is taken
#                          # by the local docker-compose stack)

set -euo pipefail

# --- config ---
VM_SSH="alain_pham_grafana_com@34.38.212.11"
REMOTE_PORT=4000
LOCAL_PORT="${1:-4000}"
SSH_OPTS="-o StrictHostKeyChecking=accept-new -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ServerAliveCountMax=3"

# --- refuse to start if the local port is already in use ---
if command -v ss >/dev/null 2>&1 && ss -ltnH 2>/dev/null | grep -qE "[:.]${LOCAL_PORT}[[:space:]]"; then
  echo "Local port ${LOCAL_PORT} is already in use." >&2
  echo "Pick a free one, e.g.:  ./tunnel.sh 4400   (then open http://localhost:4400)" >&2
  exit 1
fi

URL="http://localhost:${LOCAL_PORT}"
echo "Tunnel:  ${URL}  ->  ${VM_SSH%@*}@…:${REMOTE_PORT}"
echo "Open ${URL} in your browser. Press Ctrl+C to close the tunnel."

# Best-effort: open the browser once the tunnel is up (ignored if headless).
( sleep 1; { command -v xdg-open >/dev/null && xdg-open "$URL"; } \
        || { command -v open >/dev/null && open "$URL"; } ) >/dev/null 2>&1 &

exec ssh $SSH_OPTS -N -L "${LOCAL_PORT}:localhost:${REMOTE_PORT}" "$VM_SSH"
