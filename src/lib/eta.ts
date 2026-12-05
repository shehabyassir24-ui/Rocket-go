// Delivery time estimate (pure, no framework imports, unit-tested).
//
// Before pick-up:  wait for whichever is later, the shop finishing (its prep time, counted from acceptance) or the
//                  driver reaching the shop; then ride from the shop to the customer.
// After pick-up:   ride from the driver's live position (or the shop, when unknown) to the customer.
// Distances are straight lines stretched to roads, at a typical city motorbike speed. Shown as a window, not a promise.

export interface LatLng { lat: number; lng: number }

export interface EtaInput {
  orderStatus: string;
  deliveryStatus: string;
  approvedAt: Date | null;
  /** The shop's own prep time; null means the platform default. */
  prepMinutes: number | null;
  shop: LatLng | null;
  destination: LatLng | null;
  /** The driver's fresh live position, if any. */
  driver: LatLng | null;
  /** Other stops the same driver makes first (multi-shop orders). */
  extraStops?: number;
  now: Date;
}

export interface Eta {
  /** Minutes from now, low end of the window. */
  fromMinutes: number;
  toMinutes: number;
}

export const DEFAULT_PREP_MINUTES = 20;
const SPEED_KMH = 25;
const ROAD_FACTOR = 1.35;
const HANDOVER_MINUTES = 3;
const NO_DRIVER_YET_MINUTES = 8;
const UNKNOWN_RIDE_MINUTES = 15;
const PER_EXTRA_STOP_MINUTES = 7;

const ACCEPTED = ["APPROVED", "PREPARING", "READY", "OUT_FOR_DELIVERY"];

export function distanceKm(a: LatLng, b: LatLng): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function rideMinutes(a: LatLng | null, b: LatLng | null): number {
  if (!a || !b) return UNKNOWN_RIDE_MINUTES;
  return ((distanceKm(a, b) * ROAD_FACTOR) / SPEED_KMH) * 60;
}

/** null when no estimate makes sense (not accepted yet, finished, cancelled, or delivery failed). */
export function estimateEta(input: EtaInput): Eta | null {
  if (!ACCEPTED.includes(input.orderStatus)) return null;
  if (["DELIVERED", "FAILED", "CANCELLED"].includes(input.deliveryStatus)) return null;

  let minutes: number;
  if (input.deliveryStatus === "PICKED_UP" || input.deliveryStatus === "OUT_FOR_DELIVERY") {
    minutes = rideMinutes(input.driver ?? input.shop, input.destination) + HANDOVER_MINUTES;
  } else {
    const prep = input.prepMinutes ?? DEFAULT_PREP_MINUTES;
    const elapsed = input.approvedAt ? (input.now.getTime() - input.approvedAt.getTime()) / 60_000 : 0;
    const prepLeft = input.orderStatus === "READY" ? 0 : Math.max(0, prep - elapsed);
    const driverToShop = input.deliveryStatus === "DRIVER_ASSIGNED" ? (input.driver ? rideMinutes(input.driver, input.shop) : 5) : NO_DRIVER_YET_MINUTES;
    minutes = Math.max(prepLeft, driverToShop) + rideMinutes(input.shop, input.destination) + HANDOVER_MINUTES;
  }
  minutes += (input.extraStops ?? 0) * PER_EXTRA_STOP_MINUTES;

  const spread = Math.min(8, Math.max(3, minutes * 0.12));
  const from = Math.max(2, Math.round((minutes - spread) / 5) * 5);
  const to = Math.max(from + 5, Math.round((minutes + spread) / 5) * 5);
  return { fromMinutes: from, toMinutes: to };
}

/**
 * The latest arrival the customer could have expected when the shop accepted the order, in minutes after acceptance:
 * the high end of the window shown right then (prep or a driver reaching the shop, then the ride and the handover).
 * Used to decide whether an order came late enough to deserve an automatic apology and compensation.
 */
export function promisedMinutes(input: { prepMinutes: number | null; shop: LatLng | null; destination: LatLng | null; extraStops?: number }): number {
  const prep = input.prepMinutes ?? DEFAULT_PREP_MINUTES;
  const minutes = Math.max(prep, NO_DRIVER_YET_MINUTES) + rideMinutes(input.shop, input.destination) + HANDOVER_MINUTES + (input.extraStops ?? 0) * PER_EXTRA_STOP_MINUTES;
  const spread = Math.min(8, Math.max(3, minutes * 0.12));
  return Math.max(10, Math.round((minutes + spread) / 5) * 5);
}

/** "15–25 دقيقة" */
export function formatEta(eta: Eta): string {
  return `${eta.fromMinutes}–${eta.toMinutes} دقيقة`;
}
