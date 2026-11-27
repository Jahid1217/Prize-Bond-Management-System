import { validateBond, type BondInput } from "./normalize";

export const maxImportRows = 2000;
export const maxCellLength = 128;

export type ImportRow = { row: number; alphabet: string; number: string };
export type PreviewRow = ImportRow & { status: "Ready" | "Duplicate" | "Invalid"; reason: string };
export type ImportSummary = { inserted: number; duplicates: number; invalid: number; total: number };

export function classifyImport(rows: ImportRow[]) {
  const seen = new Set<string>();
  const candidates: (BondInput & { row_number: number })[] = [];
  const preview: PreviewRow[] = rows.map(row => {
    const { error, record } = validateBond(row.alphabet, row.number);
    if (!record) return { ...row, status: "Invalid", reason: error ?? "Invalid record." };
    const key = `${record.alphabet ?? ""}:${record.number}`;
    if (seen.has(key)) return { ...row, status: "Duplicate", reason: "Repeated in this file." };
    seen.add(key);
    candidates.push({ ...record, row_number: row.row });
    return { row: row.row, alphabet: record.alphabet ?? "", number: record.number, status: "Ready", reason: "" };
  });
  return { candidates, preview };
}
