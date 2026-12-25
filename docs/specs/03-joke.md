# 03 · Random joke

[User scenario](../use-cases/user/uc-joke.png) · [Service sequence](../use-cases/uc-joke.png) · [Components](../c4/components-joke.png) · [Technical sequence](../../.agents/joke-request-without-queue.png)

English translation of the week 2 business requirements (3 December 2026), adapted to the existing bot. See [weather](../spec/02-weather.md) and [dog photos](04-dog.md).

## Goal and scope

A Telegram user can request a safe English joke to lift their mood, optionally choosing a topic. Preserve currency conversion, weather and comparison behavior. Include the feature in the greeting and command list.

## Routing and contract

Trim whitespace and match the command and bot mention case-insensitively. Accept zero or one category word. Request GET https://v2.jokeapi.dev/joke/Any?safe-mode without credentials, replacing Any with the chosen category if supplied. Keep the original text and language. Return the joke field for single or the setup and delivery separated by a blank line for twopart.

## Acceptance scenarios

| ID | Input or condition | Expected outcome |
| --- | --- | --- |
| 1 | /joke | Random safe joke from any category |
| 2 | /joke programming | Programming joke |
| 3 | /Joke@MyBot PROGRAMMING addressed to this bot | Same category |
| 4 | Two parts | Setup, blank line, delivery |
| 5 | One part | Joke text |
| 6 | /joke foo or no safe match | ❌ Не нашёл шуток в категории «foo». Use the supplied category and append the hint below. |
| 7 | /joke programming please | 🤔 Не понял запрос. Append the hint. |
| 8 | Provider failure, unexpected payload or HTTP error other than no match | ⚠️ Сервис шуток сейчас недоступен, попробуй позже. Other commands continue to work. |
| 9 | /start | Greeting includes conversion, weather and joke examples |
| 10 | Unrecognized input | Рад буду помочь, выбери команду: followed by all commands |
| 11 | /weather Минск and /convert 10 usd eur | Existing behavior |

```text
Формат: /joke или /joke <категория>
Например: /joke programming
```

## Design decisions

Use the provider's canonical categories. Reject unknown names locally. JokeAPI returns error code 106 even on HTTP 400 for an empty selection. Treat other failures as unavailable. Require safe mode and a positive safety marker. Limit the provider call to 3.5 seconds. Keep Telegram delivery outside the use case.
