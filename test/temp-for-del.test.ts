import assert from "node:assert/strict";
import handler from "../supabase/functions/temp_for_del/index.ts";

const cases = [
  ["returns the selected value", [{ value: "demo" }], 200, { value: "demo" }],
  ["preserves a null value", [{ value: null }], 200, { value: null }],
  ["returns 404 for a missing row", [], 404, null],
  ["hides database errors", { message: "private details" }, 500, {
    error: "Query failed",
  }],
] as const;

for (const [name, body, status, expected] of cases) {
  Deno.test("temp_for_del " + name, async () => {
    const originalFetch = globalThis.fetch;
    const env = {
      SUPABASE_URL: "http://localhost:54321",
      SUPABASE_SERVICE_ROLE_KEY: "fake-key",
    };
    const previous = new Map(
      Object.keys(env).map((key) => [key, Deno.env.get(key)]),
    );
    const requests: Request[] = [];
    try {
      for (const [key, value] of Object.entries(env)) Deno.env.set(key, value);
      globalThis.fetch = (input, init) => {
        requests.push(new Request(input, init));
        return Promise.resolve(
          Response.json(body, { status: status === 500 ? 403 : 200 }),
        );
      };

      const id = status === 404 ? "9007199254740993" : "42";
      const response = await handler.fetch(
        new Request(`http://localhost/temp_for_del?id=${id}`),
      );
      assert.equal(requests.length, 1);
      const url = new URL(requests[0].url);
      assert.equal(requests[0].method, "GET");
      assert.equal(url.pathname, "/rest/v1/temp_for_del");
      assert.equal(url.searchParams.get("select"), "value");
      assert.equal(url.searchParams.get("id"), `eq.${id}`);
      assert.equal(response.status, status);
      assert.deepEqual(await response.json(), expected);
    } finally {
      globalThis.fetch = originalFetch;
      for (const [key, value] of previous) {
        if (value === undefined) Deno.env.delete(key);
        else Deno.env.set(key, value);
      }
    }
  });
}
