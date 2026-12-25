# Current weather

Follow the [shared routing rules](01-currency-exchange.md). Send a best-effort typing action. Join all words after /weather into one city name, trim and normalize to NFC.

| Scenario | Outcome |
| --- | --- |
| /weather New York | Request current conditions in English from WeatherAPI.com. Show city, country, local time, description, actual and apparent temperature in °C, wind in km/h and humidity as a percentage. |
| Missing name | Show usage and a Paris example without calling the provider. |
| Numeric coordinates, IP addresses, bulk selector or invalid characters | Treat as unknown without a lookup. Accept Unicode letters and marks, spaces, periods, apostrophes, commas and dashes. Require a letter. |
| WeatherAPI returns code 1006 with HTTP 400 | Identify the unknown city and show a hint. |
| Missing key, timeout after 3.5 seconds, provider error or malformed data | Report temporary unavailability without exposing the key. |

The [comparison command](02plus-compare-weather.md) uses the same validation and provider.
