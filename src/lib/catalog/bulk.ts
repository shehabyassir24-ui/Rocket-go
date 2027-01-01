import { z } from "zod";
import { normalizeBarcode, validateProductInput } from "./product-input";

export const MAX_BULK_ROWS = 1000;
export const MAX_CATALOG_FILE = 3 * 1024 * 1024;
export const rowSchema = z.object({
  id: z.string().max(64).optional(),
  version: z.string().max(40).optional(),
  name: z.string().max(120),
  description: z.string().max(1000),
  price: z.string().max(24),
  categoryId: z.string().max(64),
  barcode: z.string().max(64),
  stock: z.string().max(16),
  isAvailable: z.boolean(),
}).strict();
export type CatalogRow = z.infer<typeof rowSchema>;
export const bulkSchema = z.object({ rows: z.array(rowSchema).min(1).max(MAX_BULK_ROWS) }).strict();
export type RowProblem = { row: number; message: string };
export const blankRow = (): CatalogRow => ({ name: "", description: "", price: "", categoryId: "", barcode: "", stock: "", isAvailable: true });

export function validateRows(rows: CatalogRow[]): RowProblem[] {
  const errors: RowProblem[] = [];
  const ids = new Set<string>(), codes = new Set<string>();
  rows.forEach((row, i) => {
    const add = (message: string) => errors.push({ row: i + 1, message });
    const parsed = validateProductInput(row);
    if (!parsed.ok) add(Object.values(parsed.errors).join(" "));
    if (row.id) {
      if (!row.version || !Number.isFinite(Date.parse(row.version))) add("نسخة المنتج غير صالحة؛ حدّث القائمة.");
      if (ids.has(row.id)) add("المنتج مكرر في القائمة.");
      ids.add(row.id);
    }
    const code = normalizeBarcode(row.barcode);
    if (code) {
      if (codes.has(code)) add("الباركود مكرر في القائمة.");
      codes.add(code);
    }
  });
  return errors;
}

type Column = keyof CatalogRow | "category";
const aliases: Record<Column, string[]> = {
  id: ["id", "productid", "معرفالمنتج"], version: ["version", "updatedat", "نسخة"],
  name: ["name", "namear", "product", "productname", "المنتج", "اسمالمنتج", "الاسم", "اسم", "الصنف", "اسمالصنف"],
  description: ["description", "desc", "الوصف", "وصف"],
  price: ["price", "priceegp", "sellingprice", "السعر", "سعر", "السعرجنيه", "سعرالبيع"],
  category: ["category", "categoryname", "التصنيف", "تصنيف", "القسم"],
  categoryId: ["categoryid"], barcode: ["barcode", "sku", "ean", "upc", "الباركود", "باركود", "كودالصنف", "كود"],
  stock: ["stock", "quantity", "qty", "stockquantity", "الكمية", "كمية", "المخزون", "الرصيد"],
  isAvailable: ["available", "isavailable", "متاح", "التوفر"],
};
const key = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[\s_()\-]/g, "");
const cell = (v: unknown): string => v === null || v === undefined ? "" : typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? String(v).trim() : "";
const unavailable = new Set(["false","0","no","غير متاح","لا"]);

/** CSV with quoted commas, escaped quotes, multiline cells, BOM, comma/semicolon/tab. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const header = text.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = [",", ";", "\t"].sort((a,b) => header.split(b).length - header.split(a).length)[0]!;
  const rows: string[][] = [];
  let row: string[] = [], value = "", quoted = false, closed = false;
  const push = () => { row.push(value); value = ""; closed = false; if (row.length > 50) throw new Error("الملف يحتوي أعمدة كثيرة."); };
  const end = () => { push(); if (row.some(v => v.trim())) rows.push(row); row = []; if (rows.length > MAX_BULK_ROWS + 1) throw new Error("حد الاستيراد 1000 منتج في المرة."); };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i+1] === '"') { value += '"'; i++; }
      else if (c === '"') { quoted = false; closed = true; }
      else value += c;
    } else if (c === delimiter) push();
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i+1] === "\n") i++; end(); }
    else if (c === '"' && !value && !closed) quoted = true;
    else if (closed || c === '"') throw new Error("تنسيق CSV غير صحيح.");
    else value += c;
  }
  if (quoted) throw new Error("علامات اقتباس غير مكتملة.");
  if (value || row.length || closed) end();
  return rows;
}

export function rowsFromTable(table: unknown[][], categories: {id: string; label: string}[]): CatalogRow[] {
  const nonempty = table.filter(r => r.some(v => cell(v)));
  if (nonempty.length < 2) throw new Error("الملف فارغ أو لا يحتوي منتجات.");
  if (nonempty.length > MAX_BULK_ROWS + 1) throw new Error("حد الاستيراد 1000 منتج في المرة.");
  const headers = nonempty[0]!.map(v => key(cell(v)));
  const map = new Map<Column, number>();
  for (const [column, names] of Object.entries(aliases)) {
    const idx = headers.findIndex(h => names.includes(h));
    if (idx >= 0) map.set(column as Column, idx);
  }
  if (!map.has("name") || !map.has("price")) throw new Error("لازم الملف يحتوي عمود اسم المنتج والسعر. حمّل النموذج.");
  return nonempty.slice(1).map(r => {
    const get = (c: Column) => cell(r[map.get(c) ?? -1]);
    const category = get("category");
    const available = get("isAvailable").toLowerCase();
    if (available && !unavailable.has(available) && !["true","1","yes","متاح","نعم"].includes(available)) throw new Error("الإتاحة غير صالحة. استخدم نعم أو لا.");
    const matches = categories.filter(c => c.id === category || key(c.label) === key(category) || key(c.label.split("›").at(-1) ?? "") === key(category));
    return { ...blankRow(), ...(get("id") ? { id: get("id"), version: get("version") } : {}),
      name: get("name"), description: get("description"), price: get("price"),
      categoryId: get("categoryId") || (matches.length === 1 ? matches[0]!.id : ""),
      barcode: get("barcode"), stock: get("stock"), isAvailable: !unavailable.has(available) };
  });
}

const columns = ["id", "version", "name", "description", "price", "categoryId", "barcode", "stock", "isAvailable"] as const;
/** Formula injection defence for exported CSV, including leading whitespace. */
function csvCell(v: unknown): string {
  let s = String(v ?? "");
  if (/^[\s]*[=+\-@]|^[\t\r\n]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
export function catalogCsv(rows: CatalogRow[]) {
  return "\uFEFF" + [columns.join(","), ...rows.map(row => columns.map(c => csvCell(row[c])).join(","))].join("\r\n");
}
