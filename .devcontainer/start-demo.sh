#!/bin/sh
# Start the demo (Vite dev server) in the background, unless it already answers.
# `postAttachCommand` in devcontainer.json runs this script from the repository
# root on every attach. So a second run must do no harm.
#
# - The script asks the port over HTTP. It does not look for a process name. The
#   attach command runs as `/bin/sh -c "<command>"`, so a search for `vite` in
#   the process list finds its own shell and never starts the demo.
# - The server listens on the loopback address only. `forwardPorts` leads to that
#   address, in a local container and in Codespaces. `--host` without an address
#   would open the server to everything that reaches the network of the container.
# - `--strictPort` fails if the port is taken. See the log then. Without it Vite
#   takes 5174, and nothing forwards that port.
# - The attach command can run in a terminal that closes as soon as this script
#   ends. `trap '' HUP` protects the child from the start. `setsid` then gives the
#   server a session of its own, because Node resets SIGHUP to its default.
set -eu

HOST=127.0.0.1
PORT=5173 # the same port as in forwardPorts and portsAttributes
LOG=/tmp/vite-demo.log

if curl -fsS -o /dev/null --max-time 2 "http://$HOST:$PORT/" 2>/dev/null; then
  echo "demo: already running at http://$HOST:$PORT/"
  exit 0
fi

trap '' HUP
set -- npm --prefix demo run dev -- --host "$HOST" --port "$PORT" --strictPort
if command -v setsid >/dev/null 2>&1; then
  set -- setsid "$@"
fi

echo "--- $(date -u '+%Y-%m-%dT%H:%M:%SZ') starting the demo" >>"$LOG"
"$@" </dev/null >>"$LOG" 2>&1 &

echo "demo: starting at http://$HOST:$PORT/ (log: $LOG)"
