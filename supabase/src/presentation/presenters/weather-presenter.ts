import type { getWeather } from "../../application/get-weather.ts";

const weatherHint = `Format: /weather <city>\nExample: /weather Paris`;

export function weatherPresenter(
  result: Awaited<ReturnType<typeof getWeather>>,
) {
  switch (result.kind) {
    case "missing-city":
      return `🤔 Please enter a city name.\n${weatherHint}`;
    case "not-found":
      return `❌ Couldn't find the city “${result.city}”.\n${weatherHint}`;
    case "unavailable":
      return "⚠️ The weather service is unavailable. Please try again later.";
    case "weather":
      return `🌤 ${result.city}, ${result.country} (${result.localTime})
${result.description}, ${result.temperature}°C (feels like ${result.feelsLike}°C)
Wind ${result.wind} km/h, humidity ${result.humidity}%`;
  }
}
