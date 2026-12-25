import type { convertCurrency } from "../../application/convert-currency.ts";
import { totalFormat } from "./number-format.ts";

const convertHint =
  `Format: /convert <amount> <source currency> <target currency>\nExample: /convert 100 USD EUR`;

export function currencyPresenter(
  result: Awaited<ReturnType<typeof convertCurrency>>,
) {
  switch (result.kind) {
    case "invalid":
      return `🤔 I couldn't understand the request.\n${convertHint}`;
    case "unknown":
      return `❌ Unknown currency (${result.code}).\n${convertHint}`;
    case "unavailable":
      return "⚠️ The exchange rate service is unavailable. Please try again later.";
    case "converted": {
      const { amount, from, to, total, rate, date } = result;
      const rateLabel = date ? `Exchange rate on ${date}` : "Exchange rate";
      return `💱 ${amount} ${from} = ${
        totalFormat.format(total)
      } ${to}\n${rateLabel}: 1 ${from} = ${rate} ${to}`;
    }
  }
}
