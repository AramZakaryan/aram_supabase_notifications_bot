export async function fetchDogImage(): Promise<string | undefined> {
  try {
    const response = await fetch("https://dog.ceo/api/breeds/image/random", {
      signal: AbortSignal.timeout(3500),
      redirect: "error",
    });
    if (!response.ok) return;
    const data = await response.json();
    if (data?.status !== "success" || typeof data.message !== "string") return;
    const url = URL.parse(data.message);
    if (
      url?.origin === "https://images.dog.ceo" && !url.username &&
      !url.password && url.pathname !== "/"
    ) {
      return url.href;
    }
  } catch {
    // No image is available if the lookup fails or the payload is malformed.
  }
}
