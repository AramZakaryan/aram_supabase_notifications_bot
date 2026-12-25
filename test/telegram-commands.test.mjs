import assert from "node:assert/strict";
import bot from "../supabase/functions/notifications-bot/index.ts";

function test(name, run) {
  Deno.test(name, async () => {
    const restore = [];
    function mock(target, key, value) {
      const original = target[key];
      restore.push(() => {
        target[key] = original;
      });
      target[key] = value;
    }
    try {
      await run(mock);
    } finally {
      for (const reset of restore.reverse()) reset();
    }
  });
}

Deno.env.set("TELEGRAM_WEBHOOK_SECRET", "test-secret");
function fixture(t, provider, telegram) {
  let nextId = 1;
  const logs = [];
  for (const level of ["log", "info", "warn", "error"]) {
    t(console, level, (...args) => logs.push(JSON.stringify(args)));
  }
  const calls = [];
  const replies = [];
  const requests = [];
  t(globalThis, "fetch", (input, init) => {
    const url = new URL(input);
    if (url.hostname === "api.telegram.org") {
      const body = JSON.parse(init.body);
      calls.push({ method: url.pathname.split("/").pop(), body });
      const failure = telegram?.(calls.at(-1));
      if (failure) return failure;
      if (body.text) replies.push(body.text);
      return Response.json({ ok: true });
    }
    requests.push(url);
    return provider?.(url) ?? Response.json({}, { status: 500 });
  });
  function update(fields, secret = "test-secret") {
    return bot.fetch(
      new Request("http://localhost/functions/v1/notifications-bot", {
        method: "POST",
        headers: { "X-Telegram-Bot-Api-Secret-Token": secret },
        body: JSON.stringify({ update_id: nextId++, ...fields }),
      }),
    );
  }
  async function message(text, extra = {}) {
    const count = replies.length;
    const response = await update({
      message: { chat: { id: -42 }, message_thread_id: 5, text, ...extra },
    });
    assert.equal(response.status, 200);
    return replies[count];
  }
  return { update, message, requests, replies, calls, logs };
}

Deno.env.set("TELEGRAM_BOT_TOKEN", "test");
Deno.env.set("TELEGRAM_BOT_USERNAME", "MyBot");
Deno.env.set("WEATHER_API_KEY", "test-key");

test("routes greetings, unknown commands and media, and ignores edits and foreign commands", async (t) => {
  const { message, update, calls, requests } = fixture(t);
  const greeting = await message("  /START@mybot  ", {
    from: { first_name: "Anya" },
  });
  assert.match(greeting, /^👋 Привет, Anya!/);
  assert.match(await message("/start"), /^👋 Привет!/);
  const help = await message("hello");
  assert.match(help, /^Рад буду помочь, выбери команду:/);
  for (
    const example of [
      "/convert 100 USD EUR",
      "/weather Paris",
      "/compare Paris | London",
      "/joke programming",
      "/dog",
    ]
  ) {
    assert.ok(greeting.includes(example) && help.includes(example));
  }
  for (const input of ["/foo", undefined]) {
    assert.equal(await message(input, { sticker: {} }), help);
  }
  assert.equal(await message("/weather@OtherBot Paris"), undefined);
  assert.equal(
    (await update({ edited_message: { text: "/start" } })).status,
    200,
  );
  assert.equal(
    (await update({ message: { chat: { id: 1 }, text: "/start" } }, "wrong"))
      .status,
    403,
  );
  assert.equal(calls.length, 5);
  assert.equal(requests.length, 0);
  assert.ok(
    calls.every(({ body }) =>
      body.chat_id === -42 && body.message_thread_id === 5
    ),
  );
});

