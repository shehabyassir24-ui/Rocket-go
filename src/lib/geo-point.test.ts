import { expect, it } from "vitest";
import { parsePoint, validPoint } from "./geo-point";
it("supports optional pins and rejects incomplete, malformed or out-of-range coordinates", () => {
  expect(parsePoint("", "")).toEqual({ ok: true, point: null });
  expect(parsePoint("0", "0")).toEqual({ ok: true, point: { lat: 0, lng: 0 } });
  expect(parsePoint("31.123456", "31.987654")).toEqual({ ok: true, point: { lat: 31.123456, lng: 31.987654 } });
  for (const [a, b] of [["", "31"], ["31", ""], ["91","31"], ["31","181"], ["NaN","31"], ["0x10","1"], ["1e1","2"], ["Infinity","31"]]) {
    expect(parsePoint(a!, b!)).toEqual({ ok: false });
  }
  expect(validPoint(90,180)).toBe(true);
  expect(validPoint(NaN,0)).toBe(false);
});
