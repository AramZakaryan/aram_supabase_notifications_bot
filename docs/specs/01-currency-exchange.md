# Routing, greeting and currency conversion

The webhook accepts POST with the configured Telegram secret. It rejects a wrong secret (403) or malformed update (400). A valid update without a message needs no reply. Reply in the originating chat and topic. Log failed delivery without logging the message or credentials, then acknowledge the update.

Trim whitespace and route by the first word, ignoring case. If a username is configured, ignore commands addressed to a different bot. For /start, greet the user in Russian, include a first name when available and show examples of /convert, /weather, /compare, /joke and /dog. For unknown commands, plain text or non-text messages return the Russian command list including /start.

## Conversion scenarios

Send a best-effort typing action. Accept exactly three arguments after /convert.

| Input | Expected behavior |
| --- | --- |
| /convert 12,50 usd eur | Normalize the decimal separator and codes. Request the latest USD/EUR rate from Frankfurter v2 and report the converted amount, rate and date. |
| /convert 1 EUR EUR | Use rate 1 without a provider request or date. |
| Nonpositive or nonfinite amount, malformed number, missing or extra argument, currency other than three ASCII letters | Show English usage guidance and an example. |
| Provider identifies an unknown input code in a 422 response | Name the code and show guidance. |
| Timeout after 3.5 seconds, other error or unusable quote | Explain that rates are unavailable and suggest retrying. |

See the [currency sequence](../use-cases/user/uc-convert-currency.mmd) and [command router](../../supabase/src/presentation/commands.ts).
