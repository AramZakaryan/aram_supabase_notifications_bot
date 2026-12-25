import { sendMessage, sendPhoto, sendTyping } from "../adapters/telegram.ts";
export async function typing(
  chatId: number,
  threadId: number | undefined,
  updateId: number,
) {
  try {
    await sendTyping(chatId, threadId);
  } catch {
    console.warn("Could not show typing for update", updateId);
  }
}

export async function deliver(
  chatId: number,
  threadId: number | undefined,
  updateId: number,
  reply: string | { url: string },
  photoWarning: string,
) {
  try {
    if (typeof reply === "string") {
      await sendMessage(chatId, reply, threadId);
    } else {
      try {
        await sendPhoto(chatId, reply.url, threadId);
      } catch {
        console.warn("Could not deliver photo for update", updateId);
        await sendMessage(chatId, photoWarning, threadId);
      }
    }
    console.info("Telegram reply delivered", updateId);
  } catch {
    console.error("Could not deliver reply for update", updateId);
  }
}
