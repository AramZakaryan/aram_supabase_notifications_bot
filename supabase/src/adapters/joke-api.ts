export type JokeResult =
  | { kind: "single"; joke: string }
  | { kind: "twopart"; setup: string; delivery: string }
  | { kind: "empty" }
  | { kind: "unavailable" };

function hasText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export async function fetchJoke(category: string): Promise<JokeResult> {
  try {
    const response = await fetch(
      `https://v2.jokeapi.dev/joke/${encodeURIComponent(category)}?safe-mode`,
      {
        signal: AbortSignal.timeout(3500),
        redirect: "error",
      },
    );
    const data = await response.json();
    if (
      (response.ok || response.status === 400) && data?.error === true &&
      data.code === 106
    ) {
      return { kind: "empty" };
    }
    if (!response.ok || data?.error !== false || data.safe !== true) {
      return { kind: "unavailable" };
    }
    if (data.type === "single" && hasText(data.joke)) {
      return { kind: "single", joke: data.joke };
    }
    if (
      data.type === "twopart" && hasText(data.setup) && hasText(data.delivery)
    ) {
      return { kind: "twopart", setup: data.setup, delivery: data.delivery };
    }
  } catch {
    // Network errors, timeouts and invalid JSON share the same outcome.
  }
  return { kind: "unavailable" };
}
