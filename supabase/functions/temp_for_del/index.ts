import postgres from "postgres";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 1 });

Deno.serve(async (request) => {
  const id = new URL(request.url).searchParams.get("id");

  const [row] = await sql`
    SELECT value FROM public.temp_for_del WHERE id = ${id}
  `;

  if (!row) return Response.json(null, { status: 404 });
  return Response.json(row);
});
