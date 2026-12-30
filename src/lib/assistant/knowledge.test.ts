import { describe, expect, it } from "vitest";
import { matchTopics, normalize, TOPICS } from "./knowledge";
describe("Rocket support question routing", () => {
  it.each([
    ["الإعلان بكام؟", "ads"], ["عايز سبّاك", "services"], ["فين طلبي؟", "tracking"], ["مش لاقي الحاجة", "missing"],
    ["بَدْفَع إزاي؟", "payment"], ["عايز أتأكد من الأرباح والمخزون", "operations"], ["التوصيل بكام", "delivery"],
    ["عاوز أفتح محل كتاجر", "merchant"], ["إشعارات مش واصلة", "notifications"], ["معايا 100 جنيه", "budget"],
  ])("matches %s", (q, expected) => expect(matchTopics(q)).toContain(expected));
  it("does not force a match on unrelated questions",()=>expect(matchTopics("مين اخترع القمر")).toEqual([]));
  it("normalizes dialect orthography",()=>expect(normalize("إِعْلَانَات  رُوكِيت؟")).toBe("اعلانات روكيت"));
  it("links only to internal routes",()=>expect(TOPICS.every(t=>t.href.startsWith("/")&&!t.href.startsWith("//"))).toBe(true));
});
