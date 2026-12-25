# Telegram notifications bot

Two Supabase Edge Functions run on Deno. Telegram sends new messages to [notifications-bot](supabase/functions/notifications-bot/index.ts). An operator calls [set-webhook](supabase/functions/set-webhook/index.ts) to register that address with Telegram. Ordinary messages never trigger registration.

## Local checks

Install Deno 2 and run these commands from the repository root.

```sh
deno check supabase/functions/*/index.ts scripts/webhook.ts
deno task test
```

The tests call the handlers directly with synthetic requests and mock external APIs. They need no credentials, running server or network access. See the [local test diagram](docs/c4/deployment-local.png).

## Deployment and registration

See the [Supabase setup guide](supabase/README.md) for secrets, project selection, routes and Dashboard instructions.

- `deno task deploy` deploys the functions to the linked Supabase project.
- `deno task webhook` calls the deployed registration function. **This changes the live Telegram webhook.** Run it after initial deployment or a change to the bot, callback URL or Telegram webhook secret. Routine code updates do not require registration.

## Documentation mirror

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
