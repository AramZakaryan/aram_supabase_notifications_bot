import { sendMessage, sendPhoto, sendTyping } from "../adapters/telegram.ts";
import { dogPresenter } from "./presenters/dog-presenter.ts";
import { commandReply } from "./commands.ts";

export async function handleTelegram(req: Request) {
  const webhookSecret = Deno.env.get("TELEGRAM_WEBHOOK_SECRET");
  if (!webhookSecret || !/^[A-Za-z0-9_-]{1,256}$/.test(webhookSecret)) {
    return Response.json({ error: "Webhook not configured" }, { status: 503 });
  }
  if (req.headers.get("X-Telegram-Bot-Api-Secret-Token") !== webhookSecret) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!Deno.env.get("TELEGRAM_BOT_TOKEN")?.trim()) {
    return Response.json({ error: "Bot not configured" }, { status: 503 });
  }
  let update;
  try {
    update = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!Number.isSafeInteger(update?.update_id)) {
    return Response.json({ error: "Invalid Telegram update" }, { status: 400 });
  }
  const message = update.message;
  if (!message) return Response.json({ ok: true });
  const chatId = message.chat?.id;
  if (!Number.isSafeInteger(chatId)) {
    return Response.json({ error: "Invalid Telegram chat" }, { status: 400 });
  }

  const threadId = message.message_thread_id;
  const text = typeof message.text === "string" ? message.text : "";
  const firstName = typeof message.from?.first_name === "string"
    ? message.from.first_name.trim()
    : "";
  const reply = await commandReply(text, firstName, async () => {
    try {
      await sendTyping(chatId, threadId);
    } catch {
      console.warn("Could not show typing for update", update.update_id);
    }
  });
  if (reply) {
    try {
      if (typeof reply === "string") {
        await sendMessage(chatId, reply, threadId);
      } else {
        try {
          await sendPhoto(chatId, reply.url, threadId);
        } catch {
          console.warn("Could not deliver photo for update", update.update_id);
          await sendMessage(chatId, dogPresenter("delivery"), threadId);
        }
      }
      console.info("Telegram reply delivered", update.update_id);
    } catch {
      console.error("Could not deliver reply for update", update.update_id);
    }
  }
  return Response.json({ ok: true });
}
