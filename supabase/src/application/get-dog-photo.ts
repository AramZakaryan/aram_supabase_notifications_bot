import { fetchDogImage } from "../adapters/dog-ceo.ts";

export async function getDogPhoto() {
  const url = await fetchDogImage();
  if (!url) return { kind: "unavailable" } as const;
  return { kind: "photo", url } as const;
}
