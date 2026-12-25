import { handleTelegram } from "../../src/presentation/telegram.ts";

export default {
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname.replace(
      /^\/(?:functions\/v1\/)?notifications-bot(?=\/|$)/,
      "",
    ) || "/";
    if (path === "/health" && req.method === "GET") {
      return Response.json({ status: "ok" });
    }
    if (path === "/echo" && req.method === "GET") {
      const text = url.searchParams.get("text");
      return text === null
        ? Response.json({ error: "Missing query parameter: text" }, {
          status: 400,
        })
        : Response.json({ text });
    }
    if (path !== "/" && path !== "/telegram/webhook") {
      return new Response(null, { status: 404 });
    }
    if (req.method !== "POST") {
      return new Response(null, { status: 405, headers: { Allow: "POST" } });
    }
    return await handleTelegram(req);
  },
};
