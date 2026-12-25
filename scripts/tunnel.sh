#!/bin/bash
set -euo pipefail

socket=/tmp/tailscaled.sock
state="$HOME/.local/share/tailscale"
origin=http://127.0.0.1:54321
bot=/functions/v1/notifications-bot
admin=/functions/v1/set-webhook

fail() { echo "$*" >&2; exit 1; }
ts() { tailscale --socket="$socket" "$@"; }

daemon_args=(--tun=userspace-networking --statedir="$state" --state="$state/tailscaled.state" --socket="$socket")

if [[ $1 == daemon ]]; then
  [[ ! -e "$socket" && ! -L "$socket" ]] || fail "Socket exists. Check deno task tunnel:status first."
  mkdir -p "$state"
  exec tailscaled "${daemon_args[@]}"
fi

[[ -S "$socket" && -O "$socket" && ! -L "$socket" ]] || fail "Expected your Tailscale socket. Check deno task tunnel:daemon."
if [[ $1 == shutdown ]]; then
  if [[ $(ts status --json | jq -r .BackendState) == Running ]]; then
    bash "$0" stop
  fi
  # A shared daemon must keep serving other paths, ports and tailnet services.
  if ! ts serve status --json | jq -e '(. // {}) | all(.[]; . == null or . == {})' >/dev/null; then
    echo "Other Tailscale configuration remains. Leaving the daemon running."
    exit 0
  fi
  pid=$(lsof -nP -t -a -U -u "$(id -un)" "$socket" || true)
  if [[ $pid =~ ^[0-9]+$ ]] && [[ $(ps -ww -p "$pid" -o command=) == "tailscaled ${daemon_args[*]}" ]]; then
    ts down
    kill -TERM "$pid"
    for ((i=0; i<50; i++)); do
      [[ -S "$socket" ]] || exit 0
      sleep 0.2
    done
    fail "Tailscale socket still present. Check deno task tunnel:status."
  fi
  echo "Leaving an independently configured daemon running."
  exit 0
fi

case "$1" in
  status) ts funnel status; exit ;;
  up)
    if [[ $(ts status --json | jq -r .BackendState) != Running ]]; then
      ts funnel status
      ts up --hostname=aramzakaryanmac
    fi
    exit ;;
esac

host=$(ts status --json | jq -er 'select(.BackendState == "Running") | .Self.DNSName | rtrimstr(".") | select(length > 0)') ||
  fail "Connect with deno task tunnel:up first."
if [[ $1 == health ]]; then
  exec curl -fsS --max-time 10 "https://$host$bot/health"
fi

# Funnel visibility applies to the whole HTTPS listener. Never publish unrelated handlers.
config=$(ts funnel status --json)
handlers=$(jq -c --arg key "$host:443" '.Web[$key].Handlers // {}' <<<"$config")
for route in "$bot" "$admin"; do
  jq -e --arg path "$route" --arg target "$origin$route" \
    '(has($path) | not) or .[$path].Proxy == $target' <<<"$handlers" >/dev/null ||
    fail "Conflicting route $route. Check deno task tunnel:status."
done

case "$1" in
  start)
    jq -e --arg bot "$bot" --arg admin "$admin" 'keys - [$bot, $admin] == []' <<<"$handlers" >/dev/null ||
      fail "Other HTTPS handlers found on port 443. Check deno task tunnel:status."
    curl -fsS --max-time 5 "$origin$bot/health" | jq -e '.status == "ok"' >/dev/null
    [[ $(curl -sS --max-time 5 -o /dev/null -w '%{http_code}' "$origin$admin") == 405 ]] ||
      fail "Unexpected set-webhook response."
    for route in "$bot" "$admin"; do
      if ! jq -e --arg key "$host:443" --arg path "$route" \
        '.AllowFunnel[$key] and .Web[$key].Handlers[$path]' <<<"$config" >/dev/null; then
        echo "Publishing https://$host$route"
        ts funnel --bg --set-path="$route" "$origin$route"
      fi
    done ;;
  stop)
    jq -e --arg key "$host:443" '.AllowFunnel[$key]' <<<"$config" >/dev/null || exit 0
    for route in "$admin" "$bot"; do
      if jq -e --arg path "$route" 'has($path)' <<<"$handlers" >/dev/null; then
        ts funnel --https=443 --set-path="$route" off
      fi
    done ;;
  *) fail "Unknown tunnel action" ;;
esac
ts funnel status
