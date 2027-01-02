/** Explicit free-first limits. The server independently verifies compressed content. */
export const VIDEO_MAX_BYTES = 2 * 1024 * 1024;
export const VIDEO_MAX_INPUT_BYTES = 75 * 1024 * 1024;
export const VIDEO_MAX_DURATION_MS = 15_000;
export const VIDEO_MAX_EDGE = 480;
export const VIDEO_MAX_FPS = 30;
export const VIDEO_UPLOADS_PER_DAY = 20;
// 500 bounded object responses/day <= ~1 GiB/day, protecting the app server as well as R2.
export const VIDEO_READS_PER_DAY = 500;
export type VideoKind = { ext: "webm" | "mp4"; contentType: "video/webm" | "video/mp4"; durationMs: number; width: number; height: number };