test("converts at the provider rate and date, with grouped and rounded output", async (t) => {
  const { message, requests, calls } = fixture(t, () =>
    Response.json({
      base: "USD",
      quote: "EUR",
      rate: 0.89318,
      date: "2026-11-10",
    }));
  assert.equal(
    await message("  /Convert@MyBot   1234,5  usd   eur  "),
    "💱 1234.5 USD = 1,102.6307 EUR\nExchange rate on 2026-11-10: 1 USD = 0.89318 EUR",
  );
  assert.equal(requests[0].href, "https://api.frankfurter.dev/v2/rate/usd/eur");
  assert.deepEqual(calls.map((c) => c.method), [
    "sendChatAction",
    "sendMessage",
  ]);
  assert.match(
    await message("/convert 12 eur EUR"),
    /12 EUR = 12 EUR\nExchange rate: 1 EUR = 1 EUR/,
  );
  for (
    const input of [
      "",
      "0 USD EUR",
      "-1 USD EUR",
      "abc USD EUR",
      "1 USD",
      "1 USD E1R",
      "1 USD EUR extra",
    ]
  ) {
    assert.match(
      await message("/convert " + input),
      /couldn't understand the request\.\nFormat:/,
    );
  }
  assert.equal(requests.length, 1);
});

test("keeps unsupported currencies distinct from network failures", async (t) => {
  const { message } = fixture(t, (url) => {
    if (url.pathname.endsWith("/xxx")) {
      return Response.json({ message: "invalid currency: XXX" }, {
        status: 422,
      });
    }
    throw new TypeError("network error");
  });
  assert.match(
    await message("/convert 100 USD XXX"),
    /Unknown currency \(XXX\)\.\nFormat:/,
  );
  assert.match(
    await message("/convert 100 USD EUR"),
    /exchange rate service is unavailable/,
  );
});

test("requests the full city name and formats current conditions", async (t) => {
  const { message, requests } = fixture(t, () =>
    Response.json({
      location: {
        name: "New York",
        country: "United States",
        localtime: "2026-11-11 14:30",
      },
      current: {
        condition: { text: "Overcast" },
        temp_c: 3,
        feelslike_c: -0.4,
        wind_kph: 14.4,
        humidity: 81,
      },
    }));
  assert.equal(
    await message("/Weather@MyBot  New   York"),
    "🌤 New York, United States (2026-11-11 14:30)\nOvercast, 3°C (feels like -0.4°C)\nWind 14.4 km/h, humidity 81%",
  );
  assert.equal(requests[0].pathname, "/v1/current.json");
  assert.deepEqual(Object.fromEntries(requests[0].searchParams), {
    key: "test-key",
    q: "New York",
    lang: "en",
  });
});

test("weather input, location and service errors have distinct replies", async (t) => {
  const { message, requests } = fixture(
    t,
    (url) =>
      url.searchParams.get("q") === "Nowhereville"
        ? Response.json({ error: { code: 1006 } }, { status: 400 })
        : Response.json({ error: { code: 2006 } }, { status: 401 }),
  );
  assert.match(await message("/weather"), /enter a city name\.\nFormat:/);
  assert.match(
    await message("/weather Nowhereville"),
    /find the city “Nowhereville”\.\nFormat:/,
  );
  const unavailable =
    "⚠️ The weather service is unavailable. Please try again later.";
  assert.equal(await message("/weather Paris"), unavailable);
  Deno.env.delete("WEATHER_API_KEY");
  try {
    assert.equal(await message("/weather Paris"), unavailable);
  } finally {
    Deno.env.set("WEATHER_API_KEY", "test-key");
  }
  assert.equal(requests.length, 2);
});

