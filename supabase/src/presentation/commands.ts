import { botUsername } from "../config.ts";
import { convertCurrency } from "../application/convert-currency.ts";
import { compareWeather } from "../application/compare-weather.ts";
import { getWeather } from "../application/get-weather.ts";
import { getJoke } from "../application/get-joke.ts";
import { getDogPhoto } from "../application/get-dog-photo.ts";
import { jokePresenter } from "./presenters/joke-presenter.ts";
import { dogPresenter } from "./presenters/dog-presenter.ts";
import { greeting, help } from "./presenters/help-presenter.ts";
import { currencyPresenter } from "./presenters/currency-presenter.ts";
import { weatherPresenter } from "./presenters/weather-presenter.ts";
import { comparisonPresenter } from "./presenters/comparison-presenter.ts";

export async function commandReply(
  text: string,
  firstName: string,
  showTyping: () => Promise<void>,
) {
  const [word, ...args] = text.trim().split(/\s+/);
  const match = /^(\/\w+)(?:@(\w+))?$/i.exec(word);
  const username = botUsername();
  if (match?.[2] && username && match[2].toLowerCase() !== username) return;
  switch (match?.[1].toLowerCase()) {
    case "/start":
      return greeting(firstName);
    case "/joke":
      return jokePresenter(await getJoke(args));
    case "/dog": {
      const result = await getDogPhoto();
      return result.kind === "photo" ? result : dogPresenter(result.kind);
    }
    case "/convert":
      await showTyping();
      return currencyPresenter(await convertCurrency(args));
    case "/weather":
      await showTyping();
      return weatherPresenter(await getWeather(args.join(" ")));
    case "/compare":
      await showTyping();
      return comparisonPresenter(
        await compareWeather(args.join(" ").split("|")),
      );
    default:
      return help;
  }
}
