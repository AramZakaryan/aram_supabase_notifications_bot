export function botToken() {
  const token = Deno.env.get("TELEGRAM_BOT_TOKEN")?.trim();
  if (!token) throw new Error("Set TELEGRAM_BOT_TOKEN.");
  return token;
}

export function weatherKey() {
  return Deno.env.get("WEATHER_API_KEY")?.trim();
}

export function botUsername() {
  return Deno.env.get("TELEGRAM_BOT_USERNAME")?.trim().toLowerCase();
}