test("logs outcomes without incoming content, profile, contacts or Telegram error descriptions", async (t) => {
  const privateValues = [
    "Unlisted Person",
    "private-handle",
    "+15550101234",
    "private free text",
    "secret-chat-812",
    "8675309",
  ];
  const f = fixture(
    t,
    undefined,
    ({ body }) =>
      body.text?.startsWith("👋")
        ? Response.json({ ok: false, description: privateValues.join(" ") }, {
          status: 403,
        })
        : undefined,
  );
  const details = {
    chat: { id: 8675309, title: privateValues[4] },
    from: { first_name: privateValues[0], username: privateValues[1] },
  };
  for (
    const fields of [{ contact: { phone_number: privateValues[2] } }, {
      text: privateValues[3],
    }, { text: "/start" }]
  ) {
    assert.equal(
      (await f.update({ message: { ...details, ...fields } })).status,
      200,
    );
  }
  const output = f.logs.join("\n");
  assert.match(output, /delivered/);
  assert.match(output, /Could not deliver reply/);
  for (const value of privateValues) {
    assert.equal(output.includes(value), false);
  }
});

test("weather rejects provider selectors, IPs and coordinates before a lookup", async (t) => {
  const f = fixture(t);
  for (
    const location of [
      "auto:ip",
      "AuTo:IP",
      "8.8.8.8",
      "2001:db8::1",
      "-12.5, 45.6",
      "iata:CDG",
      "metar:EGLL",
      "id:123",
      "bulk",
      "...",
    ]
  ) {
    assert.ok(
      (await f.message("/weather " + location)).startsWith(
        `❌ Couldn't find the city “${location}”.`,
      ),
    );
  }
  assert.equal(f.requests.length, 0);
});

test("weather accepts international place names and punctuation", async (t) => {
  const f = fixture(t);
  for (
    const city of [
      "Երևան",
      "São Paulo",
      "St. John’s",
      "Aix-en-Provence",
      "Paris, France",
      "नई दिल्ली",
    ]
  ) {
    await f.message("/weather " + city);
  }
  assert.deepEqual(f.requests.map((url) => url.searchParams.get("q")), [
    "Երևան",
    "São Paulo",
    "St. John’s",
    "Aix-en-Provence",
    "Paris, France",
    "नई दिल्ली",
  ]);
});

function weather(city, temperature, wind) {
  return Response.json({
    location: { name: city, country: "US", localtime: "2026-11-11 14:30" },
    current: {
      condition: { text: "Clear" },
      temp_c: temperature,
      feelslike_c: temperature,
      wind_kph: wind,
      humidity: 60,
    },
  });
}

test("compares two concurrent lookups in input order and replies in the original topic", async (t) => {
  const first = Promise.withResolvers();
  const second = Promise.withResolvers();
  const f = fixture(
    t,
    (url) =>
      url.searchParams.get("q") === "New York" ? first.promise : second.promise,
  );
  const reply = f.message("/COMPARE@MyBot New York  |  Los Angeles");
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(f.requests.map((url) => url.searchParams.get("q")), [
    "New York",
    "Los Angeles",
  ]);
  second.resolve(weather("Los Angeles", 18.1, 10));
  first.resolve(weather("New York", 12.7, 18));
  assert.equal(
    await reply,
    "New York, US — Clear, 12.7°C, wind 18 km/h\nLos Angeles, US — Clear, 18.1°C, wind 10 km/h\nLos Angeles is 5.4°C warmer. Wind is 8 km/h stronger in New York.",
  );
  assert.deepEqual(
    f.calls.map((c) => [c.method, c.body.chat_id, c.body.message_thread_id]),
    [["sendChatAction", -42, 5], ["sendMessage", -42, 5]],
  );
});

test("validates both cities before looking up either one", async (t) => {
  const f = fixture(t);
  for (
    const input of [
      "",
      "Paris London",
      "| London",
      "Paris |",
      "Paris || Rome",
      "Paris | Rome | London",
      "Paris | auto:ip",
      "8.8.8.8 | Paris",
    ]
  ) {
    assert.equal(
      await f.message("/compare " + input),
      "Please enter two city names separated by |.\nFormat: /compare <first city> | <second city>\nExample: /compare New York | Los Angeles",
    );
  }
  assert.equal(f.requests.length, 0);
});

