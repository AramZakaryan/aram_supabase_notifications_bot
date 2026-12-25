# Supabase operations

Run commands from the [repository root](../README.md). The two functions share project secrets. The bot imports its command logic from [src](src/).

## Select the target

Use Deno 2 and the Supabase CLI. The current project reference is `raloebdeejwrxijipnij`. For a fresh checkout, sign in and link the intended project before deploying.

```sh
supabase login
supabase link --project-ref raloebdeejwrxijipnij
```

Linking controls where the CLI deploys. The [registration client](../scripts/webhook.ts), the [network permission](../deno.json) and the [callback URL](functions/set-webhook/index.ts) independently target this project. Update all three and the [registration tests](../test/set-webhook.test.ts) before using another project. Use a separate bot for experiments.

## Configure secrets

Open **Edge Functions → Secrets** in the target project. See [.env.example](../.env.example) for the variable names.

| Variable | Purpose |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | Authenticate delivery and registration with Telegram. |
| `TELEGRAM_WEBHOOK_SECRET` | Verify incoming Telegram requests. Use 1–256 random letters, digits, underscores or hyphens. |
| `WEBHOOK_ADMIN_SECRET` | Authorize registration. Generate a separate random value and keep a matching copy in the ignored root `.env` for the Deno task. |
| `TELEGRAM_BOT_USERNAME` | Optional username without @ for filtering commands addressed to other bots. |
| `WEATHER_API_KEY` | Enable weather lookups and comparisons. |

The registration client only needs `WEBHOOK_ADMIN_SECRET`. Keep real credentials and local CLI state out of Git.

## Deploy and check

Run the [local checks](../README.md#local-checks) first. With deployment approval, run the following commands.

```sh
deno task deploy
curl -i https://raloebdeejwrxijipnij.supabase.co/functions/v1/notifications-bot/health
```

Expect HTTP 200 and `{"status":"ok"}`. This checks routing only. It does not verify credentials or call Telegram. See the [deployment sequence](../docs/deployment/supabase-deployment.png).

## Register the webhook

Registration replaces the bot's current callback. Choose one method when registration is needed.

- **Terminal** — run `deno task webhook` from the root.
- **Dashboard** — open [set-webhook](https://supabase.com/dashboard/project/raloebdeejwrxijipnij/functions/set-webhook), click **Test**, select **POST**, use `{}` as the body and add the header `X-Webhook-Admin-Secret` with the value of `WEBHOOK_ADMIN_SECRET`. Click **Send Request** once. Remove the secret from the form afterward.

The function ignores the body and calls Telegram's `setWebhook` for message updates only. HTTP 200 with `ok: true` and a URL ending in `/functions/v1/notifications-bot` confirms registration. A 403 indicates an invalid or missing admin header, 405 a wrong method, 503 missing configuration and 502 a failed Telegram registration.

## Request routing

All routes below start with `/functions/v1/`. [config.jsonc](config.jsonc) disables gateway JWT verification for both functions. Each POST handler checks its own secret.

| Request | Behavior |
| --- | --- |
| `GET notifications-bot/health` | Return a public status response. |
| `GET notifications-bot/echo?text=hello` | Echo the text. Missing text returns 400. |
| `POST notifications-bot` | Check `X-Telegram-Bot-Api-Secret-Token` and process new messages. The alias `notifications-bot/telegram/webhook` also works. |
| `POST set-webhook` | Verify the admin header and register the fixed callback. |

The [Telegram handler](src/presentation/telegram.ts) ignores edits and acknowledges valid updates even when reply delivery fails. Check **notifications-bot → Logs** for delivery failures by update ID.

## Documentation storage

### Local Storage

Run `deno task docs:local --dry-run` to preview the files and `deno task docs:local` to upload them to the local Storage API on port 54321. The local selection includes the hosted documentation set plus tracked project files such as source code, configuration and tests. It excludes `.env` and `.env.*` files, including the example. The task creates a private `project-docs` bucket if needed, refuses a public bucket and verifies each upload. It uses the local service role key from CLI status or the local Studio container when Auth is disabled. The key stays in memory. Open [local Storage](http://127.0.0.1:54323/project/default/storage/files) to browse the files.

### Hosted Storage

The [upload script](../scripts/deploy-docs.ts) targets the existing private `project-docs` bucket in `raloebdeejwrxijipnij`. Use an authenticated Supabase CLI 3 session with permission to read project API keys. The script obtains the default secret key in memory. Do not put that key in source control or in the bot configuration.

1. Review `deno task docs:deploy --dry-run` from the repository root. The list includes tracked and non-ignored untracked Markdown files, the root `deno.json` and files under `docs/`, `.agents/` and `scripts/`. Review new files for sensitive information before uploading.
2. Run `deno task docs:deploy` to upload the working copies at their repository-relative paths. The task checks that the bucket is private, overwrites matching objects and verifies each upload by reading it back. It leaves remote-only objects intact.
3. Browse **Storage → project-docs** in the Dashboard. If a transfer fails, correct the error and rerun the task. This task runs independently of Edge Function deployment and Telegram registration.
