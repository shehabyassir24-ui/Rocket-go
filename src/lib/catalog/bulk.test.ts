import { describe, expect, it } from "vitest";
import { blankRow, catalogCsv, parseCsv, rowsFromTable, validateRows } from "./bulk";
import { validateProductInput } from "./product-input";
import { readSheet } from "read-excel-file/universal-single-thread";
import { BinaryBitmap, HybridBinarizer, RGBLuminanceSource, MultiFormatReader } from "@zxing/library";
import { XLSX_FIXTURE } from "./xlsx-fixture";

const cat = [{id:"c1",label:"مواد غذائية"}];
const row = {...blankRow(), name:"منتج تجريبي", price:"10.25", categoryId:"c1", barcode:"0012345", stock:"12"};

describe("catalog spreadsheet review", () => {
  it("parses Arabic columns, BOM, quoted separators, escaped quotes and Arabic numeric values", () => {
    const table = parseCsv('\uFEFFاسم المنتج;السعر;الكمية;الباركود;التصنيف;الوصف\r\n"منتج; ممتاز";١٢٫٥;٢;001234;مواد غذائية;"قال ""نعم""\nتفاصيل"');
    const [r] = rowsFromTable(table, cat);
    expect(r).toMatchObject({name:"منتج; ممتاز", price:"١٢٫٥", stock:"٢", barcode:"001234", categoryId:"c1", description:'قال "نعم"\nتفاصيل'});
    expect(validateProductInput(r!).ok).toBe(true);
  });
  it("reads a real XLSX workbook and preserves text leading zeroes", async () => {
    const bytes = Buffer.from(XLSX_FIXTURE, "base64");
    const rows = rowsFromTable(await readSheet(new Uint8Array(bytes), 1), cat);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ name:"لبن", price:"12.5", stock:"20", barcode:"00123456", categoryId:"c1" });
    expect(validateRows(rows)).toEqual([]);
  });
  it("round trips 700 rows and maintains explicit versions for updates", () => {
    const rows = Array.from({length:700},(_,i)=>({...row,id:"p-"+i,version:"2027-01-01T00:00:00.000Z",name:"منتج "+i,barcode:"000"+i}));
    expect(rowsFromTable(parseCsv(catalogCsv(rows)),cat)).toEqual(rows);
    expect(validateRows(rows)).toEqual([]);
  });
  it("rejects duplicates, negative or decimal stock and invalid prices", () => {
    const issues = validateRows([row,{...row,name:"آخر",price:"-2",stock:"2.4"}]);
    expect(issues).toHaveLength(2);
    expect(issues.every(p=>p.row===2)).toBe(true);
    expect(validateRows([{...row,id:"p1",version:""}])).toHaveLength(1);
    expect(validateRows([{...row,stock:"0"}])).toEqual([]);
    expect(validateRows([{...row,stock:""}])).toEqual([]);
  });
  it("prevents malformed CSV, missing headers, too many rows and formula injection", () => {
    expect(()=>parseCsv('name,price\n"open,10')).toThrow();
    expect(()=>rowsFromTable([["foo"],["bar"]],cat)).toThrow();
    expect(()=>parseCsv("name,price\n"+Array.from({length:1001},()=> "test,1").join("\n"))).toThrow();
    expect(catalogCsv([{...row,name:"=2+2",description:"@danger"}])).toContain('"\'=2+2"');
  });
  it("ZXing decodes an actual EAN-13 barcode image", () => {
    // EAN-13 5901234123457, 3 guard + 6 left + centre + 6 right + 3 guard bars.
    const L = ["0001101","0011001","0010011","0111101","0100011","0110001","0101111","0111011","0110111","0001011"];
    const R = L.map(s=>s.replace(/[01]/g,c=>c==="0"?"1":"0"));
    const G = R.map(s=>s.split("").reverse().join(""));
    const bars = "000000000000101" + [..."901234"].map((d,i)=>("LGGLLG"[i]==="L"?L:G)[Number(d)]).join("") + "01010" + [..."123457"].map(d=>R[Number(d)]).join("") + "101000000000000";
    const width=bars.length*3,height=100;
    const pixels=new Uint8ClampedArray(width*height);
    for(let y=0;y<height;y++) for(let x=0;x<width;x++) pixels[y*width+x]=bars[Math.floor(x/3)]==="1"?0:255;
    const reader = new MultiFormatReader(); reader.setHints(new Map());
    expect(reader.decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(pixels,width,height)))).getText()).toBe("5901234123457");
  });
});
