import { botToken } from "../../src/config.ts";
import { commandReply } from "../../src/presentation/commands.ts";
import { deliver, typing } from "../../src/application/delivery.ts";
import { dogPresenter } from "../../src/presentation/presenters/dog-presenter.ts";

export default {
  async fetch(req: Request): Promise<Response> {
    if (req.method !== "POST") {
      return new Response(null, { status: 405, headers: { Allow: "POST" } });
    }
    const webhookSecret = Deno.env.get("WEBHOOK_SECRET");
    if (!webhookSecret || !/^[A-Za-z0-9_-]{1,256}$/.test(webhookSecret)) {
      return Response.json({ error: "Webhook not configured" }, {
        status: 503,
      });
    }
    if (req.headers.get("X-Telegram-Bot-Api-Secret-Token") !== webhookSecret) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
      botToken();
    } catch {
      return Response.json({ error: "Bot not configured" }, { status: 503 });
    }
    let update;
    try {
      update = await req.json();
    } catch {
      return Response.json({ error: "Invalid JSON" }, { status: 400 });
    }
    if (!Number.isSafeInteger(update?.update_id)) {
      return Response.json({ error: "Invalid Telegram update" }, {
        status: 400,
      });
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
    const reply = await commandReply(
      text,
      firstName,
      () => typing(chatId, threadId, update.update_id),
    );
    if (reply) {
      await deliver(
        chatId,
        threadId,
        update.update_id,
        reply,
        dogPresenter("delivery"),
      );
    }
    return Response.json({ ok: true });
  },
};
