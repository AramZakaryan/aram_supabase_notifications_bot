import { setTimeout as delay } from "node:timers/promises";

const socket = "/tmp/tailscaled.sock";
const origin = "http://127.0.0.1:55321";
const bot = "/functions/v1/telegram-webhook";
const healthPath = "/functions/v1/health";

function hasSocket() {
  try {
    const file = Deno.lstatSync(socket);
    if (!file.isSocket || file.uid !== Deno.uid()) {
      throw new Error("Expected a Tailscale socket owned by this user");
    }
    return true;
  } catch (error) {
    if (error instanceof Deno.errors.NotFound) return false;
    throw error;
  }
}

function stateDirectory() {
  const home = Deno.env.get("HOME");
  if (!home) throw new Error("Missing HOME");
  return home + "/.local/share/tailscale";
}

function daemonArgs(state = stateDirectory()) {
  return [
    "--tun=userspace-networking",
    "--statedir=" + state,
    "--state=" + state + "/tailscaled.state",
    "--socket=" + socket,
  ];
}

function startDaemon() {
  if (hasSocket()) {
    throw new Error("Socket exists. Check deno task tunnel:status.");
  }
  const state = stateDirectory();
  const args = daemonArgs(state);
  Deno.mkdirSync(state, {
    recursive: true,
    mode: 0o700,
  });
  return new Deno.Command("tailscaled", { args }).spawn();
}

async function output(cmd: string, ...args: string[]) {
  const result = await new Deno.Command(cmd, { args, stderr: "inherit" })
    .output();
  if (!result.success) throw new Error(cmd + " failed");
  return new TextDecoder().decode(result.stdout).trim();
}

function ts(...args: string[]) {
  if (!hasSocket()) throw new Error("Run deno task tunnel:daemon first.");
  return output("tailscale", "--socket=" + socket, ...args);
}

type Config = {
  Web?: Record<string, { Handlers?: Record<string, { Proxy?: string }> }>;
  AllowFunnel?: Record<string, boolean>;
};

export function planRoutes(
  config: Config,
  host: string,
  action: "start" | "stop",
) {
  const key = host + ":8443";
  const handlers = config.Web?.[key]?.Handlers ?? {};
  const enabled = config.AllowFunnel?.[key] === true;
  if (action === "stop" && !enabled) return [];
  for (const [path, handler] of Object.entries(handlers)) {
    if (path === bot || path === healthPath) {
      if (handler.Proxy !== origin + path) {
        throw new Error("Conflicting route " + path);
      }
    } else if (action === "start") {
      // Enabling Funnel makes every handler on the listener public.
      throw new Error("Other HTTPS handlers found on port 8443");
    }
  }
  return action === "start"
    ? [bot, healthPath].filter((path) => !enabled || !handlers[path])
    : [healthPath, bot].filter((path) => handlers[path]);
}

async function checkLocal() {
  const get = (path: string) =>
    fetch(origin + path, {
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
  const health = await get(healthPath);
  if (!health.ok || (await health.json()).status !== "ok") {
    throw new Error("Bot is not ready");
  }
  const response = await get(bot);
  await response.body?.cancel();
  if (response.status !== 405) {
    throw new Error("Unexpected telegram-webhook response");
  }
}

export async function tunnel(action: string): Promise<void | string> {
  if (action === "start") {
    if (!hasSocket()) {
      const daemon = startDaemon();
      daemon.unref();
      for (let i = 0; i < 100 && !hasSocket(); i++) await delay(200);
    }
    await tunnel("up");
  }
  if (action === "shutdown") return shutdown();
  if (action === "daemon") {
    const status = await startDaemon().status;
    if (!status.success) throw new Error("tailscaled exited");
    return;
  }
  if (action === "status") return console.log(await ts("funnel", "status"));
  const state = JSON.parse(await ts("status", "--json"));
  if (action === "up") {
    if (state.BackendState !== "Running") {
      const child = new Deno.Command("tailscale", {
        args: ["--socket=" + socket, "up"],
      }).spawn();
      if (!(await child.status).success) {
        throw new Error("Tailscale connection failed");
      }
    }
    return;
  }
  const host = state.Self?.DNSName?.replace(/\.$/, "");
  if (state.BackendState !== "Running" || !host) {
    throw new Error("Run deno task tunnel:up first.");
  }
  if (action === "origin") return "https://" + host + ":8443";
  if (action === "health") {
    return console.log(
      await output(
        "curl",
        "-fsS",
        "--max-time",
        "10",
        "https://" + host + ":8443" + healthPath,
      ),
    );
  }
  if (action !== "start" && action !== "stop") {
    throw new Error("Unknown tunnel action");
  }
  const routes = planRoutes(
    JSON.parse(await ts("funnel", "status", "--json")) ?? {},
    host,
    action,
  );
  if (action === "start") await checkLocal();
  for (const path of routes) {
    if (action === "start") {
      console.log("Publishing https://" + host + ":8443" + path);
      await ts(
        "funnel",
        "--bg",
        "--https=8443",
        "--set-path=" + path,
        origin + path,
      );
    } else {
      await ts("funnel", "--https=8443", "--set-path=" + path, "off");
    }
  }
  console.log(await ts("funnel", "status"));
}

async function shutdown(): Promise<void> {
  if (!hasSocket()) return;
  if (JSON.parse(await ts("status", "--json")).BackendState === "Running") {
    await tunnel("stop");
  }
  const config = JSON.parse(await ts("serve", "status", "--json")) ?? {};
  if (
    Object.values(config).some((v) => v != null && JSON.stringify(v) !== "{}")
  ) {
    console.log(
      "Other Tailscale configuration remains. Leaving the daemon running.",
    );
    return;
  }
  const pid = await output(
    "lsof",
    "-nP",
    "-t",
    "-a",
    "-U",
    "-u",
    String(Deno.uid()),
    socket,
  );
  if (
    !/^\d+$/.test(pid) ||
    await output("ps", "-ww", "-p", pid, "-o", "command=") !==
      ["tailscaled", ...daemonArgs()].join(" ")
  ) {
    console.log("Leaving an independently configured daemon running.");
    return;
  }
  await ts("down");
  await output("kill", "-TERM", pid);
  for (let i = 0; i < 50; i++) {
    if (!hasSocket()) return;
    await delay(200);
  }
  throw new Error(
    "Tailscale socket still present. Check deno task tunnel:status.",
  );
}

if (import.meta.main) await tunnel(Deno.args[0]);
