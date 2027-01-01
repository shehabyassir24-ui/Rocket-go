"use client";

import { useState } from "react";
import { alwaysOpenWeek, DAY_LABELS_AR, DISPLAY_ORDER, MAX_INTERVALS_PER_DAY, type DayKey, type Interval, type OpeningHours } from "@/lib/catalog/opening-hours";

const defaultInterval = (): Interval => ({ open: "09:00", close: "22:00" });
function modeFor(intervals: Interval[]) {
  if (!intervals.length) return "closed";
  if (intervals.length === 1 && intervals[0]?.open === "00:00" && intervals[0]?.close === "24:00") return "all-day";
  return "custom";
}
const field = "rounded-control border border-line bg-surface p-2 text-sm text-ink";

export function WeeklyHoursEditor({ initial, error }: { initial: OpeningHours; error?: string }) {
  const [hours, setHours] = useState(initial);
  const changeDay = (day: DayKey, intervals: Interval[]) => setHours(old => ({ ...old, [day]: intervals }));
  const changeInterval = (day: DayKey, index: number, patch: Partial<Interval>) => changeDay(day, hours[day].map((interval, i) => i === index ? { ...interval, ...patch } : interval));
  return (
    <section className="flex flex-col gap-3 rounded-card border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="font-bold">ساعات العمل</h2><p className="text-xs text-ink-muted">بتوقيت القاهرة · عدّل أي يوم حسب مواعيد محلك.</p></div>
        <button type="button" className="rounded-control border border-brand px-3 py-2 text-sm font-bold text-brand" onClick={() => setHours(alwaysOpenWeek())}>مفتوح 24 ساعة كل الأيام</button>
      </div>
      {DISPLAY_ORDER.map(day => {
        const intervals = hours[day];
        const mode = modeFor(intervals);
        return <div key={day} className="flex flex-col gap-2 rounded-control border border-line bg-canvas/50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={`hours-${day}`} className="font-bold">{DAY_LABELS_AR[day]}</label>
            <select id={`hours-${day}`} name={`h:${day}:mode`} className={field} value={mode} onChange={e => changeDay(day, e.target.value === "all-day" ? [{ open: "00:00", close: "24:00" }] : e.target.value === "closed" ? [] : [defaultInterval()])}>
              <option value="all-day">مفتوح 24 ساعة</option><option value="custom">مواعيد مخصصة</option><option value="closed">مغلق</option>
            </select>
          </div>
          {mode === "custom" && <>
            <input type="hidden" name={`h:${day}:count`} value={intervals.length} />
            {intervals.map((interval, index) => <div key={index} className="grid grid-cols-2 gap-2">
              <label className="flex min-w-0 flex-col gap-1 text-xs">من<input required type="time" dir="ltr" className={field + " min-w-0"} name={`h:${day}:${index}:open`} value={interval.open} onChange={e => changeInterval(day, index, { open: e.target.value })} /></label>
              <label className="flex min-w-0 flex-col gap-1 text-xs">إلى<input required={interval.close !== "24:00"} disabled={interval.close === "24:00"} type="time" dir="ltr" className={field + " min-w-0"} name={`h:${day}:${index}:close`} value={interval.close === "24:00" ? "00:00" : interval.close} onChange={e => changeInterval(day, index, { close: e.target.value })} /></label>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" name={`h:${day}:${index}:midnight`} checked={interval.close === "24:00"} onChange={e => changeInterval(day, index, { close: e.target.checked ? "24:00" : "22:00" })} />حتى منتصف الليل</label>
              {intervals.length > 1 && <button type="button" className="text-end text-xs text-danger-ink" onClick={() => changeDay(day, intervals.filter((_, i) => i !== index))}>حذف الفترة</button>}
            </div>)}
            {intervals.length < MAX_INTERVALS_PER_DAY && <button type="button" className="self-start text-sm font-semibold text-brand" onClick={() => changeDay(day, [...intervals, defaultInterval()])}>+ أضف فترة</button>}
          </>}
        </div>;
      })}
      {error && <p role="alert" className="text-sm font-medium text-danger-ink">{error}</p>}
    </section>
  );
}
