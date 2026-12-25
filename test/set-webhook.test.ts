import assert from "node:assert/strict";
import handler from "../supabase/functions/set-webhook/index.ts";
import { registerWebhook } from "../scripts/webhook.ts";

const base = "https://raloebdeejwrxijipnij.supabase.co/functions/v1/";
const endpoint = base + "set-webhook";
const post = () =>
  new Request(endpoint, {
    method: "POST",
    headers: { "X-Webhook-Admin-Secret": "admin" },
  });

Deno.test("rejects missing configuration, wrong methods and unauthorized requests", async () => {
  Deno.env.delete("WEBHOOK_ADMIN_SECRET");
  assert.equal((await handler.fetch(post())).status, 503);
  Deno.env.set("WEBHOOK_ADMIN_SECRET", "admin");
  assert.equal((await handler.fetch(new Request(endpoint))).status, 405);
  for (
    const headers of [
      new Headers(),
      new Headers({ "X-Webhook-Admin-Secret": "wrong" }),
    ]
  ) {
    assert.equal(
      (await handler.fetch(new Request(endpoint, { method: "POST", headers })))
        .status,
      403,
    );
  }
});

Deno.test("task calls the admin endpoint and registers only the fixed bot URL", async () => {
  Deno.env.set("WEBHOOK_ADMIN_SECRET", "admin");
  Deno.env.set("TELEGRAM_BOT_TOKEN", "fake");
  Deno.env.set("TELEGRAM_WEBHOOK_SECRET", "telegram");
  const original = globalThis.fetch;
  const requests: Request[] = [];
  try {
    globalThis.fetch = (input, init) => {
      const req = new Request(input, init);
      requests.push(req);
      if (requests.length === 1) return handler.fetch(req);
      return Promise.resolve(Response.json({ ok: true }));
    };
    assert.equal(await registerWebhook(), base + "notifications-bot");
    assert.equal(requests.length, 2);
    const [admin, telegram] = requests;
    assert.equal(admin.url, endpoint);
    assert.equal(admin.method, "POST");
    assert.equal(admin.headers.get("X-Webhook-Admin-Secret"), "admin");
    assert.equal(telegram.url, "https://api.telegram.org/botfake/setWebhook");
    assert.equal(telegram.headers.has("X-Webhook-Admin-Secret"), false);
    assert.deepEqual(
      Object.fromEntries(new URLSearchParams(await telegram.text())),
      {
        url: base + "notifications-bot",
        secret_token: "telegram",
        allowed_updates: '["message"]',
      },
    );
    globalThis.fetch = () => Promise.resolve(Response.json({ ok: false }));
    assert.equal((await handler.fetch(post())).status, 502);
    globalThis.fetch = () => Promise.reject(new Error("fake-token"));
    const failed = await handler.fetch(post());
    assert.equal(failed.status, 502);
    assert.doesNotMatch(await failed.text(), /fake-token/);
  } finally {
    globalThis.fetch = original;
  }
});
