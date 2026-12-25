import { parseEnv } from "node:util";
import { developmentToken } from "../supabase/src/config.ts";
import { tunnel } from "./tunnel.ts";
import { registerWebhook } from "./webhook.ts";

export function validateLocal(env: Record<string, string | undefined>) {
  if (env.TELEGRAM_TOKEN || env.TELEGRAM_BOT_TOKEN || env.PUBLIC_URL) {
    throw new Error(
      "Remove production credentials and PUBLIC_URL from .env.local",
    );
  }
  developmentToken(env.DEV_TELEGRAM_TOKEN ?? "", env.PRODUCTION_BOT_ID ?? "");
  if (
    !env.TELEGRAM_BOT_USERNAME || !env.WEATHER_API_KEY ||
    !env.WEBHOOK_ADMIN_SECRET ||
    !/^[A-Za-z0-9_-]{1,256}$/.test(env.WEBHOOK_SECRET ?? "") ||
    env.WEBHOOK_SECRET === env.WEBHOOK_ADMIN_SECRET
  ) {
    throw new Error(
      "Fill .env.local using .env.example and two different secrets.",
    );
  }
  return env.WEBHOOK_ADMIN_SECRET;
}

async function register(admin: string) {
  const origin = await tunnel("origin");
  if (!origin) throw new Error("Missing Funnel origin");
  console.log("Development webhook:", await registerWebhook(origin, admin));
}

// The default runtime may return 200 before the CLI loads .env.local.
export async function serve(admin?: string) {
  const child = new Deno.Command("supabase", {
    args: ["functions", "serve", "--env-file", ".env.local"],
    stdout: "piped",
    stderr: "piped",
  }).spawn();
  const ready = Promise.withResolvers<void>();
  async function forward(
    stream: ReadableStream<Uint8Array>,
    dest: typeof Deno.stdout | typeof Deno.stderr,
  ) {
    let tail = "";
    for await (const chunk of stream.pipeThrough(new TextDecoderStream())) {
      tail += chunk;
      if (tail.includes("Serving functions on")) ready.resolve();
      tail = tail.slice(-24);
      dest.writeSync(new TextEncoder().encode(chunk));
    }
  }
  const logs = Promise.all([
    forward(child.stdout, Deno.stdout),
    forward(child.stderr, Deno.stderr),
  ]);
  const timeout = setTimeout(
    () => ready.reject(new Error("Timed out waiting for functions")),
    60000,
  );
  const done = child.status.then(async (status) => {
    await logs;
    ready.reject(new Error("Functions exited before startup"));
    return status;
  });
  try {
    await ready.promise;
    clearTimeout(timeout);
    if (admin) {
      await tunnel("start");
      await register(admin);
    }
    const status = await done;
    if (!status.success) throw new Error("Function server stopped");
  } catch (error) {
    try {
      child.kill("SIGINT");
    } catch { /* Already stopped. */ }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function task(name: string) {
  const status = await new Deno.Command("deno", { args: ["task", name] })
    .spawn().status;
  if (!status.success) throw new Error(name + " failed");
}

if (import.meta.main) {
  const action = Deno.args[0];
  if (!Deno.statSync(".env.local").isFile) {
    throw new Error("Create .env.local from .env.example");
  }
  const admin = validateLocal(parseEnv(Deno.readTextFileSync(".env.local")));
  if (action === "register") await register(admin);
  else if (action === "serve") await serve();
  else if (["start", "restart", "dev"].includes(action)) {
    if (action === "restart") await task("supabase:stop");
    await task("supabase:start");
    await serve(action === "dev" ? admin : undefined);
  } else throw new Error("Unknown action");
}
