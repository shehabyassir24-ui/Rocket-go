import { VIDEO_MAX_BYTES, VIDEO_MAX_DURATION_MS, VIDEO_MAX_EDGE, VIDEO_MAX_FPS, type VideoKind } from "./video-policy";

// Bounded container inspection, not a general purpose decoder. Reject unknown structures rather
// than trusting browser-supplied MIME, extension, duration or dimensions. No audio tracks.
class InvalidVideo extends Error {}
function requireValid(ok: unknown): asserts ok { if (!ok) throw new InvalidVideo(); }
type Element = { id: number; start: number; end: number; unknown?: boolean };
const ascii = (bytes: Uint8Array, start: number, end: number) => String.fromCharCode(...bytes.subarray(start, Math.min(end, start + 32)));
function checked(kind: "webm" | "mp4", width: number, height: number, duration: number, frames: number): VideoKind {
  requireValid(Number.isSafeInteger(width) && Number.isSafeInteger(height) && width > 0 && height > 0 && width <= VIDEO_MAX_EDGE && height <= VIDEO_MAX_EDGE);
  requireValid(Number.isFinite(duration) && duration > 0 && duration <= VIDEO_MAX_DURATION_MS && frames > 0 && frames <= Math.ceil(VIDEO_MAX_DURATION_MS / 1000 * VIDEO_MAX_FPS) + 2);
  return { ext: kind, contentType: kind === "webm" ? "video/webm" : "video/mp4", durationMs: Math.ceil(duration), width, height };
}
function webm(b: Uint8Array): VideoKind {
  let operations = 0;
  function vint(p: number, limit: number, id: boolean) {
    requireValid(p < limit && b[p] !== 0);
    let length = 1, bit = 0x80; while (!(b[p]! & bit)) { length++; bit >>= 1; }
    requireValid(length <= (id ? 4 : 8) && p + length <= limit);
    let value = BigInt(id ? b[p]! : b[p]! & (bit - 1));
    for (let i = 1; i < length; i++) value = (value << 8n) | BigInt(b[p + i]!);
    return { value, length, unknown: !id && value === (1n << BigInt(7 * length)) - 1n };
  }
  function element(p: number, limit: number): Element {
    requireValid(++operations < 20_000);
    const id = vint(p, limit, true); const size = vint(p + id.length, limit, false); const start = p + id.length + size.length;
    const end = size.unknown ? limit : start + Number(size.value);
    requireValid(end <= limit && start <= end && Number.isSafeInteger(end));
    return { id: Number(id.value), start, end, unknown: size.unknown };
  }
  function children(start: number, end: number): Element[] {
    const list: Element[] = [];
    for (let p = start; p < end;) { const e = element(p, end); requireValid(!e.unknown && e.end > p); list.push(e); p = e.end; }
    return list;
  }
  function uint(e: Element | undefined): number {
    requireValid(e && e.end > e.start && e.end - e.start <= 6); let v = 0; for (let p = e.start; p < e.end; p++) v = v * 256 + b[p]!; return v;
  }
  const header = element(0, b.length); requireValid(header.id === 0x1a45dfa3 && !header.unknown);
  const doc = children(header.start, header.end).find(e => e.id === 0x4282); requireValid(doc && ascii(b, doc.start, doc.end) === "webm");
  const segment = element(header.end, b.length); requireValid(segment.id === 0x18538067 && segment.end === b.length);
  let track = 0, width = 0, height = 0, scale = 1_000_000, declaredDuration = 0, latest = -1, first = -1, frames = 0, infoSeen = false, trackSeen = false;
  for (let p = segment.start; p < segment.end;) {
    const e = element(p, segment.end); requireValid(e.end > p);
    if (e.id === 0x1549a966) {
      requireValid(!infoSeen && !e.unknown); infoSeen = true;
      const fields = children(e.start, e.end); const t = fields.find(x => x.id === 0x2ad7b1); if (t) scale = uint(t); requireValid(scale > 0 && scale <= 1_000_000_000);
      const duration = fields.find(x => x.id === 0x4489);
      if (duration) { const size = duration.end - duration.start; requireValid(size === 4 || size === 8); const view = new DataView(b.buffer, b.byteOffset + duration.start, size); declaredDuration = (size === 4 ? view.getFloat32(0) : view.getFloat64(0)) * scale / 1e6; requireValid(Number.isFinite(declaredDuration) && declaredDuration >= 0); }
    } else if (e.id === 0x1654ae6b) {
      requireValid(!trackSeen && !e.unknown); trackSeen = true;
      const entries = children(e.start, e.end).filter(x => x.id === 0xae); requireValid(entries.length === 1);
      const fields = children(entries[0]!.start, entries[0]!.end); const codec = fields.find(x => x.id === 0x86);
      requireValid(uint(fields.find(x => x.id === 0x83)) === 1 && codec && ["V_VP8", "V_VP9"].includes(ascii(b, codec.start, codec.end)));
      track = uint(fields.find(x => x.id === 0xd7)); requireValid(track > 0 && track < 127);
      const video = fields.find(x => x.id === 0xe0); requireValid(video); const dims = children(video.start, video.end); width = uint(dims.find(x => x.id === 0xb0)); height = uint(dims.find(x => x.id === 0xba));
    } else if (e.id === 0x1f43b675) {
      requireValid(trackSeen && infoSeen); let clusterTime = -1; let q = e.start;
      const block = (x: Element) => {
        requireValid(clusterTime >= 0 && x.end - x.start > 4 && b[x.start] === (0x80 | track));
        const rel = new DataView(b.buffer, b.byteOffset + x.start + 1, 2).getInt16(0);
        // Lacing would let one declared frame conceal several; it is unnecessary for silent browser capture.
        requireValid((b[x.start + 3]! & 0x06) === 0);
        const time = (clusterTime + rel) * scale / 1e6; requireValid(time >= 0 && time <= VIDEO_MAX_DURATION_MS);
        if (first < 0) first = time; latest = Math.max(latest, time); frames++; requireValid(frames <= 452);
      };
      while (q < e.end) {
        const x = element(q, e.end);
        // MediaRecorder can emit an unknown-size cluster followed by another top-level element.
        if (e.unknown && [0x1f43b675, 0x1c53bb6b, 0x1254c367, 0x1549a966, 0x1654ae6b, 0x114d9b74].includes(x.id)) break;
        requireValid(!x.unknown && x.end > q);
        if (x.id === 0xe7) { requireValid(clusterTime === -1); clusterTime = uint(x); }
        else if (x.id === 0xa3) block(x);
        else if (x.id === 0xa0) { const group = children(x.start, x.end).filter(y => y.id === 0xa1); requireValid(group.length === 1); block(group[0]!); }
        q = x.end;
      }
      requireValid(clusterTime >= 0 && q > e.start); p = e.unknown ? q : e.end; continue;
    } else {
      requireValid(!e.unknown && [0x114d9b74, 0x1c53bb6b, 0x1254c367, 0xec, 0xbf].includes(e.id));
    }
    p = e.end;
  }
  requireValid(trackSeen && infoSeen && first >= 0 && latest >= first);
  const estimatedFrame = frames > 1 ? Math.min(100, Math.max(1, (latest - first) / (frames - 1))) : 42;
  return checked("webm", width, height, Math.max(declaredDuration, latest + estimatedFrame), frames);
}

