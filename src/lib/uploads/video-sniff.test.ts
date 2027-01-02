import { describe, expect, it } from "vitest";
import { inspectCompressedVideo } from "./video-sniff";
import { VIDEO_MAX_BYTES } from "./video-policy";
import { parseVideoRange } from "./video-range";

import { clip } from "./video-fixtures.test-util";
describe("product video container checks", () => {
  it.each(["validWebm", "validMp4", "fragmentMp4"] as const)("accepts %s", name => {
    expect(inspectCompressedVideo(clip(name))).toMatchObject({ width: 160, height: 90, durationMs: expect.any(Number) });
    expect(inspectCompressedVideo(clip(name))!.durationMs).toBeGreaterThanOrEqual(950);
    expect(inspectCompressedVideo(clip(name))!.durationMs).toBeLessThan(1100);
  });
  it.each(["audioWebm", "largeWebm", "longWebm"] as const)("rejects %s", name => {
    expect(inspectCompressedVideo(clip(name))).toBeNull();
  });
  it("rejects fake, empty, oversized and truncated files", () => {
    for (const bytes of [Buffer.from("not a video"), Buffer.alloc(0), Buffer.alloc(VIDEO_MAX_BYTES+1), clip("validWebm").subarray(0, 50), clip("validMp4").subarray(0, 50)]) {
      expect(inspectCompressedVideo(bytes)).toBeNull();
    }
  });
});
describe("video HTTP ranges", () => {
  it("parses bounded, open-ended, and suffix byte ranges", () => {
    expect(parseVideoRange(null, 100)).toBeNull();
    expect(parseVideoRange("bytes=1-10", 100)).toEqual({start:1,end:10});
    expect(parseVideoRange("bytes=50-", 100)).toEqual({start:50,end:99});
    expect(parseVideoRange("bytes=-5", 100)).toEqual({start:95,end:99});
    expect(parseVideoRange("bytes=90-999", 100)).toEqual({start:90,end:99});
  });
  it.each(["bytes=100-", "bytes=10-5", "bytes=-0", "bytes=0-1,3-4", "bytes=999999999999999999999-", "items=0-5", "bytes=-"])("rejects %s", range => expect(parseVideoRange(range,100)).toBe("invalid"));
});
