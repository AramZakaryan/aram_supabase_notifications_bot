import { fetchJoke } from "../adapters/joke-api.ts";

const categories = [
  "Any",
  "Misc",
  "Programming",
  "Dark",
  "Pun",
  "Spooky",
  "Christmas",
];

export async function getJoke(args: string[]) {
  if (args.length > 1) return { kind: "invalid" } as const;
  const input = args[0] ?? "Any";
  const category = categories.find((name) =>
    name.toLowerCase() === input.toLowerCase()
  );
  if (!category) return { kind: "not-found", category: input } as const;

  const result = await fetchJoke(category);
  if (result.kind === "empty") {
    return { kind: "not-found", category: input } as const;
  }
  return result;
}
