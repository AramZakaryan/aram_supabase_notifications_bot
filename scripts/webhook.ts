const endpoint =
  "https://raloebdeejwrxijipnij.supabase.co/functions/v1/set-webhook";

export async function registerWebhook() {
  const admin = Deno.env.get("WEBHOOK_ADMIN_SECRET");
  if (!admin) throw new Error("Set WEBHOOK_ADMIN_SECRET in .env");
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "X-Webhook-Admin-Secret": admin },
    redirect: "error",
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) {
    throw new Error(`set-webhook failed (HTTP ${response.status})`);
  }
  const result = await response.json();
  if (result.ok !== true) {
    throw new Error("Webhook registration was not confirmed");
  }
  return result.url;
}

if (import.meta.main) {
  console.log(`Webhook registered: ${await registerWebhook()}`);
}
