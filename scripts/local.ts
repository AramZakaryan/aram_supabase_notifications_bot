async function supabase(...args: string[]) {
  const child = new Deno.Command("supabase", { args }).spawn();
  const status = await child.status;
  if (!status.success) Deno.exit(status.code);
}

const project = "aram_supabase_notifications_bot";
const network = "supabase_network_" + project;
const binding = "com.docker.network.bridge.host_binding_ipv4";

async function ensureLocalNetwork() {
  const inspect = () =>
    new Deno.Command("docker", {
      args: [
        "network",
        "inspect",
        network,
        "--format",
        `{{index .Options "${binding}"}}`,
      ],
    }).output();
  let result = await inspect();
  if (!result.success) {
    const created = await new Deno.Command("docker", {
      args: [
        "network",
        "create",
        "--driver",
        "bridge",
        "--opt",
        `${binding}=127.0.0.1`,
        "--label",
        `com.supabase.cli.project=${project}`,
        network,
      ],
    }).output();
    if (!created.success) {
      throw new Error(new TextDecoder().decode(created.stderr));
    }
    result = await inspect();
  }
  if (
    !result.success ||
    new TextDecoder().decode(result.stdout).trim() !== "127.0.0.1"
  ) {
    throw new Error(
      "Expected a loopback-only Docker network. Run deno task restart to recreate it.",
    );
  }
}

async function seedLocalDatabase() {
  const files = [];
  for await (const entry of Deno.readDir("supabase/seeds")) {
    if (entry.isFile && entry.name.endsWith(".sql")) files.push(entry.name);
  }
  if (!files.length) throw new Error("No SQL files in supabase/seeds");
  const status = await new Deno.Command("psql", {
    args: [
      "-Xw",
      "--single-transaction",
      "-v",
      "ON_ERROR_STOP=1",
      "-h",
      "127.0.0.1",
      "-p",
      "54322",
      "-U",
      "postgres",
      "-d",
      "postgres",
      ...files.sort().flatMap((name) => ["-f", "supabase/seeds/" + name]),
    ],
    env: { PGPASSWORD: "postgres" },
  }).spawn().status;
  if (!status.success) Deno.exit(status.code);
}

const action = Deno.args[0];
if (action === "seed") {
  await seedLocalDatabase();
} else if (action === "stop") {
  await supabase("stop");
} else if (action === "supabase:start") {
  await ensureLocalNetwork();
  await supabase("start", "--network-id", network);
} else if (action === "start" || action === "restart") {
  // Validate before stopping a working stack.
  const env = Deno.statSync(".env.local");
  if (!env.isFile || !env.size) {
    throw new Error("Expected a populated .env.local");
  }
  if (action === "restart") await supabase("stop");
  await ensureLocalNetwork();
  await supabase("start", "--network-id", network);
  if (action === "restart") await seedLocalDatabase();
  await supabase("functions", "serve", "--env-file", ".env.local");
} else {
  throw new Error("Expected start, supabase:start, stop, seed or restart");
}
