export function developmentToken(token: string, productionId: string) {
  if (
    !/^[1-9]\d*:[\w-]+$/.test(token) || !/^[1-9]\d*$/.test(productionId) ||
    token.split(":")[0] === productionId
  ) {
    throw new Error(
      "Expected a separate DEV_TELEGRAM_TOKEN and PRODUCTION_BOT_ID.",
    );
  }
  return token;
}

export function botToken() {
  const token = Deno.env.get("TELEGRAM_TOKEN")?.trim();
  const dev = Deno.env.get("DEV_TELEGRAM_TOKEN")?.trim();
  if (dev && !token) {
    return developmentToken(dev, Deno.env.get("PRODUCTION_BOT_ID") ?? "");
  }
  if (!token || dev) throw new Error("Expected exactly one bot token.");
  return token;
}

export function weatherKey() {
  return Deno.env.get("WEATHER_API_KEY")?.trim();
}

export function botUsername() {
  return Deno.env.get("TELEGRAM_BOT_USERNAME")?.trim().toLowerCase();
}
