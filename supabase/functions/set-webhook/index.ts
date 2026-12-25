const webhookUrl =
  "https://raloebdeejwrxijipnij.supabase.co/functions/v1/notifications-bot";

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

    const token = Deno.env.get("TELEGRAM_BOT_TOKEN");
    const secret = Deno.env.get("TELEGRAM_WEBHOOK_SECRET");
    if (!token || !secret) {
      return new Response("Not configured", { status: 503 });
    }

    try {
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
        return Response.json({ ok: true, url: webhookUrl });
      }
    } catch {
      // The upstream request URL contains the bot token.
    }
    return new Response("Could not register webhook", { status: 502 });
  },
};
