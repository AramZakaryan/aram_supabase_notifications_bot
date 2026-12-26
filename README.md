# Telegram notifications bot

Two Supabase Edge Functions run on Deno. Telegram sends new messages to [notifications-bot](supabase/functions/notifications-bot/index.ts). An operator calls [set-webhook](supabase/functions/set-webhook/index.ts) to register that address with Telegram. Ordinary messages never trigger registration.

## Local Supabase

Start Docker and populate the ignored `.env.local` at the repository root using
[.env.example](.env.example). Run `deno task start` and leave the terminal open.
The [local Supabase script](scripts/local.ts) works without Tailscale. Starting, stopping or restarting Supabase leaves any existing Funnel routes unchanged.
Use a second terminal for `deno task stop` before closing the first terminal.
Use `deno task tunnel:stop` separately to remove public access.

| Task | Effect |
| --- | --- |
| `deno task start` | Start Supabase and serve both functions with `.env.local`. |
| `deno task status` | List this project's containers and their states without printing keys. |
| `deno task health` | Check the local bot HTTP endpoint. |
| `deno task functions:logs` | Follow the last 50 lines and new Edge Runtime logs. Ctrl+C ends the log viewer. |
| `deno task functions:stop` | Stop only this project's Edge Runtime container. All functions become unavailable. |
| `deno task functions:start` | Serve all functions on the running stack with `.env.local`. |
| `deno task functions:restart` | Stop the Edge Runtime and serve all functions again in the foreground. Use this after editing secrets or function settings. |
| `deno task stop` | Stop Supabase and retain the data volumes. |
| `deno task restart` | Restart Supabase, apply local seeds and serve functions with `.env.local`. |
| `deno task db:seed` | Apply `supabase/seeds/*.sql` in filename order in one transaction without restarting. |

Install `psql` for `restart` and `db:seed`. Keep seeds idempotent because every restart runs them again.

Use `deno task start`, `deno task restart` or `deno task supabase:start` to
create the project Docker network with loopback-only port publishing. The
last task starts the CLI stack without loading function secrets separately.
Running `supabase start` directly can recreate the network with public bindings.

In DBeaver, connect to `127.0.0.1:54322`, database `postgres`, using the local
Supabase CLI defaults (`postgres` for both username and password). Keep this
development database off public interfaces. Funnel routes are managed separately.

[Studio](http://127.0.0.1:54323) · [Edge Functions logs](http://127.0.0.1:54323/project/default/logs/edge-functions-logs)

Local tasks leave Telegram registration unchanged. If Telegram points to this
machine, stopping the runtime interrupts bot delivery until the functions are running again.

## Tailscale Funnel

The [tunnel script](scripts/tunnel.ts) manages Tailscale independently. It uses
curl, lsof, tailscale and tailscaled. Funnel checks the local HTTP endpoints
before publishing them. No tunnel command starts or stops Supabase.

For manual control, use the existing userspace daemon on
`/tmp/tailscaled.sock`. On a cold start, run `deno task tunnel:daemon` in a separate
terminal and keep it open. Run `deno task tunnel:up` if disconnected. This connects
the device as `aramzakaryanmac` and can restore saved Funnel routes.

With local functions running, use these commands from the repository root.

| Task | Effect |
| --- | --- |
| `deno task tunnel:start` | Publish both function paths under `/functions/v1/` (`notifications-bot` and `set-webhook`) on HTTPS port 443. Keep the webhook secrets configured. |
| `deno task tunnel:status` | Show the configured public routes and their local targets. |
| `deno task tunnel:health` | Request the bot health endpoint over public HTTPS. |
| `deno task tunnel:stop` | Remove these two routes only. Leave Tailscale and Supabase running. |
| `deno task tunnel:shutdown` | Remove the routes and disconnect and stop the dedicated daemon if it has no other routes. |

The tunnel persists in the background. Stop it before reusing port 54321.
These tasks never register a Telegram webhook. The separate `webhook` task targets the hosted project.

## Local checks

Install Deno 2 and run these commands from the repository root.

```sh
deno check supabase/functions/*/index.ts scripts/*.ts
deno task test
```

The tests call the handlers directly with synthetic requests and mock external APIs. They need no credentials, running server or network access. See the [local test diagram](docs/c4/deployment-local.png).

## Deployment and registration

See the [Supabase setup guide](supabase/README.md) for secrets, project selection, routes and Dashboard instructions.

- `deno task deploy` deploys the functions to the linked Supabase project.
- `deno task webhook` calls the deployed registration function. **This changes the live Telegram webhook.** Run it after initial deployment or a change to the bot, callback URL or Telegram webhook secret. Routine code updates do not require registration.

## Documentation mirror

Run `deno task docs:local --dry-run` to preview the documentation and tracked project files, excluding environment files. Run `deno task docs:local` to create or reuse the private [local project-docs bucket](http://127.0.0.1:54323/project/default/storage/files/buckets/project-docs) and verify each file.

Run `deno task docs:deploy --dry-run` to list files locally. Run `deno task docs:deploy` to upload and verify them in the private [project-docs bucket](https://supabase.com/dashboard/project/raloebdeejwrxijipnij/storage/files/buckets/project-docs). See the [Storage instructions](supabase/README.md#documentation-storage).

## Manual checks

Use the configured test bot name instead of MyBot. For failure cases use a local fetch stub in the test process as in [the webhook tests](test/telegram-commands.test.mjs). After each failure send /start to confirm the bot still responds.

| Message or scenario | Expected reply |
| --- | --- |
| GET /functions/v1/notifications-bot/health | HTTP 200 and `{"status":"ok"}` |
| `/start` | Greeting with examples for conversion, weather, comparison, jokes and photos |
| Ordinary text or sticker | Command prompt listing all six commands |
| `/weather Paris` | Current conditions in Paris |
| `/convert 10 usd eur` | Euro amount, rate and date |
| `/compare Paris \| London` | Both readings, temperature and wind differences |
| `/joke` | A safe English joke. Two-part jokes have a blank line before the punchline. |
| `/joke programming` or `/Joke@MyBot PROGRAMMING` | Programming joke in the same chat and topic |
| `/joke foo` or a category with no safe match | Category name and format hint |
| `/joke programming please` | Format hint with an example |
| `/dog` twice | Two captionless photo messages from independent requests |
| `/Dog@MyBot please` | Photo in the original topic. Extra words are ignored. |
| `/dog@OtherBot` with username configured | No reply |
| `/joke` with timeout, broken JSON or HTTP 503 | Joke service warning |
| `/dog` with timeout, invalid image URL or HTTP 503 | Dog service warning |
| `/dog` with Telegram rejecting sendPhoto | One text warning about photo delivery |

## Design

[System context](docs/c4/context.png) · [Containers](docs/c4/containers.png) · [Commands](docs/c4/components-commands.png) · [Webhook](docs/c4/components-webhook.png) · [Registration](docs/c4/components-registration.png) · [Supabase](docs/c4/deployment-supabase.png) · [Deployment sequence](docs/deployment/supabase-deployment.png)

- [Currency conversion](docs/spec/01-currency-exchange.md) and [technical sequence](.agents/currency-conversion-without-queue.png)
- [Current weather](docs/spec/02-weather.md) and [technical sequence](.agents/weather-request-without-queue.png)
- [Joke requirements](docs/specs/03-joke.md) and [sequence](docs/use-cases/uc-joke.png)
- [Dog requirements](docs/specs/04-dog.md) and [sequence](docs/use-cases/uc-dog.png)
- [Weather comparison](docs/spec/02plus-compare-weather.md) compares conditions in two cities. If one lookup fails, the other reading remains visible.
