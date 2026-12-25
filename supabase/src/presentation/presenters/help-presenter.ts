export const help = `Рад буду помочь, выбери команду:
/start — приветствие
/convert <сумма> <из валюты> <в валюту> — конвертация, например /convert 100 USD EUR
/weather <город> — погода сейчас, например /weather Paris
/compare <город> | <город> — сравнение погоды, например /compare Paris | London
/joke [категория] — шутка, например /joke programming
/dog — случайное фото собаки`;

export function greeting(firstName: string): string {
  return `👋 Привет${
    firstName ? ", " + firstName : ""
  }! Я умею конвертировать валюты, показывать и сравнивать погоду, шутить и присылать фото собак.
Попробуй, например:
/convert 100 USD EUR
/weather Paris
/compare Paris | London
/joke programming
/dog`;
}
