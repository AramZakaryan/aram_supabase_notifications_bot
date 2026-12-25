import { Buffer } from "node:buffer";

const project = "raloebdeejwrxijipnij";
const local = Deno.args.includes("--local");
const localOrigin = "http://127.0.0.1:55321";
const storage = (local ? localOrigin : `https://${project}.supabase.co`) +
  "/storage/v1";
const bucket = "project-docs";

async function output(command: string, args: string[]) {
  const result = await new Deno.Command(command, { args, stdout: "piped" })
    .output();
  if (!result.success) throw new Error(`${command} failed`);
  return new TextDecoder().decode(result.stdout);
}

async function files() {
  let list = await output("git", [
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
    "--",
    ":(icase)*.md",
    "docs/",
    ".agents/",
    "scripts/",
    "deno.json",
  ]);
  if (local) {
    // Add tracked project files only. Do not pick up arbitrary local files.
    list += await output("git", [
      "ls-files",
      "-z",
      "--cached",
      "--",
      ".",
      ":(exclude,glob)**/.env",
      ":(exclude,glob)**/.env.*",
    ]);
  }
  const paths: string[] = [];
  for (const path of new Set(list.split("\0").filter(Boolean))) {
    // Never follow symlinks, including directories replacing tracked folders.
    let current = "";
    try {
      for (const part of path.split("/")) {
        current = current ? current + "/" + part : part;
        const info = await Deno.lstat(current);
        if (info.isSymlink || /^\.env($|\.)/.test(part)) {
          throw new Error(`Unsafe documentation path: ${path}`);
        }
        if (current === path && info.isFile) paths.push(path);
      }
    } catch (error) {
      if (!(error instanceof Deno.errors.NotFound)) throw error;
    }
  }
  return paths.sort();
}

async function localHeaders(): Promise<Record<string, string>> {
  const status = JSON.parse(await output("supabase", ["status", "-o", "json"]));
  if (status.API_URL !== localOrigin) {
    throw new Error("Unexpected local Supabase URL");
  }
  // With Auth disabled, CLI status omits the local service role key.
  const key = status.SERVICE_ROLE_KEY || (await output("docker", [
    "exec",
    "supabase_studio_aram_supabase_notifications_bot_week3",
    "printenv",
    "SUPABASE_SERVICE_KEY",
  ])).trim();
  if (!key) throw new Error("Missing local service role key");
  return { Connection: "close", apikey: key, Authorization: "Bearer " + key };
}

async function hostedHeaders() {
  const keys: { type: string; name: string; api_key: string }[] = JSON.parse(
    await output("supabase", [
      "projects",
      "api-keys",
      "--remote=" + project,
      "--reveal",
      "-o",
      "json",
    ]),
  );
  const key = keys.find((k) => k.type === "secret" && k.name === "default")
    ?.api_key;
  if (!key?.startsWith("sb_secret_")) {
    throw new Error("Missing Supabase secret key");
  }

  return { apikey: key };
}

async function deploy(paths: string[]) {
  const headers = local ? await localHeaders() : await hostedHeaders();
  async function request(path: string, init: RequestInit = {}) {
    const response = await fetch(storage + path, {
      ...init,
      headers: { ...init.headers, ...headers },
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`${path}: HTTP ${response.status}`);
    }
    return response;
  }

  if (local) {
    const buckets = await (await request("/bucket")).json();
    if (!buckets.some((entry: { id: string }) => entry.id === bucket)) {
      const created = await request("/bucket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: bucket, name: bucket, public: false }),
      });
      await created.arrayBuffer();
    }
  }
  const info = await (await request("/bucket/" + bucket)).json();
  if (info.public !== false) {
    throw new Error("Expected a private project-docs bucket");
  }

  let uploaded = 0;
  const queue = paths.values();
  async function worker() {
    for (const path of queue) {
      const name = bucket + "/" +
        path.split("/").map(encodeURIComponent).join("/");
      const data = await Deno.readFile(path);
      const type = path.endsWith(".png")
        ? "image/png"
        : /\.md$/i.test(path)
        ? "text/markdown"
        : path === "deno.json"
        ? "application/json"
        : /\.(mmd|puml|toml|ts)$/i.test(path)
        ? "text/plain"
        : "application/octet-stream";
      const result = await request("/object/" + name, {
        method: "POST",
        body: data,
        headers: {
          "Content-Type": type,
          "x-upsert": "true",
          "Cache-Control": "no-cache",
        },
      });
      await result.arrayBuffer();
      const copy = await request(
        "/object/authenticated/" + name + "?v=" + crypto.randomUUID(),
      );
      if (!Buffer.from(await copy.arrayBuffer()).equals(data)) {
        throw new Error(`Verification failed: ${path}`);
      }
      uploaded++;
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  console.log(
    `Uploaded and verified ${uploaded} files in private bucket ${bucket} (${
      local ? "local" : "hosted"
    }).`,
  );
}

const paths = await files();
if (Deno.args.includes("--dry-run")) console.log(paths.join("\n"));
else await deploy(paths);
