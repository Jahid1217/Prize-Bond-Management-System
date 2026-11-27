import { randomUUID } from "node:crypto";
import { z } from "zod";
import { json, protectedRoute } from "@/lib/api";
import { classifyImport, maxCellLength, maxImportRows } from "@/lib/import-rows";

const spreadsheet = z.object({
  file: z.string().min(1).max(255),
  rows: z.array(z.object({
    row: z.number().int().min(2).max(maxImportRows + 1),
    alphabet: z.string().max(maxCellLength),
    number: z.string().max(maxCellLength),
  })).min(1).max(maxImportRows),
});
const payload = z.discriminatedUnion("mode", [
  spreadsheet.extend({ mode: z.literal("preview") }),
  spreadsheet.extend({ mode: z.literal("confirm"), id: z.uuid() }),
]);

export const POST = protectedRoute(async (request, db, userId) => {
  const body = payload.safeParse(await request.json());
  if (!body.success) return json({ error: "Upload a spreadsheet with 1–2,000 data rows." }, 400);
  const { mode, file, rows } = body.data;
  if (!rows.every((row, index) => row.row === index + 2)) return json({ error: "Invalid spreadsheet row order." }, 400);
  const { candidates, preview } = classifyImport(rows);
  if (mode === "preview") {
    const existing = new Set<number>();
    if (candidates.length) {
      const { data, error } = await db.rpc("existing_prize_bond_rows", { p_rows: candidates });
      if (error) throw error;
      for (const row of data ?? []) existing.add(row);
    }
    return json({ id: randomUUID(), rows: preview.map(row => existing.has(row.row)
      ? { ...row, status: "Duplicate", reason: "Already in the database." } : row) });
  }

  if (!candidates.length) return json({ error: "Correct at least one invalid row before importing." }, 422);
  const { data, error } = await db.rpc("confirm_prize_bond_import", {
    p_id: body.data.id, p_user: userId, p_file: file, p_total: rows.length,
    p_invalid: preview.filter(row => row.status === "Invalid").length,
    p_rows: candidates,
  });
  if (error) throw error;
  return json(data);
});
