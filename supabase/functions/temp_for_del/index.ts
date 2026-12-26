import { getTempValue } from "../../src/application/get-temp-value.ts";

export default {
  async fetch(request: Request) {
    const id = new URL(request.url).searchParams.get("id");
    const result = await getTempValue(id);

    switch (result.kind) {
      case "found":
        return Response.json({ value: result.value });
      case "not-found":
        return Response.json(null, { status: 404 });
      case "unavailable":
        return Response.json({ error: "Query failed" }, { status: 500 });
    }
  },
};
