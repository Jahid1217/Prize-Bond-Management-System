import { z } from "zod";
import { json, protectedRoute } from "@/lib/api";
import { splitSearchInput, type BondInput } from "@/lib/normalize";

export const POST = protectedRoute(async (request, db) => {
  const body = z.object({ input: z.string().max(5000).refine(value => value.trim().length > 0) }).safeParse(await request.json());
  if (!body.success) return json({ error: "Enter search input up to 5,000 characters." }, 400);
  const original = body.data.input;
  const { valid, invalid } = splitSearchInput(original);
  const numbers = [...new Set(valid.map(entry => entry.number))];
  if (!valid.length && !invalid.length) return json({ error: "Enter at least one number." }, 400);
  if (valid.length + invalid.length > 50) return json({ error: "Enter up to 50 search items per report." }, 400);
  let matched: BondInput[] = [];
  if (numbers.length) {
    const { data, error } = await db.rpc("search_prize_bonds", { p_numbers: numbers });
    if (error) throw error;
    matched = data ?? [];
  }
  const found = new Set(matched.map(bond => bond.number));
  return json({ original, matched, missing: valid.filter(entry => !found.has(entry.number)), invalid });
});
