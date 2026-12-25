export function dogPresenter(error: "unavailable" | "delivery"): string {
  return error === "delivery"
    ? "⚠️ Не получилось отправить фото, попробуй ещё раз."
    : "⚠️ Сервис с фото собак сейчас недоступен, попробуй позже.";
}
