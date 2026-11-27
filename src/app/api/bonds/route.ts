import { z } from "zod";
import { json, protectedRoute } from "@/lib/api";
import { validateBond } from "@/lib/normalize";

const input = z.object({ alphabet: z.string().max(32).nullish(), number: z.string().max(64) });
const cursorSchema = z.object({ date: z.iso.datetime({ offset: true }), id: z.uuid() });
const pageSize = 25;

export const POST = protectedRoute(async (request, db, userId) => {
  const parsed = input.safeParse(await request.json());
  if (!parsed.success) return json({ error: "Supply a prize bond number and optional alphabet." }, 400);
  const { record, error: validation } = validateBond(parsed.data.alphabet ?? "", parsed.data.number);
  if (!record) return json({ error: validation }, 400);
  const { data, error } = await db.from("prize_bonds").insert({ ...record, app_created_by: userId }).select("id,alphabet,number,created_at").single();
  if (error?.code === "23505") return json({ error: "This alphabet and number combination already exists." }, 409);
  if (error) throw error;
  return json({ record: data }, 201);
});

export const GET = protectedRoute(async (request, db) => {
  const params = new URL(request.url).searchParams;
  let query = db.from("prize_bonds").select("id,alphabet,number,created_at");
  if (params.has("date") || params.has("id")) {
    const cursor = cursorSchema.safeParse({ date: params.get("date"), id: params.get("id") });
    if (!cursor.success) return json({ error: "Invalid record page cursor." }, 400);
    const { date, id } = cursor.data;
    query = query.or(`created_at.lt.${date},and(created_at.eq.${date},id.lt.${id})`);
  }
  const { data, error } = await query.order("created_at", { ascending: false }).order("id", { ascending: false }).limit(pageSize + 1);
  if (error) throw error;
  const records = data.slice(0, pageSize);
  const last = records.at(-1);
  return json({ records, next: data.length > pageSize && last ? { date: last.created_at, id: last.id } : null });
});
