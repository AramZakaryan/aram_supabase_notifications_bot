import { findTempById } from "../adapters/temp-repository.ts";

export async function getTempValue(id: string | null) {
  try {
    const row = await findTempById(id);
    if (!row) return { kind: "not-found" } as const;
    return { kind: "found", value: row.value } as const;
  } catch {
    return { kind: "unavailable" } as const;
  }
}
