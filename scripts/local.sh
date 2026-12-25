#!/bin/bash
set -euo pipefail

socket=/tmp/tailscaled.sock
tunnel() { bash scripts/tunnel.sh "$1"; }

if [[ $1 == stop ]]; then
  if [[ -e "$socket" || -L "$socket" ]]; then
    tunnel shutdown
  fi
  exec supabase stop
fi

[[ $1 == start && -s .env.local ]] || { echo "Expected a populated .env.local" >&2; exit 1; }
for tool in supabase tailscale tailscaled curl jq lsof; do
  command -v "$tool" >/dev/null || { echo "Missing $tool" >&2; exit 1; }
done

supabase start
tmp=$(mktemp -d)
serve_pid=
daemon_pid=
cleanup() {
  rm -f "$tmp/ready"
  rmdir "$tmp"
  if [[ -n $serve_pid ]]; then kill "$serve_pid" 2>/dev/null || true; fi
  if [[ -n $daemon_pid ]]; then kill "$daemon_pid" 2>/dev/null || true; fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM HUP

# The default runtime can already return HTTP 200 before .env.local is loaded.
supabase functions serve --env-file .env.local > >(
  while IFS= read -r line; do
    printf '%s\n' "$line"
    if [[ $line == *"Serving functions on"* ]]; then touch "$tmp/ready"; fi
  done
) 2>&1 &
serve_pid=$!
for ((i=0; i<120; i++)); do
  kill -0 "$serve_pid" || exit 1
  [[ ! -f "$tmp/ready" ]] || break
  sleep 0.5
done
[[ -f "$tmp/ready" ]] || { echo "Timed out waiting for functions" >&2; exit 1; }

if [[ ! -e "$socket" && ! -L "$socket" ]]; then
  bash scripts/tunnel.sh daemon &
  daemon_pid=$!
  for ((i=0; i<100; i++)); do
    kill -0 "$daemon_pid" || exit 1
    if [[ -S "$socket" ]] && tunnel status >/dev/null 2>&1; then break; fi
    sleep 0.2
  done
fi
tunnel up
tunnel start
echo "Use deno task stop in another terminal to shut down the local stack."
# Keep the daemon alive for separate functions:stop / functions:start operations.
daemon_pid=
wait "$serve_pid"
serve_pid=
