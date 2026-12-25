import assert from "node:assert/strict";
import { planRoutes } from "../scripts/tunnel.ts";

const host = "test.ts.net";
const key = host + ":443";
const bot = "/functions/v1/notifications-bot";
const admin = "/functions/v1/set-webhook";
const handlers = Object.fromEntries(
  [bot, admin].map(
    (path) => [path, { Proxy: "http://127.0.0.1:54321" + path }],
  ),
);
const config = (Handlers: typeof handlers) => ({
  Web: { [key]: { Handlers } },
  AllowFunnel: { [key]: true },
});

Deno.test("publish only missing bot routes", () => {
  assert.deepEqual(planRoutes({}, host, "start"), [bot, admin]);
  assert.deepEqual(
    planRoutes(config({ [bot]: handlers[bot] }), host, "start"),
    [admin],
  );
  assert.deepEqual(planRoutes(config(handlers), host, "start"), []);
});
Deno.test("protect other routes on the same listener", () => {
  const shared = config({
    ...handlers,
    "/": { Proxy: "http://localhost:4100" },
  });
  assert.throws(() => planRoutes(shared, host, "start"), /Other HTTPS/);
  assert.deepEqual(planRoutes(shared, host, "stop"), [admin, bot]);
  assert.deepEqual(planRoutes({ Web: shared.Web }, host, "stop"), []);
});
Deno.test("reject conflicting proxies on start and stop", () => {
  const other = config({ [bot]: { Proxy: "http://localhost:4100" } });
  for (const action of ["start", "stop"] as const) {
    assert.throws(() => planRoutes(other, host, action), /Conflicting/);
  }
});
