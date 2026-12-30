"use client";
import { useState } from "react";
import { profitScenario, inventoryScenario, capacityScenario } from "@/lib/ops/planning";
import { Icon } from "@/components/ui/icon";

const money = (n: number) => new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2 }).format(n) + " ج";
const num = (n: number) => new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 1 }).format(n);
type Field = { label: string; value: string; min?: number; step?: string };
const empty = (label: string, value = "", step = "any"): Field => ({ label, value, step });

function Fields({ fields, set }: { fields: Field[]; set: (f: Field[]) => void }) {
  return <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 md:grid-cols-3">{fields.map((f, i) => <label key={f.label} className="flex min-w-0 flex-col gap-1 text-sm font-medium">
    {f.label}<input type="number" min={f.min ?? 0} max={1e9} step={f.step ?? "any"} value={f.value} onChange={e => set(fields.map((x,j) => j === i ? {...x, value:e.target.value} : x))} className="w-full min-w-0 rounded-control border border-line bg-surface px-3 py-2 text-base" placeholder="أدخل القيمة" />
  </label>)}</div>;
}
function values(fields: Field[]): number[] | null {
  return fields.every(f => f.value.trim() !== "" && Number.isFinite(Number(f.value))) ? fields.map(f => Number(f.value)) : null;
}
function Metrics({ items }: { items: [string,string][] }) {
  return <div className="grid grid-cols-2 gap-2 md:grid-cols-3">{items.map(([label,v]) => <div key={label} className="min-w-0 rounded-control border border-line bg-surface p-3"><p className="text-xs text-ink-muted">{label}</p><p className="mt-1 break-words text-lg font-bold text-accent-deep">{v}</p></div>)}</div>;
}
export function PlanningTools({ fee, observedOrders, observedPrep }: { fee: number; observedOrders: number; observedPrep: number | null }) {
  const [tab, setTab] = useState<"profit"|"inventory"|"capacity">("profit");
  const [profit, setProfit] = useState([empty("متوسط قيمة البيع / طلب (ج)"), empty("تكلفة البضاعة والتغليف / طلب (ج)"), empty("رسوم المنصة وتكاليف متغيرة أخرى / طلب (ج)", String(fee)), empty("تكاليف شهرية ثابتة (ج)"), empty("طلبات متوقعة / شهر", observedOrders ? String(observedOrders) : "", "1")]);
  const [stock, setStock] = useState([empty("الطلب اليومي (قطعة)"), empty("تكلفة إصدار طلب توريد (ج)"), empty("تكلفة تخزين القطعة سنويًا (ج)"), empty("مدة التوريد (أيام)"), empty("مخزون أمان (قطعة)"), empty("المخزون الحالي (قطعة)")]);
  const [capacity, setCapacity] = useState([empty("طلبات متوقعة / ساعة"), empty("وقت تجهيز الطلب (دقيقة)", observedPrep === null ? "" : String(observedPrep)), empty("عدد العاملين", "1", "1"), empty("نسبة التشغيل المستهدفة (%)", "80")]);
  const p = values(profit), s = values(stock), c = values(capacity);
  const pr = p ? profitScenario(p[0]!,p[1]!,p[2]!,p[3]!,p[4]!) : null;
  const st = s ? inventoryScenario(s[0]!,s[1]!,s[2]!,s[3]!,s[4]!,s[5]!) : null;
  const cap = c ? capacityScenario(c[0]!,c[1]!,c[2]!,c[3]!) : null;
  return <section className="space-y-4 rounded-card border border-accent/40 bg-surface p-4 sm:p-5">
    <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-accent-deep"><Icon name="chart" /></span><div><h2 className="text-lg font-bold">مختبر القرارات</h2><p className="text-xs text-ink-muted">بحوث العمليات · جرّب السيناريو قبل ما تنفّذه</p></div></div>
    <div className="grid grid-cols-3 gap-1 rounded-xl bg-canvas p-1">{([["profit","الربحية"],["inventory","المخزون"],["capacity","الطاقة"]] as const).map(([id, label]) => <button type="button" key={id} aria-pressed={tab === id} onClick={()=>setTab(id)} className={`rounded-lg py-2 text-sm font-bold ${tab===id?"bg-accent text-navy-950":"text-ink-muted"}`}>{label}</button>)}</div>
    {tab==="profit" && <><p className="text-sm text-ink-muted">احسب هامش المساهمة ونقطة التعادل والربح المتوقع. ضمّن الاشتراك والإيجار والأجور في التكاليف الثابتة، وأي تكاليف متغيرة أخرى لكل طلب.</p><Fields fields={profit} set={setProfit}/>{pr && <Metrics items={[["هامش المساهمة / طلب",money(pr.contribution)],["نسبة المساهمة",num(pr.margin*100)+"%"],["طلبات التعادل",pr.breakEven===null?"لا تعادل بالسعر ده":num(pr.breakEven)],["المبيعات المتوقعة",money(pr.revenue)],["صافي تقديري",money(pr.profit)]]}/>}</>}
    {tab==="inventory" && <><p className="text-sm text-ink-muted">كمية الشراء الاقتصادية EOQ ونقطة إعادة الطلب، بافتراض طلب وتكلفة ثابتين طوال السنة. راجع صلاحية البضاعة وسعة التخزين قبل الشراء.</p><Fields fields={stock} set={setStock}/>{st && <><Metrics items={[["كمية التوريد الاقتصادية",num(st.eoq)+" قطعة"],["نقطة إعادة الطلب",num(st.reorderPoint)+" قطعة"],["المخزون يكفي",num(st.coverageDays)+" يوم"]]}/><p role="status" className={`text-sm font-bold ${st.shouldOrder?"text-danger":"text-success"}`}>{st.shouldOrder?"المخزون وصل لنقطة إعادة الطلب أو أقل. راجع المورد.":"المخزون فوق نقطة إعادة الطلب."}</p></>}</>}
    {tab==="capacity" && <><p className="text-sm text-ink-muted">تقدير العمالة اللازمة مع هامش للزحمة، بافتراض إن كل عامل بيجهّز طلب واحد في المرة. مش تقدير لزمن الانتظار الفعلي.</p><Fields fields={capacity} set={setCapacity}/>{cap && <Metrics items={[["الطاقة القصوى / ساعة",num(cap.capacity)],["الطاقة المستهدفة / ساعة",num(cap.planned)],["نسبة الحمل",num(cap.load*100)+"%"],["عمالة مطلوبة",num(cap.required)],["عجز الطاقة / ساعة",num(cap.gap)]]}/>}</>}
    {((tab==="profit"&&!pr)||(tab==="inventory"&&!st)||(tab==="capacity"&&!cap))&&<p className="rounded-control bg-canvas p-3 text-sm text-ink-muted" role="status">كمّل المدخلات بقيم صالحة علشان تظهر النتيجة.</p>}
    <p className="text-xs text-ink-muted">نتائج تقديرية من مدخلاتك، غير محفوظة ولا بتغيّر الأسعار أو المخزون تلقائيًا.</p>
  </section>;
}