function mp4(b: Uint8Array): VideoKind {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength); let operations = 0;
  const u32 = (p: number, end: number) => { requireValid(p + 4 <= end); return view.getUint32(p); };
  const u64 = (p: number, end: number) => { requireValid(p + 8 <= end); const n = Number(view.getBigUint64(p)); requireValid(Number.isSafeInteger(n)); return n; };
  type Box = { type: string; start: number; end: number };
  function boxes(start: number, end: number): Box[] {
    const out: Box[] = [];
    for (let p = start; p < end;) {
      requireValid(++operations < 20_000 && p + 8 <= end);
      const s = u32(p, end), type = ascii(b, p + 4, p + 8), header = s === 1 ? 16 : 8;
      const size = s === 1 ? u64(p + 8, end) : s === 0 ? end - p : s;
      requireValid(size >= header && p + size <= end); out.push({ type, start: p + header, end: p + size }); p += size;
    }
    return out;
  }
  const inner = (box: Box) => boxes(box.start, box.end);
  const one = (list: Box[], type: string) => { const hits = list.filter(x => x.type === type); requireValid(hits.length === 1); return hits[0]!; };
  const flags = (x: Box) => u32(x.start, x.end) & 0xffffff;
  const root = boxes(0, b.length); requireValid(root[0]?.type === "ftyp" && root.some(x => x.type === "mdat" && x.end > x.start));
  const movie = inner(one(root, "moov")); const track = inner(one(movie, "trak")); const t = one(track, "tkhd"); requireValid(t.end - t.start >= 84);
  const trackId = u32(t.start + (b[t.start] === 1 ? 20 : 12), t.end);
  const media = inner(one(track, "mdia")); const hdlr = one(media, "hdlr"); requireValid(hdlr.start + 12 <= hdlr.end && ascii(b, hdlr.start + 8, hdlr.start + 12) === "vide");
  const mdhd = one(media, "mdhd"); const version = b[mdhd.start]; requireValid(version === 0 || version === 1); const timePos = mdhd.start + (version ? 20 : 12); const timescale = u32(timePos, mdhd.end); requireValid(timescale > 0);
  const reported = version ? u64(timePos + 4, mdhd.end) : u32(timePos + 4, mdhd.end);
  const stbl = inner(one(inner(one(media, "minf")), "stbl")); const stsd = one(stbl, "stsd"); requireValid(u32(stsd.start + 4, stsd.end) === 1);
  const [entry] = boxes(stsd.start + 8, stsd.end); requireValid(entry && ["avc1", "avc3"].includes(entry.type) && entry.start + 78 <= entry.end);
  const width = view.getUint16(entry.start + 24), height = view.getUint16(entry.start + 26);
  // Require actual AVC decoder configuration; do not accept a bare brand/header.
  requireValid(boxes(entry.start + 78, entry.end).some(x => x.type === "avcC" && x.end - x.start >= 7));
  let frames = 0, duration = 0, defaultDuration = 0, nextDecode = 0;
  const stts = one(stbl, "stts"); const entries = u32(stts.start + 4, stts.end); requireValid(entries <= 452 && stts.start + 8 + entries * 8 <= stts.end);
  for (let i = 0; i < entries; i++) { const p = stts.start + 8 + i * 8, count = u32(p, stts.end), d = u32(p + 4, stts.end); requireValid(count > 0 && d > 0); frames += count; duration += count * d; requireValid(frames <= 452 && Number.isSafeInteger(duration)); }
  nextDecode = duration;
  const mvex = movie.find(x => x.type === "mvex");
  if (mvex) { const trex = one(inner(mvex), "trex"); requireValid(u32(trex.start + 4, trex.end) === trackId); defaultDuration = u32(trex.start + 12, trex.end); }
  for (const moof of root.filter(x => x.type === "moof")) {
    requireValid(mvex); const frag = inner(one(inner(moof), "traf")); const tfhd = one(frag, "tfhd"); const f = flags(tfhd); requireValid(u32(tfhd.start + 4, tfhd.end) === trackId);
    let p = tfhd.start + 8; if (f & 1) p += 8; if (f & 2) p += 4;
    const fragmentDefault = f & 8 ? u32(p, tfhd.end) : defaultDuration;
    const tfdt = frag.find(x => x.type === "tfdt"); let decode = tfdt ? b[tfdt.start] === 1 ? u64(tfdt.start + 4, tfdt.end) : u32(tfdt.start + 4, tfdt.end) : nextDecode;
    requireValid(decode >= nextDecode);
    const runs = frag.filter(x => x.type === "trun"); requireValid(runs.length > 0);
    for (const run of runs) {
      const rf = flags(run), count = u32(run.start + 4, run.end); requireValid(count > 0 && frames + count <= 452); frames += count;
      let q = run.start + 8 + (rf & 1 ? 4 : 0) + (rf & 4 ? 4 : 0);
      for (let i = 0; i < count; i++) { const d = rf & 0x100 ? u32(q, run.end) : fragmentDefault; requireValid(d > 0); if (rf & 0x100) q += 4; if (rf & 0x200) q += 4; if (rf & 0x400) q += 4; if (rf & 0x800) q += 4; requireValid(q <= run.end); decode += d; requireValid(Number.isSafeInteger(decode)); }
    }
    nextDecode = decode; duration = Math.max(duration, decode);
  }
  return checked("mp4", width, height, Math.max(duration, reported) * 1000 / timescale, frames);
}

export function inspectCompressedVideo(bytes: Uint8Array): VideoKind | null {
  if (bytes.length < 32 || bytes.length > VIDEO_MAX_BYTES) return null;
  try {
    if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return webm(bytes);
    if (ascii(bytes, 4, 8) === "ftyp") return mp4(bytes);
    return null;
  } catch { return null; }
}
