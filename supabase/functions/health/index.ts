export default {
  fetch(req: Request): Response {
    return req.method === "GET"
      ? Response.json({ status: "ok" })
      : new Response(null, { status: 405, headers: { Allow: "GET" } });
  },
};
