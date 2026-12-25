import type { getJoke } from "../../application/get-joke.ts";

const hint = "Формат: /joke или /joke <категория>\nНапример: /joke programming";

export function jokePresenter(
  result: Awaited<ReturnType<typeof getJoke>>,
): string {
  switch (result.kind) {
    case "invalid":
      return `🤔 Не понял запрос.\n${hint}`;
    case "not-found":
      return `❌ Не нашёл шуток в категории «${result.category}».\n${hint}`;
    case "unavailable":
      return "⚠️ Сервис шуток сейчас недоступен, попробуй позже.";
    case "single":
      return result.joke;
    case "twopart":
      return `${result.setup}\n\n${result.delivery}`;
  }
}
