/**
 * Rocket launch sound for the opening screen, synthesized in the browser (no audio file to download).
 * Browsers usually allow sound only after the person touches the page; tryAutoplayLaunch() tries anyway and reports back.
 * The on/off choice is a per-device convenience kept in localStorage (every access is wrapped: it can throw or be empty).
 */
const KEY = "rocket_sound";

export function isSoundOn(): boolean {
  try {
    return window.localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSoundOn(on: boolean): void {
  try {
    window.localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* storage unavailable: the choice just lasts until reload */
  }
}

function noiseBuffer(ctx: AudioContext, seconds: number, brown = false): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i += 1) {
    const white = Math.random() * 2 - 1;
    // Brown noise (integrated white noise) gives the deep engine roar; white noise gives the hiss and whoosh.
    last = brown ? (last + 0.02 * white) / 1.02 : white;
    data[i] = brown ? last * 3.5 : white;
  }
  return buffer;
}

/**
 * Rocket launch, about 3 seconds, made in the browser (no file):
 * an ignition thump, a deep roar that builds, a hiss that rises in pitch as it climbs, and a whistle that falls away
 * as it flies off (Doppler), then everything fades.
 */
function synthesizeLaunch(ctx: AudioContext): void {
  const t = ctx.currentTime + 0.03;
  const length = 3.2;

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, t);
  master.gain.exponentialRampToValueAtTime(0.9, t + 0.08);
  master.gain.setValueAtTime(0.9, t + 1.6);
  master.gain.exponentialRampToValueAtTime(0.0001, t + length);
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp);
  comp.connect(ctx.destination);

  // Ignition thump.
  const thump = ctx.createOscillator();
  thump.type = "sine";
  thump.frequency.setValueAtTime(140, t);
  thump.frequency.exponentialRampToValueAtTime(38, t + 0.35);
  const thumpGain = ctx.createGain();
  thumpGain.gain.setValueAtTime(0.9, t);
  thumpGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
  thump.connect(thumpGain).connect(master);
  thump.start(t);
  thump.stop(t + 0.5);

  // Deep roar that swells.
  const roar = ctx.createBufferSource();
  roar.buffer = noiseBuffer(ctx, length, true);
  const roarFilter = ctx.createBiquadFilter();
  roarFilter.type = "lowpass";
  roarFilter.frequency.setValueAtTime(180, t);
  roarFilter.frequency.exponentialRampToValueAtTime(900, t + 1.4);
  roarFilter.frequency.exponentialRampToValueAtTime(260, t + length);
  const roarGain = ctx.createGain();
  roarGain.gain.setValueAtTime(0.0001, t);
  roarGain.gain.exponentialRampToValueAtTime(0.85, t + 0.6);
  roarGain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  roar.connect(roarFilter).connect(roarGain).connect(master);
  roar.start(t);
  roar.stop(t + length);

  // Hiss / whoosh that climbs.
  const hiss = ctx.createBufferSource();
  hiss.buffer = noiseBuffer(ctx, length);
  const hissFilter = ctx.createBiquadFilter();
  hissFilter.type = "bandpass";
  hissFilter.Q.value = 0.8;
  hissFilter.frequency.setValueAtTime(400, t);
  hissFilter.frequency.exponentialRampToValueAtTime(4200, t + 1.5);
  hissFilter.frequency.exponentialRampToValueAtTime(1200, t + length);
  const hissGain = ctx.createGain();
  hissGain.gain.setValueAtTime(0.0001, t);
  hissGain.gain.exponentialRampToValueAtTime(0.35, t + 0.9);
  hissGain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  hiss.connect(hissFilter).connect(hissGain).connect(master);
  hiss.start(t);
  hiss.stop(t + length);

  // Whistle that rises on take-off, then drops as it flies away.
  const whistle = ctx.createOscillator();
  whistle.type = "triangle";
  whistle.frequency.setValueAtTime(300, t + 0.4);
  whistle.frequency.exponentialRampToValueAtTime(1500, t + 1.5);
  whistle.frequency.exponentialRampToValueAtTime(500, t + length);
  const whistleGain = ctx.createGain();
  whistleGain.gain.setValueAtTime(0.0001, t);
  whistleGain.gain.exponentialRampToValueAtTime(0.06, t + 1.2);
  whistleGain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  whistle.connect(whistleGain).connect(master);
  whistle.start(t + 0.4);
  whistle.stop(t + length);

  window.setTimeout(() => { if (ctx.state !== "closed") void ctx.close().catch(() => {}); }, (length + 0.5) * 1000);
}

function audioContext(): AudioContext | null {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return Ctx ? new Ctx() : null;
}

/**
 * Tries to play without a touch first. Browsers allow that only for sites the person already uses often; otherwise the
 * context stays suspended and this resolves false. The splash supports aborting playback when dismissed.
 */
export async function tryAutoplayLaunch(signal?: AbortSignal): Promise<boolean> {
  if (!isSoundOn() || signal?.aborted) return true;
  try {
    const ctx = audioContext();
    if (!ctx) return true;
    const stop = () => {
      if (ctx.state !== "closed") void ctx.close().catch(() => {});
    };
    signal?.addEventListener("abort", stop, { once: true });
    if (ctx.state !== "running") await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 150))]);
    if (ctx.state !== "running" || signal?.aborted) {
      stop();
      signal?.removeEventListener("abort", stop);
      return false;
    }
    synthesizeLaunch(ctx);
    return true;
  } catch {
    return true;
  }
}

/** Plays once if the person has not switched sound off (call it from a touch or click, so the browser allows it). Never throws. */
export function playLaunch(): void {
  if (!isSoundOn()) return;
  try {
    const ctx = audioContext();
    if (!ctx) return;
    void ctx.resume();
    synthesizeLaunch(ctx);
  } catch {
    /* no audio available */
  }
}