test("handles identical cities with one request and evaluates each tie independently", async (t) => {
  const f = fixture(t, (url) => {
    const city = url.searchParams.get("q");
    return weather(
      city,
      city === "Rome" ? 21 : 18,
      city === "London" ? 10 : 12,
    );
  });
  assert.match(
    await f.message("/compare Paris|pARis"),
    /Both cities have the same temperature\. Wind speed is the same in both cities\.$/,
  );
  assert.equal(f.requests.length, 1);
  assert.match(
    await f.message("/compare Paris|London"),
    /Both cities have the same temperature\. Wind is 2 km\/h stronger in Paris\.$/,
  );
  assert.match(
    await f.message("/compare Paris|Rome"),
    /Rome is 3°C warmer\. Wind speed is the same in both cities\.$/,
  );
});

test("reports lookup failures on either side without losing the available reading", async (t) => {
  const f = fixture(t, (url) => {
    switch (url.searchParams.get("q")) {
      case "Paris":
        return weather("Paris", 18, 12);
      case "Unknown":
        return Response.json({ error: { code: 1006 } }, { status: 400 });
      default:
        throw new Error("timeout");
    }
  });
  const paris = "Paris, US — Clear, 18°C, wind 12 km/h";
  const unknown = "Couldn't find the city “Unknown”.";
  const timeout = "Weather unavailable for Rome. Please try again later.";
  assert.equal(
    await f.message("/compare Unknown | Paris"),
    unknown + "\n" + paris,
  );
  assert.equal(
    await f.message("/compare Paris | Rome"),
    paris + "\n" + timeout,
  );
  assert.equal(
    await f.message("/compare Rome | Unknown"),
    timeout + "\n" + unknown,
  );
});

test("jokes use safe mode, normalized categories and a blank line between parts", async (t) => {
  const f = fixture(t, (url) =>
    Response.json({
      error: false,
      safe: true,
      ...(url.pathname.endsWith("/Any")
        ? { type: "single", joke: "One line." }
        : { type: "twopart", setup: "Question?", delivery: "Answer." }),
    }));
  assert.equal(await f.message("/joke"), "One line.");
  assert.equal(
    await f.message(" /Joke@MyBot   PROGRAMMING "),
    "Question?\n\nAnswer.",
  );
  assert.equal(await f.message("/joke@OtherBot"), undefined);
  assert.match(
    await f.message("/joke foo"),
    /категории «foo».\nФормат:.*\nНапример: \/joke programming/,
  );
  assert.match(
    await f.message("/joke programming please"),
    /Не понял запрос.\nФормат:/,
  );
  assert.deepEqual(f.requests.map((url) => url.href), [
    "https://v2.jokeapi.dev/joke/Any?safe-mode",
    "https://v2.jokeapi.dev/joke/Programming?safe-mode",
  ]);
});

test("distinguishes empty safe selection from failures and rejects unsafe or incomplete jokes", async (t) => {
  const responses = [
    Response.json({ error: true, code: 106 }, { status: 400 }),
    Response.json({ error: true, code: 106 }, { status: 503 }),
    Response.json({ error: true, code: 101 }),
    Response.json({
      error: false,
      safe: false,
      type: "single",
      joke: "unsafe",
    }),
    Response.json({
      error: false,
      safe: true,
      type: "twopart",
      setup: "Incomplete",
    }),
    new Response("invalid"),
  ];
  const f = fixture(t, () => {
    if (responses.length) return responses.shift();
    throw new Error("timeout");
  });
  assert.match(await f.message("/joke dark"), /категории «dark»/);
  for (let i = 0; i < 6; i++) {
    assert.equal(
      await f.message("/joke"),
      "⚠️ Сервис шуток сейчас недоступен, попробуй позже.",
    );
  }
  assert.match(await f.message("/start"), /\/dog/);
});

const dogImage = "https://images.dog.ceo/breeds/hound/photo.jpg";
const dogResponse = () =>
  Response.json({ status: "success", message: dogImage });

