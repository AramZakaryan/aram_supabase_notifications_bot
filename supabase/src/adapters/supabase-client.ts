import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "../config.ts";
import type { Database } from "../database.types.ts";

export function createSupabaseClient() {
  const { url, serviceRoleKey } = supabaseConfig();
  return createClient<Database>(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
