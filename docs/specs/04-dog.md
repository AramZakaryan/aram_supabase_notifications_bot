# 04 · Random dog photo

[User scenario](../use-cases/user/uc-dog.png) · [Service sequence](../use-cases/uc-dog.png) · [Components](../c4/components-dog.png) · [Technical sequence](../../.agents/dog-request-without-queue.png)

English translation of the week 2 business requirements (3 December 2026), adapted to the existing bot. See [jokes](03-joke.md).

## Goal and scope

A Telegram user can see a random dog photo directly in the conversation. Keep all existing commands working. Advertise the feature in the greeting and command list. Give a clear explanation when the image service or delivery fails.

## Routing and contract

Trim whitespace, match the command and bot mention case-insensitively and ignore trailing words. For every request call GET https://dog.ceo/api/breeds/image/random without credentials. A successful response contains status success and an image URL in message. Send one photo without a caption to the original chat and topic.

## Acceptance scenarios

| ID | Input or condition | Expected outcome |
| --- | --- | --- |
| 1 | /dog | One inline photo without a caption |
| 2 | Two consecutive requests | Two independent lookups and replies. Random results may repeat. |
| 3 | /Dog@MyBot addressed to this bot | Photo in the group |
| 4 | /dog please | Photo |
| 5 | Provider error, invalid data or timeout | ⚠️ Сервис с фото собак сейчас недоступен, попробуй позже. |
| 6 | Telegram rejects the photo | ⚠️ Не получилось отправить фото, попробуй ещё раз. |
| 7 | /start | Examples of every command |
| 8 | Unrecognized input | Рад буду помочь, выбери команду: followed by all commands |
| 9 | /joke | Existing joke behavior |

## Design decisions

Allow only HTTPS photo URLs from images.dog.ceo. Bound the lookup to 3.5 seconds. Telegram fetches the photo via sendPhoto. The webhook handles delivery failure with one text attempt and continues serving other requests. A complete Telegram outage prevents delivery of that fallback.
