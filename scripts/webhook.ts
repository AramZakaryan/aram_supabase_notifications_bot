const endpoint =
  "https://raloebdeejwrxijipnij.supabase.co/functions/v1/set-webhook";

export async function registerWebhook(devOrigin?: string, secret?: string) {
  const admin = secret ?? Deno.env.get("WEBHOOK_ADMIN_SECRET");
  if (!admin) throw new Error("Set WEBHOOK_ADMIN_SECRET in .env");
  const response = await fetch(
    devOrigin ? "http://127.0.0.1:55321/functions/v1/set-webhook" : endpoint,
    {
      method: "POST",
      headers: {
        "X-Webhook-Admin-Secret": admin,
        ...(devOrigin ? { "X-Dev-Origin": devOrigin } : {}),
      },
      redirect: "error",
      signal: AbortSignal.timeout(35000),
    },
  );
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