test("each dog request sends one captionless photo in the original topic", async (t) => {
  const f = fixture(t, dogResponse);
  for (const input of ["/dog", "/Dog@MyBot", "/dog please"]) {
    await f.message(input);
  }
  await f.message("/dog@OtherBot");
  assert.deepEqual(
    f.requests.map((url) => url.href),
    Array(3).fill("https://dog.ceo/api/breeds/image/random"),
  );
  assert.deepEqual(
    f.calls,
    Array(3).fill({
      method: "sendPhoto",
      body: { chat_id: -42, message_thread_id: 5, photo: dogImage },
    }),
  );
});

test("dog provider failures never forward an invalid image", async (t) => {
  const responses = [
    Response.json({ status: "error", message: dogImage }),
    Response.json({
      status: "success",
      message: "https://images.dog.ceo.example.org/photo.jpg",
    }),
    Response.json({ status: "success", message: "no URL" }),
    new Response("bad JSON"),
    new Response("", { status: 503 }),
  ];
  const f = fixture(t, () => {
    if (responses.length) return responses.shift();
    throw new Error("offline");
  });
  for (let i = 0; i < 6; i++) {
    assert.equal(
      await f.message("/dog"),
      "⚠️ Сервис с фото собак сейчас недоступен, попробуй позже.",
    );
  }
  assert.ok(f.calls.every((call) => call.method === "sendMessage"));
});

test("a rejected photo triggers one text fallback in the same topic", async (t) => {
  const f = fixture(
    t,
    dogResponse,
    ({ method }) =>
      method === "sendPhoto" ? Response.json({ ok: false }) : undefined,
  );
  assert.equal(
    await f.message("/dog"),
    "⚠️ Не получилось отправить фото, попробуй ещё раз.",
  );
  assert.deepEqual(f.calls.map((call) => call.method), [
    "sendPhoto",
    "sendMessage",
  ]);
  assert.equal(f.calls[1].body.message_thread_id, 5);
  assert.equal(f.calls[1].body.chat_id, -42);
  assert.match(await f.message("/start"), /\/joke/);
});

test("an outage during both photo and fallback delivery is acknowledged without leaking details", async (t) => {
  const f = fixture(t, dogResponse, () => {
    throw new Error("sensitive-details");
  });
  await f.message("/dog");
  assert.deepEqual(f.calls.map((call) => call.method), [
    "sendPhoto",
    "sendMessage",
  ]);
  assert.doesNotMatch(f.logs.join(""), /sensitive-details/);
});

Deno.test("serves health and echo via the function URL", async () => {
  const base = "http://localhost/functions/v1/notifications-bot";
  const health = await bot.fetch(new Request(base + "/health"));
  assert.deepEqual(await health.json(), { status: "ok" });
  const echo = await bot.fetch(new Request(base + "/echo?text=hello"));
  assert.deepEqual(await echo.json(), { text: "hello" });
  assert.equal((await bot.fetch(new Request(base + "/echo"))).status, 400);
  assert.equal((await bot.fetch(new Request(base))).status, 405);
});

Deno.test("protects both webhook paths and rejects malformed updates", async () => {
  for (
    const path of ["/notifications-bot", "/notifications-bot/telegram/webhook"]
  ) {
    const post = (secret, body) =>
      bot.fetch(
        new Request("http://localhost" + path, {
          method: "POST",
          body,
          headers: secret ? { "X-Telegram-Bot-Api-Secret-Token": secret } : {},
        }),
      );
    assert.equal((await post("", "{}")).status, 403);
    assert.equal((await post("test-secret", "{")).status, 400);
    assert.equal((await post("test-secret", "{}")).status, 400);
    assert.equal((await post("test-secret", '{"update_id":1}')).status, 200);
    Deno.env.delete("TELEGRAM_WEBHOOK_SECRET");
    try {
      assert.equal((await post("", "{}")).status, 503);
    } finally {
      Deno.env.set("TELEGRAM_WEBHOOK_SECRET", "test-secret");
    }
  }
});
