import { botToken, botUsername } from "../../src/config.ts";

function target(req: Request) {
  const local = !!Deno.env.get("DEV_TELEGRAM_TOKEN");
  if (!local && req.headers.has("X-Dev-Origin")) return;
  const origin = local
    ? req.headers.get("X-Dev-Origin")
    : Deno.env.get("PUBLIC_URL");
  if (
    !origin ||
    !(local
      ? /^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.ts\.net:8443$/i
      : /^https:\/\/[a-z0-9-]+\.supabase\.co$/i).test(origin)
  ) return;
  return origin + "/functions/v1/telegram-webhook";
}

export default {
  async fetch(req: Request): Promise<Response> {
    if (req.method !== "POST") {
      return new Response(null, { status: 405, headers: { Allow: "POST" } });
    }
    const admin = Deno.env.get("WEBHOOK_ADMIN_SECRET");
    if (!admin) return new Response("Not configured", { status: 503 });
    if (req.headers.get("X-Webhook-Admin-Secret") !== admin) {
      return new Response("Forbidden", { status: 403 });
    }

    const webhookUrl = target(req);
    const secret = Deno.env.get("WEBHOOK_SECRET");
    let token: string;
    try {
      token = botToken();
    } catch {
      return new Response("Not configured", { status: 503 });
    }
    if (
      !webhookUrl || !secret || !/^[A-Za-z0-9_-]{1,256}$/.test(secret) ||
      secret === admin
    ) {
      return new Response("Not configured", { status: 503 });
    }
    try {
      const query = async (method: string) => {
        const response = await fetch(
          "https://api.telegram.org/bot" + token + "/" + method,
          {
            method: "POST",
            redirect: "error",
            signal: AbortSignal.timeout(7000),
          },
        );
        const data = await response.json();
        if (!response.ok || data.ok !== true) {
          throw new Error("Telegram unavailable");
        }
        return data.result;
      };
      if (Deno.env.get("DEV_TELEGRAM_TOKEN")) {
        const me = await query("getMe");
        if (
          !botUsername() || me.username?.toLowerCase() !== botUsername() ||
          String(me.id) !== token.split(":")[0]
        ) {
          return new Response("Unexpected development bot", { status: 409 });
        }
      }
      const current = await query("getWebhookInfo");
      if (typeof current?.url !== "string") {
        throw new Error("Invalid webhook info");
      }
      if (current.url === webhookUrl) {
        return Response.json({ ok: true, url: webhookUrl, changed: false });
      }
      const response = await fetch(
        `https://api.telegram.org/bot${token}/setWebhook`,
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(15000),
          body: new URLSearchParams({
            url: webhookUrl,
            secret_token: secret,
            allowed_updates: JSON.stringify(["message"]),
          }),
        },
      );
      if (response.ok && (await response.json()).ok === true) {
        return Response.json({ ok: true, url: webhookUrl, changed: true });
      }
    } catch {
      // The upstream request URL contains the bot token.
    }
    return new Response("Could not register webhook", { status: 502 });
  },
};
