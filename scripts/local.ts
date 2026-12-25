async function supabase(...args: string[]) {
  const child = new Deno.Command("supabase", { args }).spawn();
  const status = await child.status;
  if (!status.success) Deno.exit(status.code);
}

const action = Deno.args[0];
if (action === "stop") {
  await supabase("stop");
} else if (action === "start" || action === "restart") {
  // Validate before stopping a working stack.
  const env = Deno.statSync(".env.local");
  if (!env.isFile || !env.size) {
    throw new Error("Expected a populated .env.local");
  }
  if (action === "restart") await supabase("stop");
  await supabase("start");
  await supabase("functions", "serve", "--env-file", ".env.local");
} else {
  throw new Error("Expected start, stop or restart");
}
