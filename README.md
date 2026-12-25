# Telegram notifications bot

Three TypeScript Edge Functions run on Supabase. The production bot uses the hosted project. A second Telegram bot uses Docker and Tailscale Funnel for development. The two bots must have different IDs.

## Local setup

Install Deno 2, Supabase CLI 3.8, Docker, curl and the Tailscale CLI with tailscaled. Start Docker. Enable Funnel for the development device and reserve HTTPS port 8443. The script uses a user-owned socket at /tmp/tailscaled.sock and state in ~/.local/share/tailscale. Complete the Tailscale login prompt if the device is new.

1. Create a separate development bot in BotFather. Copy .env.example to .env.local if the latter does not exist.
2. Set DEV_TELEGRAM_TOKEN and TELEGRAM_BOT_USERNAME for that bot without the @ prefix on the name. Set PRODUCTION_BOT_ID to the numeric ID of the main bot. Never put its token in .env.local.
3. Set WEATHER_API_KEY. Generate WEBHOOK_SECRET and WEBHOOK_ADMIN_SECRET separately with `openssl rand -hex 32`. Keep TELEGRAM_TOKEN and PUBLIC_URL empty locally.
4. Run `deno task dev:start` and leave the terminal open for hot reload. In another terminal run `deno task health` and `deno task tunnel:health`. Send /start to the development bot and check `deno task functions:logs`.

The task validates development credentials, starts the minimal CLI stack (PostgreSQL, Kong and Edge Runtime), waits for the function server and publishes only /functions/v1/health and /functions/v1/telegram-webhook. It calls set-webhook on loopback. Registration checks Telegram identity and the existing URL before making any change. An unchanged URL skips setWebhook, including after a secret rotation. Use a fresh callback URL when rotating the secret or explicitly remove the old registration first.

## Tasks

Run `deno task` to list all commands with descriptions.

| Command after deno task | Purpose |
| --- | --- |
| dev:stack, dev:functions | Start the minimal stack, then serve with hot reload |
| dev:tunnel, dev:webhook | Publish routes, then synchronize the dev callback |
| start, restart | Start or restart Supabase with functions only, preserving tunnel state |
| tunnel:stop | Remove only the two development routes |
| dev:stop or stop | Stop local Supabase while preserving volumes and Funnel |
| dev:storage | Start the optional Studio and Storage profile from a stopped stack |
| docs:local --dry-run | Preview the private project-docs upload. Omit --dry-run to upload and verify with Storage running |

Stop the foreground server with Ctrl+C. Remove public routes with `deno task tunnel:stop` before leaving the machine unattended. The local gateway uses port 55321, PostgreSQL uses 55322 and optional Studio uses 55323.

## Commands

- /start greets the user. Unrecognized messages show help.
- /convert 100 USD EUR gets a Frankfurter rate.
- /weather New York shows current conditions from WeatherAPI.com.
- /compare Paris | London compares temperature and wind.
- /joke or /joke programming requests a safe joke from JokeAPI.
- /dog sends a photo from Dog CEO.

## Local checks

```sh
deno check supabase/functions/*/index.ts scripts/*.ts
deno lint scripts supabase/functions supabase/src test
deno task test
```

Tests mock external calls. See [deployment](supabase/README.md), [specifications](docs/specs/), [C4 sources](docs/c4/) and the [local](docs/deployment/local.puml) and [hosted](docs/deployment/hosted.puml) deployments.
