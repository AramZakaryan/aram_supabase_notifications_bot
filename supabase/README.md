# Hosted deployment

Use the existing Supabase project. The local project_id in config.toml only identifies Docker resources. The deploy task targets the hosted project explicitly. Confirm the target before running any remote command.

1. Authenticate the Supabase CLI. Store TELEGRAM_TOKEN, TELEGRAM_BOT_USERNAME, WEATHER_API_KEY, WEBHOOK_SECRET, WEBHOOK_ADMIN_SECRET and PUBLIC_URL as hosted function secrets. PUBLIC_URL is the HTTPS project origin without a trailing slash. Use distinct production secrets. Keep DEV_TELEGRAM_TOKEN and PRODUCTION_BOT_ID out of this environment.
2. Run `deno task deploy` after an approved change. All three functions use verify_jwt = false in config.toml.
3. GET /functions/v1/health must return HTTP 200 and `{"status":"ok"}`. Unauthenticated POSTs to /functions/v1/telegram-webhook and /functions/v1/set-webhook must return 403.
4. Put only the production WEBHOOK_ADMIN_SECRET in the ignored root .env for the operator task. Run `deno task webhook` with approval. It sends X-Webhook-Admin-Secret to the hosted set-webhook function. The function uses getWebhookInfo and calls setWebhook only if the URL differs.
5. Confirm the URL ends in /functions/v1/telegram-webhook. Test each command from Telegram. Check delivery logs and verify that no previous hosting service is still processing updates.

Telegram sends X-Telegram-Bot-Api-Secret-Token to the callback. Its value must match WEBHOOK_SECRET. Changing this secret alone does not change the callback URL. Coordinate re-registration during rotation. The health endpoint checks runtime availability only.
