import assert from "node:assert/strict";
import { validateLocal } from "../scripts/local.ts";
import handler from "../supabase/functions/set-webhook/index.ts";
import { registerWebhook } from "../scripts/webhook.ts";

const env = {
  PRODUCTION_BOT_ID: "123",
  DEV_TELEGRAM_TOKEN: "456:fake",
  TELEGRAM_BOT_USERNAME: "ExampleDevBot",
  WEATHER_API_KEY: "test",
  WEBHOOK_ADMIN_SECRET: "operator",
  WEBHOOK_SECRET: "callback",
};
Deno.test("local preflight blocks missing, mixed and production credentials", () => {
  assert.equal(validateLocal(env), "operator");
  for (
    const override of [
      { DEV_TELEGRAM_TOKEN: "123:fake" },
      { TELEGRAM_TOKEN: "123:fake" },
      { PRODUCTION_BOT_ID: "" },
      { WEBHOOK_SECRET: "operator" },
      { DEV_TELEGRAM_TOKEN: "" },
    ]
  ) {
    assert.throws(() => validateLocal({ ...env, ...override }));
  }
});

Deno.test("only a verified development bot changes its webhook, once per address", async () => {
  const original = globalThis.fetch;
  const saved = new Map(
    Object.keys({ ...env, TELEGRAM_TOKEN: "" }).map(
      (k) => [k, Deno.env.get(k)],
    ),
  );
  for (const [key, value] of Object.entries(env)) Deno.env.set(key, value);
  Deno.env.delete("TELEGRAM_TOKEN");
  let url = "";
  let username = "AnotherBot";
  const changes: string[] = [];
  const origin = "https://dev.example.ts.net:8443";
  try {
    globalThis.fetch = async (input, init) => {
      const req = new Request(input, init);
      if (req.url === "http://127.0.0.1:55321/functions/v1/set-webhook") {
        return handler.fetch(req);
      }
      assert.ok(req.url.startsWith("https://api.telegram.org/bot456:fake/"));
      assert.equal(req.headers.has("X-Webhook-Admin-Secret"), false);
      if (req.url.endsWith("/getMe")) {
        return Response.json({ ok: true, result: { id: 456, username } });
      }
      if (req.url.endsWith("/getWebhookInfo")) {
        return Response.json({ ok: true, result: { url } });
      }
      assert.ok(req.url.endsWith("/setWebhook"));
      url = new URLSearchParams(await req.text()).get("url")!;
      changes.push(url);
      return Response.json({ ok: true });
    };
    const sync = (host: string) =>
      registerWebhook(host, env.WEBHOOK_ADMIN_SECRET);
    await assert.rejects(() => sync(origin), /409/);
    username = env.TELEGRAM_BOT_USERNAME;
    await assert.rejects(() => sync("https://example.org"), /503/);
    assert.deepEqual(changes, []);
    await sync(origin);
    await sync(origin);
    await sync("https://new.example.ts.net:8443");
    assert.deepEqual(changes, [
      origin + "/functions/v1/telegram-webhook",
      "https://new.example.ts.net:8443/functions/v1/telegram-webhook",
    ]);
  } finally {
    globalThis.fetch = original;
    for (const [key, value] of saved) {
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    }
  }
});
