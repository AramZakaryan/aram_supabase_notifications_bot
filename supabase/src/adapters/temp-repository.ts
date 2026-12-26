import { createSupabaseClient } from "./supabase-client.ts";

export async function findTempById(id: string | null) {
  const { data, error } = await createSupabaseClient()
    .from("temp_for_del")
    .select("value")
    // Keep PostgreSQL bigint IDs as decimal strings to avoid JS number rounding.
    .filter("id", "eq", id)
    .maybeSingle();

  if (error) throw new Error("Temp lookup failed");
  return data;
}
