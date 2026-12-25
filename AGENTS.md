# Project instructions

Use Deno 2. Run the [local checks](README.md#local-checks) after changing TypeScript sources. Test both Edge Functions with synthetic requests and mocked fetch calls. Keep tests offline. Deployment and webhook registration affect the live bot and require explicit approval.

## Project structure

| Path | Purpose |
| --- | --- |
| `deno.json` | Defines test, function deployment, documentation upload and webhook tasks, including permissions for local scripts. |
| `supabase/config.jsonc` | Maps both functions to their entry points. Both handlers enforce their own POST authentication. |
| `supabase/functions/notifications-bot/index.ts` | Routes health, echo and Telegram requests through the exported fetch handler. |
| `supabase/functions/set-webhook/index.ts` | Authorizes the operator and registers the fixed callback URL with Telegram. |
| `scripts/deploy-docs.ts` | Mirrors documentation to private Storage. Preview with `deno task docs:deploy --dry-run` before an authorized upload. |
| `scripts/webhook.ts` | Calls set-webhook with the admin secret. |
| `supabase/src/presentation/telegram.ts` | Verifies the Telegram secret, validates updates and delivers replies to the original chat and topic. |
| `supabase/src/presentation/commands.ts` | Parses commands, selects use cases and maps results to replies. |
| `supabase/src/presentation/presenters/` | Formats text. Greeting, help and new warnings follow the Russian course copy. Existing weather, comparison and currency responses stay in English. |
| `supabase/src/config.ts` | Reads the bot token, bot username and weather key. |
| `supabase/src/application/` | Validates requests and returns channel-independent results. |
| `supabase/src/adapters/` | Calls Telegram, Frankfurter, WeatherAPI.com, JokeAPI and Dog CEO. |
| `docs/specs/` | Week 2 requirements for jokes and photos in English. |
| `docs/spec/` | Requirements and acceptance criteria for currency conversion and weather lookup. |
| `.agents/` | Technical sequences for each provider-backed command, from parsing to Telegram delivery. |
| `docs/use-cases/` | Week 2 service sequences, including failure paths. |
| `docs/use-cases/user/` | Mermaid sequence diagrams for the user scenarios in the specifications. |
| `docs/c4/` | Architecture diagrams covering system context, containers, components and deployment. |
| `docs/deployment/` | Sequence diagram for Supabase deployment and Telegram registration. |

Keep editable Mermaid sources and matching PNG previews together. Update both when changing a diagram. Write documentation in English.

## Layer rules

- Dependencies flow from presentation to application to adapters. The webhook also uses the Telegram adapter for delivery. Adapters never import application or presentation code. Keep command parsing in presentation and provider validation in adapters.
- Use kebab-case files and plain functions with data objects. Keep one use case per file. Name text formatters `<feature>-presenter.ts` and `<feature>Presenter`. Presenters only return strings. The course allows a temporary application-to-presenter dependency, but this project keeps formatting in presentation.
- For jokes use one case-insensitive category, default Any, safe mode and the provider safety marker. Code 106 means no matching joke. Ignore extra words for dog requests. Each dog lookup returns a validated image URL or an unavailable result. The webhook calls sendPhoto without a caption and attempts one text warning on failure. Preserve the same topic for both.
- Keep log messages free of tokens, chat contents, image URLs and provider error bodies. Keep the public bot link out of README.

## Planned evolution

Keep the use cases independent of the transport. If delivery moves to a queue, preserve the chat, topic and reply type in the delivery job. Keep retry policy outside the presenters.

## Webhook setup

Follow the [Supabase guide](supabase/README.md). Keep the admin and Telegram webhook secrets distinct. Never log request headers or Telegram API URLs containing credentials. Keep the registration target fixed in code. When changing projects, update both endpoint constants, the task network permission and the registration tests together.

## Reply delivery

The webhook sends each reply directly to Telegram during request handling. Logs record delivery outcomes and update IDs. A failed send is logged and the webhook acknowledges the update.
