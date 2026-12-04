// Driver vehicle types the admin chooses from when adding a driver. Pure (safe in client components).
export const VEHICLE_TYPES = ["MOTORCYCLE", "TUKTUK", "TRICYCLE", "QUARTER_TRUCK", "HALF_TRUCK"] as const;
export type VehicleTypeCode = (typeof VEHICLE_TYPES)[number];
export const VEHICLE_LABELS: Record<VehicleTypeCode, string> = { MOTORCYCLE: "موتوسيكل", TUKTUK: "توكتوك", TRICYCLE: "تروسيكل", QUARTER_TRUCK: "ربع نقل", HALF_TRUCK: "نص نقل" };

export function parseVehicleType(v: unknown): VehicleTypeCode | null {
  return typeof v === "string" && (VEHICLE_TYPES as readonly string[]).includes(v) ? (v as VehicleTypeCode) : null;
}
