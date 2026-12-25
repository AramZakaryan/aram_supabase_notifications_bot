import { setTimeout as delay } from "node:timers/promises";
import { hasSocket, shutdown, startDaemon, tunnel } from "./tunnel.ts";

async function supabase(action: string) {
  const status = await new Deno.Command("supabase", { args: [action] }).spawn()
    .status;
  if (!status.success) throw new Error("supabase " + action + " failed");
}

// The default runtime may return 200 before the CLI loads .env.local.
export async function serve() {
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
  let daemon: Deno.ChildProcess | undefined;
  function cleanup() {
    for (const process of [child, daemon]) {
      try {
        process?.kill();
      } catch (error) {
        if (!(error instanceof Deno.errors.NotFound)) throw error;
      }
    }
  }
  const signals = ["SIGINT", "SIGTERM", "SIGHUP"] as const;
  for (const signal of signals) Deno.addSignalListener(signal, cleanup);
  try {
    await ready.promise;
    clearTimeout(timeout);
    if (!hasSocket()) {
      daemon = startDaemon();
      for (let i = 0; i < 100; i++) {
        if (hasSocket()) {
          try {
            await tunnel("status");
            break;
          } catch { /* Socket is still initializing. */ }
        }
        await delay(200);
      }
    }
    await tunnel("up");
    await tunnel("start");
    console.log(
      "Use deno task stop in another terminal to shut down the local stack.",
    );
    daemon?.unref();
    daemon = undefined;
    const status = await done;
    if (!status.success) throw new Error("Functions exited");
  } catch (error) {
    cleanup();
    throw error;
  } finally {
    clearTimeout(timeout);
    for (const signal of signals) Deno.removeSignalListener(signal, cleanup);
  }
}

if (import.meta.main) {
  switch (Deno.args[0]) {
    case "start":
      if (!Deno.statSync(".env.local").size) {
        throw new Error("Expected a populated .env.local");
      }
      hasSocket();
      await supabase("start");
      await serve();
      break;
    case "stop":
      await shutdown();
      await supabase("stop");
      break;
    default:
      throw new Error("Expected start or stop");
  }
}
