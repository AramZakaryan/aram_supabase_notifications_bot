import assert from "node:assert/strict";
import { planRoutes } from "../scripts/tunnel.ts";

const host = "test.ts.net";
const key = host + ":8443";
const bot = "/functions/v1/telegram-webhook";
const healthPath = "/functions/v1/health";
const handlers = Object.fromEntries(
  [bot, healthPath].map(
    (path) => [path, { Proxy: "http://127.0.0.1:55321" + path }],
  ),
);
const config = (Handlers: typeof handlers) => ({
  Web: { [key]: { Handlers } },
  AllowFunnel: { [key]: true },
});

Deno.test("publish only missing bot routes", () => {
  assert.deepEqual(planRoutes({}, host, "start"), [bot, healthPath]);
  assert.deepEqual(
    planRoutes(config({ [bot]: handlers[bot] }), host, "start"),
    [healthPath],
  );
  assert.deepEqual(planRoutes(config(handlers), host, "start"), []);
});
Deno.test("protect other routes on the same listener", () => {
  const shared = config({
    ...handlers,
    "/": { Proxy: "http://localhost:4100" },
  });
  assert.throws(() => planRoutes(shared, host, "start"), /Other HTTPS/);
  assert.deepEqual(planRoutes(shared, host, "stop"), [healthPath, bot]);
  assert.deepEqual(planRoutes({ Web: shared.Web }, host, "stop"), []);
});
Deno.test("reject conflicting proxies on start and stop", () => {
  const other = config({ [bot]: { Proxy: "http://localhost:4100" } });
  for (const action of ["start", "stop"] as const) {
    assert.throws(() => planRoutes(other, host, action), /Conflicting/);
  }
});
