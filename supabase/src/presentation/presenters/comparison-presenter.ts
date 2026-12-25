import type { compareWeather } from "../../application/compare-weather.ts";
import { totalFormat } from "./number-format.ts";

export function comparisonPresenter(
  comparison: Awaited<ReturnType<typeof compareWeather>>,
) {
  if (comparison.kind === "invalid") {
    return `Please enter two city names separated by |.\nFormat: /compare <first city> | <second city>\nExample: /compare New York | Los Angeles`;
  }
  const lines = comparison.readings.map(({ city, result }) => {
    switch (result.kind) {
      case "not-found":
        return `Couldn't find the city “${city}”.`;
      case "unavailable":
        return `Weather unavailable for ${city}. Please try again later.`;
      case "weather":
        return `${result.city}, ${result.country} — ${result.description}, ${result.temperature}°C, wind ${result.wind} km/h`;
    }
  });
  if (comparison.kind === "compared") {
    const temperature = comparison.temperatureGap === 0
      ? "Both cities have the same temperature."
      : `${comparison.warmerCity} is ${
        totalFormat.format(comparison.temperatureGap)
      }°C warmer.`;
    const wind = comparison.windGap === 0
      ? "Wind speed is the same in both cities."
      : `Wind is ${
        totalFormat.format(comparison.windGap)
      } km/h stronger in ${comparison.windierCity}.`;
    lines.push(`${temperature} ${wind}`);
  }
  return lines.join("\n");
}
