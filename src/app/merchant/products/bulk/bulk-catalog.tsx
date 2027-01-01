"use client";

import { preparePhoto } from "@/lib/uploads/prepare-photo";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/states";
import { blankRow, catalogCsv, MAX_BULK_ROWS, MAX_CATALOG_FILE, parseCsv, rowsFromTable, validateRows, type CatalogRow, type RowProblem } from "@/lib/catalog/bulk";
import { normalizeBarcode, BARCODE_PATTERN, validateProductInput } from "@/lib/catalog/product-input";
import { BarcodeCamera } from "./barcode-camera";

const input = "min-w-0 w-full rounded-control border border-line bg-canvas px-2 py-2 text-sm";
const PAGE = 30;
type Tab = "catalog" | "import";
type Category = { id: string; label: string };
function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function readResponse(response: Response) {
  const data = await response.json();
  if (data.error) throw new Error(data.error.message || (response.status === 429 ? "تم الوصول للحد المسموح. حاول لاحقًا." : "تعذّر تنفيذ العملية. حاول مرة أخرى."));
  return data;
}

export function BulkCatalog({ initial, categories, aiEnabled }: { initial: CatalogRow[]; categories: Category[]; aiEnabled: boolean }) {
  const [catalog, setCatalog] = useState(initial);
  const [baseline, setBaseline] = useState(initial);
  const [draft, setDraft] = useState<CatalogRow[]>([]);
  const [tab, setTab] = useState<Tab>("catalog");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulkType, setBulkType] = useState("percent");
  const [bulkValue, setBulkValue] = useState("");
  const [barcode, setBarcode] = useState("");
  const [consent, setConsent] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [problems, setProblems] = useState<RowProblem[]>([]);
  const rows = tab === "catalog" ? catalog : draft;
  const dirty = useMemo(() => catalog.filter((r,i) => JSON.stringify(r) !== JSON.stringify(baseline[i])), [catalog, baseline]);
  const filtered = useMemo(() => rows.map((r,i) => ({ r, i })).filter(({r}) => (!categoryFilter || r.categoryId === categoryFilter) && (!search.trim() || (r.name + " " + r.barcode).toLowerCase().includes(search.trim().toLowerCase()))), [rows, search, categoryFilter]);
  const lastPage = Math.max(0, Math.ceil(filtered.length / PAGE) - 1);
  const currentPage = Math.min(page, lastPage);
  const visible = filtered.slice(currentPage * PAGE, (currentPage + 1) * PAGE);
  const setRows = tab === "catalog" ? setCatalog : setDraft;
  const switchTab = (next: Tab) => { setTab(next); setPage(0); setSearch(""); setCategoryFilter(""); setSelected(new Set()); setProblems([]); };
  const clear = () => { setMessage(""); setError(""); setProblems([]); };
  const edit = (i: number, patch: Partial<CatalogRow>) => { setRows(old => old.map((r,j) => i === j ? { ...r, ...patch } : r)); setProblems([]); };
  const append = (newRows: CatalogRow[]) => {
    if (!newRows.length) throw new Error("لم يتم العثور على منتجات.");
    if (draft.length + newRows.length > MAX_BULK_ROWS) throw new Error("الحد 1000 صف في كل دفعة. احفظ القائمة الحالية أولًا.");
    setDraft(old => [...old, ...newRows]); switchTab("import");
    setMessage("تم تجهيز " + newRows.length + " منتج للمراجعة. لم يُحفظ أي منتج بعد.");
  };
  async function loadSpreadsheet(file: File) {
    clear(); setBusy(true);
    try {
      if (file.size > MAX_CATALOG_FILE) throw new Error("حجم الملف الأقصى 3 ميجابايت.");
      let table: unknown[][];
      if (/\.csv$/i.test(file.name) || /\.tsv$/i.test(file.name)) table = parseCsv(await file.text());
      else if (/\.xlsx$/i.test(file.name)) {
        const { readSheet } = await import("read-excel-file/universal-single-thread");
        table = await readSheet(await file.arrayBuffer(), 1);
      } else throw new Error("اختر ملف XLSX أو CSV. ملفات XLS القديمة: احفظها أولًا بصيغة XLSX.");
      append(rowsFromTable(table, categories));
    } catch (e) { setError(e instanceof Error ? e.message : "تعذرت قراءة الملف."); }
    finally { setBusy(false); }
  }
  async function lookup(raw: string) {
    clear(); const code = normalizeBarcode(raw);
    if (!BARCODE_PATTERN.test(code)) { setError("اكتب باركود صحيح."); return; }
    setBarcode(code); setBusy(true);
    try {
      const draftMatch = draft.find(r => normalizeBarcode(r.barcode) === code);
      if (draftMatch) { switchTab("import"); setSearch(code); setMessage("الباركود موجود في قائمة المراجعة."); return; }
      const result = await readResponse(await fetch("/api/v1/merchant/catalog/barcode", { method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({barcode: code}) }));
      if (result.archived) throw new Error("الباركود مرتبط بمنتج مؤرشف. تواصل مع الإدارة لإعادته.");
      if (result.ownId) { switchTab("catalog"); setSearch(code); setMessage("المنتج موجود بالفعل؛ عدّل بياناته بدل تكراره."); }
      else {
        append([{ ...blankRow(), barcode: code, name: result.name ?? "" }]);
        setMessage(result.name ? "تم العثور على اسم المنتج في كتالوج روكيت. أكمل السعر والكمية والتصنيف." : "الباركود غير مسجل في روكيت. أضف الاسم والسعر والتصنيف لأول مرة.");
      }
      setBarcode("");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر البحث."); }
    finally { setBusy(false); }
  }
  async function extract() {
    clear(); if (!file || !consent) return;
    setBusy(true);
    try {
      const prepared = file.type.startsWith("image/") ? await preparePhoto(file, "scan") : file;
      if (prepared.size > MAX_CATALOG_FILE) throw new Error("ملف PDF أكبر من 3 ميجابايت. قسّمه إلى صفحات أصغر.");
      const body = new FormData(); body.append("file", prepared); body.append("consent", "yes");
      const result = await readResponse(await fetch("/api/v1/merchant/catalog/extract", { method: "POST", body }));
      append(result.rows); setFile(null);
      setMessage("تم استخراج " + result.rows.length + " صف. راجع الاسم والسعر والكمية والتصنيف مع الملف الأصلي قبل الحفظ.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر استخراج البيانات."); }
    finally { setBusy(false); }
  }
  function applyBulk() {
    clear();
    if (!selected.size) return;
    let patch: Partial<CatalogRow> = {};
    if (bulkType === "price") patch = { price: bulkValue };
    else if (bulkType === "stock") patch = { stock: bulkValue };
    else if (bulkType === "category") patch = { categoryId: bulkValue };
    else if (bulkType === "available") patch = { isAvailable: bulkValue === "yes" };
    else {
      const percent = Number(bulkValue);
      if (!bulkValue.trim() || !Number.isFinite(percent) || percent <= -100 || percent > 1000) { setError("اكتب نسبة من أكبر من -100 إلى 1000."); return; }
      const changed = rows.map((r,i) => {
        if (!selected.has(i)) return r;
        const parsed = validateProductInput(r);
        const price = parsed.ok ? (Math.round(parsed.value.priceCents * (1 + percent / 100)) / 100).toFixed(2) : "";
        return { ...r, price };
      });
      if (changed.some((r,i) => selected.has(i) && !validateProductInput(r).ok)) { setError("راجع بيانات المنتجات المختارة والأسعار الناتجة أولًا."); return; }
      setRows(changed); setMessage("تم تعديل الأسعار في المراجعة فقط."); return;
    }
    setRows(old => old.map((r,i) => selected.has(i) ? {...r, ...patch} : r));
    setMessage("تم تطبيق التعديل على " + selected.size + " منتج في المراجعة فقط.");
  }
  async function save() {
    clear();
    const changed = tab === "catalog" ? dirty : draft;
    if (!changed.length || (tab === "catalog" ? draft.length > 0 : dirty.length > 0)) return;
    if (changed.length > MAX_BULK_ROWS) { setError("احفظ حتى 1000 تعديل في المرة الواحدة."); return; }
    const issues = validateRows(changed);
    if (issues.length) { setProblems(issues); setError("راجع الصفوف قبل الحفظ. لم يتم تغيير أي منتج."); return; }
    if (!window.confirm("تأكيد حفظ " + changed.length + " منتج؟ للمنتجات الموجودة ستُستبدل البيانات والكميات بالقيم المعروضة.")) return;
    setBusy(true);
    try {
      const result = await readResponse(await fetch("/api/v1/merchant/catalog", { method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({ rows: changed }) }));
      if (!result.ok) { setProblems(result.problems); setError("لم يتم الحفظ. راجع الأخطاء."); return; }
      const success = "تم إضافة " + result.created + " وتعديل " + result.updated + " منتج بنجاح.";
      if (!Array.isArray(result.catalog)) {
        window.alert(success + " حدّث الصفحة لعرض البيانات الجديدة.");
        window.location.reload();
        return;
      }
      setCatalog(result.catalog); setBaseline(result.catalog); setDraft([]);
      switchTab("catalog"); setMessage(success);
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر الحفظ."); }
    finally { setBusy(false); }
  }

  return <div className="flex flex-col gap-4">
    <div className="grid gap-3 lg:grid-cols-3">
      <Card className="flex flex-col gap-3">
        <h2 className="font-bold">Excel / CSV</h2>
        <p className="text-sm text-ink-muted">حتى 1000 منتج في الدفعة، أول ورقة من Excel. العناوين بالعربي أو الإنجليزي. اجعل عمود الباركود نصًا لحفظ الأصفار.</p>
        <Button variant="outline" type="button" onClick={() => download("rocket-catalog-template.csv", catalogCsv([{...blankRow(), name:"مثال: شاحن", price:"100", stock:"10"}]))}>تحميل نموذج CSV</Button>
        <label className="text-sm font-semibold">اختر ملف منتجات
          <input className={input} type="file" accept=".xlsx,.csv,.tsv" disabled={busy} onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void loadSpreadsheet(f); }} />
        </label>
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="font-bold">الباركود</h2>
        <p className="text-sm text-ink-muted">امسح بالكاميرا أو استخدم قارئ الباركود. البحث في كتالوج روكيت، والأسعار والمخزون يحددهم التاجر.</p>
        <div className="flex gap-2"><input aria-label="الباركود" className={input} dir="ltr" value={barcode} onChange={e => setBarcode(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !busy) void lookup(barcode); }} maxLength={64} /><Button type="button" disabled={busy || !barcode.trim()} onClick={() => void lookup(barcode)}>بحث</Button></div>
        {!busy && <BarcodeCamera onCode={code => void lookup(code)} />}
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="font-bold">استخراج من صورة أو PDF</h2>
        <p className="text-sm text-ink-muted">ضغط تلقائي للصور؛ PDF حتى 3 ميجابايت و200 صف في الملف. قسّم القوائم الكبيرة؛ راجع نتائج القراءة قبل الحفظ.</p>
        {!aiEnabled ? <Notice tone="warning">الخدمة تحتاج تفعيل مزود الذكاء الاصطناعي من الإدارة.</Notice> : <>
          <input aria-label="صورة أو PDF" className={input} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy} onChange={e => setFile(e.target.files?.[0] ?? null)} />
          <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /> أوافق على إرسال قائمة المنتجات لمزود الذكاء الاصطناعي للتحليل. لا ترفع بيانات شخصية أو سرية.</label>
          <Button type="button" disabled={busy || !file || !consent} loading={busy} onClick={() => void extract()}>استخراج ومراجعة</Button>
        </>}
      </Card>
    </div>
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" disabled={busy} variant={tab === "catalog" ? "primary" : "outline"} onClick={() => switchTab("catalog")}>الكتالوج ({catalog.length})</Button>
        <Button type="button" disabled={busy} variant={tab === "import" ? "primary" : "outline"} onClick={() => switchTab("import")}>مراجعة الاستيراد ({draft.length})</Button>
        <Button type="button" variant="ghost" onClick={() => download(tab === "catalog" ? "rocket-catalog.csv" : "rocket-draft.csv", catalogCsv(rows))}>تنزيل CSV</Button>
        {tab === "import" && <Button type="button" variant="outline" disabled={busy || draft.length >= MAX_BULK_ROWS} onClick={() => setDraft(old => [...old, blankRow()])}>صف جديد</Button>}
      </div>
      <p className="text-sm text-ink-muted">الكمية الفارغة تعني مخزون غير متتبع، وصفر يعني نفاد المنتج. ملف التحديث المُصدّر يحفظ معرف المنتج ونسخته لتجنب الكتابة فوق تغييرات جديدة.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <input aria-label="بحث بالاسم أو الباركود" value={search} className={input} placeholder="بحث بالاسم أو الباركود" onChange={e => { setSearch(e.target.value); setPage(0); }} />
        <select aria-label="تصفية التصنيف" className={input} value={categoryFilter} onChange={e => { setCategoryFilter(e.target.value); setPage(0); }}><option value="">كل التصنيفات</option>{categories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-y border-line py-3">
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setSelected(new Set(filtered.map(x => x.i)))}>تحديد كل النتائج ({filtered.length})</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setSelected(new Set())}>إلغاء التحديد</Button>
        <span className="text-sm font-semibold">{selected.size} محدد</span>
        <select aria-label="نوع التعديل الجماعي" className={input + " sm:w-48"} value={bulkType} onChange={e => {setBulkType(e.target.value); setBulkValue("");}}>
          <option value="percent">تغيير السعر بنسبة %</option><option value="price">تعيين سعر ثابت (جنيه)</option><option value="stock">تعيين الكمية</option><option value="category">تغيير التصنيف</option><option value="available">تعديل الإتاحة</option>
        </select>
        {bulkType === "category" ? <select aria-label="التصنيف الجديد" className={input + " sm:w-48"} value={bulkValue} onChange={e => setBulkValue(e.target.value)}><option value="">اختر</option>{categories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select> : bulkType === "available" ? <select aria-label="الإتاحة الجديدة" className={input + " sm:w-36"} value={bulkValue} onChange={e => setBulkValue(e.target.value)}><option value="">اختر</option><option value="yes">متاح</option><option value="no">غير متاح</option></select> : <input aria-label="القيمة الجديدة" className={input + " sm:w-36"} inputMode="decimal" placeholder={bulkType === "percent" ? "مثال: -10" : bulkType === "stock" ? "عدد الوحدات" : "جنيه"} value={bulkValue} onChange={e => setBulkValue(e.target.value)} />}
        <Button size="sm" type="button" disabled={busy || !selected.size || !bulkValue.trim()} onClick={applyBulk}>تطبيق للمحدد</Button>
        {tab === "import" && <Button size="sm" variant="ghost" disabled={busy || !selected.size} type="button" onClick={() => {setDraft(old => old.filter((_, i) => !selected.has(i))); setSelected(new Set()); setProblems([]);}}>حذف من المراجعة</Button>}
      </div>
      {rows.length === 0 ? <p className="text-sm text-ink-muted py-6 text-center">لا توجد منتجات في القائمة.</p> : <div className="overflow-x-auto">
        <table className="w-full min-w-[1000px] text-sm">
          <thead><tr className="border-b border-line text-start">{["تحديد", "اسم المنتج", "السعر (جنيه)", "المخزون", "الباركود", "التصنيف", "الوصف", "متاح"].map(h => <th key={h} className="p-2 text-start">{h}</th>)}</tr></thead>
          <tbody>{visible.map(({r,i}) => <tr key={i} className="border-b border-line">
            <td className="p-2"><input type="checkbox" aria-label={"تحديد " + (r.name || i + 1)} checked={selected.has(i)} onChange={e => setSelected(old => {const next = new Set(old); if (e.target.checked) next.add(i); else next.delete(i); return next;})} /></td>
            <td className="p-1 min-w-48"><input aria-label={"الاسم " + (i+1)} className={input} value={r.name} maxLength={120} disabled={busy} onChange={e => edit(i,{name:e.target.value})} /></td>
            <td className="p-1 w-28"><input aria-label={"السعر " + (i+1)} className={input} dir="ltr" inputMode="decimal" value={r.price} disabled={busy} onChange={e => edit(i,{price:e.target.value})} /></td>
            <td className="p-1 w-24"><input aria-label={"الكمية " + (i+1)} className={input} dir="ltr" inputMode="numeric" value={r.stock} disabled={busy} onChange={e => edit(i,{stock:e.target.value})} /></td>
            <td className="p-1 w-36"><input aria-label={"الباركود " + (i+1)} className={input} dir="ltr" value={r.barcode} disabled={busy} onChange={e => edit(i,{barcode:e.target.value})} /></td>
            <td className="p-1 min-w-40"><select aria-label={"التصنيف " + (i+1)} className={input} value={r.categoryId} disabled={busy} onChange={e => edit(i,{categoryId:e.target.value})}><option value="">اختر</option>{!categories.some(c => c.id === r.categoryId) && r.categoryId && <option value={r.categoryId}>تصنيف غير نشط</option>}{categories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select></td>
            <td className="p-1 min-w-36"><input aria-label={"الوصف " + (i+1)} className={input} value={r.description} maxLength={1000} disabled={busy} onChange={e => edit(i,{description:e.target.value})} /></td>
            <td className="p-2"><input aria-label={"إتاحة " + (i+1)} type="checkbox" checked={r.isAvailable} disabled={busy} onChange={e => edit(i,{isAvailable:e.target.checked})} /></td>
          </tr>)}</tbody>
        </table>
      </div>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-ink-muted">{filtered.length} منتج · صفحة {currentPage+1} من {lastPage+1}</span>
        <div className="flex gap-2"><Button size="sm" variant="outline" type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage-1)}>السابق</Button><Button size="sm" variant="outline" type="button" disabled={currentPage >= lastPage} onClick={() => setPage(currentPage+1)}>التالي</Button></div>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      {problems.length > 0 && <ul className="max-h-56 overflow-y-auto rounded-control border border-line p-3 text-sm">{problems.map((p,i) => <li key={i}>{p.row ? "الصف " + p.row + ": " : ""}{p.message}</li>)}</ul>}
      {message && <Notice tone="info">{message}</Notice>}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" loading={busy} disabled={busy || (tab === "catalog" ? dirty.length === 0 : draft.length === 0) || (tab === "catalog" ? draft.length > 0 : dirty.length > 0)} onClick={() => void save()}>حفظ {tab === "catalog" ? dirty.length : draft.length} منتج</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => { if (window.confirm("إلغاء التعديلات غير المحفوظة في هذه القائمة؟")) { if (tab === "catalog") setCatalog(baseline); else setDraft([]); setSelected(new Set()); clear(); } }}>إلغاء التعديلات</Button>
        {(tab === "catalog" ? draft.length > 0 : dirty.length > 0) && <span className="text-xs text-ink-muted">احفظ المسودة الأخرى في CSV أو ألغها أولًا لتجنب فقد التعديلات.</span>}
      </div>
    </Card>
  </div>;
}
