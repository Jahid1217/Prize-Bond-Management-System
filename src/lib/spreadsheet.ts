import { maxCellLength, maxImportRows, type ImportRow } from "./import-rows";
import type { SearchResult } from "./normalize";

const numberHeaders = new Set(["number", "bond number", "prize bond number", "নম্বর", "প্রাইজ বন্ড নম্বর"]);
const alphabetHeaders = new Set(["alphabet", "prefix", "series", "অক্ষর", "সিরিজ"]);

export async function readImport(file: File): Promise<ImportRow[]> {
  if (!/\.(xlsx|xls|csv)$/i.test(file.name)) throw new Error("Choose an .xlsx, .xls, or .csv file.");
  if (file.size > 4 * 1024 * 1024) throw new Error("Choose a file up to 4 MiB.");
  const xlsx = await import("xlsx");
  const workbook = /\.csv$/i.test(file.name)
    ? xlsx.read(await file.text(), { type: "string", raw: true, FS: "," })
    : xlsx.read(await file.arrayBuffer(), { type: "array", sheets: 0 });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet?.["!ref"]) throw new Error("The first worksheet is empty.");
  const range = xlsx.utils.decode_range(sheet["!ref"]);
  if (range.e.r > maxImportRows) throw new Error("The worksheet exceeds 2,000 data rows.");
  if (range.e.c >= 100) throw new Error("Use a worksheet with at most 100 columns.");
  const cell = (row: number, column: number, preserveNumber: boolean) => {
    if (column < 0) return "";
    const value = sheet[xlsx.utils.encode_cell({ r: row, c: column })] as import("xlsx").CellObject | undefined;
    if (!value) return "";
    if (value.t === "n" && preserveNumber) {
      const formatted = value.w ?? "";
      return /^0[0-9]{6}$/.test(formatted) && typeof value.v === "number" && Number(formatted) === value.v
        ? formatted : String(value.v);
    }
    return String(value.v ?? "");
  };
  const headers = Array.from({ length: range.e.c + 1 }, (_, index) =>
    cell(0, index, false).replace(/^\uFEFF/, "").trim().toLowerCase().replace(/[\s_-]+/g, " "));
  const number = headers.findIndex(header => numberHeaders.has(header));
  const alphabet = headers.findIndex(header => alphabetHeaders.has(header));
  if (number < 0) throw new Error("Row 1 must contain a Number header.");
  if (range.e.r < 1) throw new Error("The spreadsheet contains headers only.");
  const limitCell = (value: string) => {
    const trimmed = value.trim();
    return trimmed.length > maxCellLength ? `${trimmed.slice(0, maxCellLength - 1)}…` : trimmed;
  };
  return Array.from({ length: range.e.r }, (_, index) => ({
    row: index + 2,
    number: limitCell(cell(index + 1, number, true)),
    alphabet: limitCell(cell(index + 1, alphabet, false)),
  }));
}

export type ExportKind = "matched" | "missing" | "invalid" | "complete";

export async function exportSearch(report: SearchResult, kind: ExportKind) {
  const xlsx = await import("xlsx");
  const book = xlsx.utils.book_new();
  const append = (name: string, rows: string[][]) => xlsx.utils.book_append_sheet(book, xlsx.utils.aoa_to_sheet(rows), name);
  if (kind === "complete") append("Summary", [["Original Search Input"], [report.original]]);
  if (kind === "complete" || kind === "matched") append("Matched", [
    ["Alphabet", "Prize Bond Number", "Match Status"],
    ...report.matched.map(row => [row.alphabet ?? "", row.number, "Matched"]),
  ]);
  if (kind === "complete" || kind === "missing") append("Not Found", [
    ["Original Input", "Prize Bond Number", "Match Status"],
    ...report.missing.map(row => [row.input, row.number, "Not Found"]),
  ]);
  if (kind === "complete" || kind === "invalid") append("Invalid", [
    ["Original Input", "Reason"],
    ...report.invalid.map(row => [row.input, row.reason]),
  ]);
  xlsx.writeFile(book, `prize-bonds-${kind === "missing" ? "not-found" : kind}.xlsx`);
}
