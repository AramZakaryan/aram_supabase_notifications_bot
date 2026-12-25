# Project instructions

Use Deno 2 and TypeScript. Run the [local checks](README.md#local-checks) after source changes. Use synthetic requests and mocked external calls for offline tests. Deployments, webhook registration and Storage uploads require explicit approval.

## Supabase Edge Functions

- supabase/config.toml defines three functions. Keep HTTP methods, headers, JSON validation and status codes in supabase/functions.
- telegram-webhook authenticates Telegram updates, invokes the router and requests delivery. Preserve chat and topic IDs. A failed photo delivery gets one text fallback. Acknowledge delivery failures after logging the update ID.
- set-webhook authenticates the operator and compares callback URLs before changing Telegram configuration. Verify the separate development identity before registration.
- health serves a constant status without credentials or network calls.
- Keep the local Docker stack and Tailscale tasks independently usable. Only dev:start composes the full development startup. Follow the [hosted guide](supabase/README.md) for production.

## Dependencies

Use presentation → application → adapters under supabase/src. The Edge Function composes these layers. The shared config module reads environment variables. Parse commands and arguments in presentation. Keep one use case per kebab-case file in application. Adapters own external HTTP calls, timeouts and provider validation. Never import a higher layer from an adapter.

Name formatters feature-presenter.ts and featurePresenter. Pure presenters return strings. The course permits an application-to-presenter exception, but the current implementation passes formatted fallback text into delivery. Preserve Russian greetings, help and warnings, English weather and currency results and the original language of jokes. Keep joke safety checks and the image host allowlist.

Never log tokens, headers, chat contents, provider error bodies or image URLs. Keep credentials and the bot link out of version control.

## Documentation

Write project documentation in English. Update docs/specs with behavior changes. Keep C4 and deployment diagrams as PlantUML sources only under docs/c4 and docs/deployment. Maintain matching previews for existing Mermaid use-case and provider sequences when editing those diagrams. Preview optional private Storage uploads with the appropriate docs task and --dry-run.
