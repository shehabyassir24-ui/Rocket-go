/** "من ساعتين" / "من 3 أيام": how long a request has been waiting. */
export function ageLabel(from: Date, now = new Date()): string {
  const m = Math.max(0, Math.round((now.getTime() - from.getTime()) / 60_000));
  if (m < 1) return "دلوقتي";
  if (m < 60) return `من ${m} دقيقة`;
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? "من ساعة" : h === 2 ? "من ساعتين" : `من ${h} ساعات`;
  const d = Math.round(h / 24);
  return d === 1 ? "من يوم" : d === 2 ? "من يومين" : `من ${d} أيام`;
}
