/**
 * Launch sound for the opening screen. If a real recording is placed at `public/sounds/launch.mp3` it is played; otherwise a short
 * synthesized whoosh is used (generated in the browser, no file needed). Browsers only allow sound after the person touches the page.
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

function synthesizeLaunch(): void {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  const ctx = new Ctx();
  const start = ctx.currentTime + 0.02;
  const length = 1.3;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, start);
  master.gain.exponentialRampToValueAtTime(0.5, start + 0.12);
  master.gain.exponentialRampToValueAtTime(0.0001, start + length);
  master.connect(ctx.destination);

  // Noise burst that sweeps upward: the rocket whoosh.
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * length), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 0.9;
  filter.frequency.setValueAtTime(260, start);
  filter.frequency.exponentialRampToValueAtTime(3600, start + length);
  noise.connect(filter);
  filter.connect(master);
  noise.start(start);
  noise.stop(start + length);

  // Low rumble underneath.
  const rumble = ctx.createOscillator();
  rumble.type = "sawtooth";
  rumble.frequency.setValueAtTime(70, start);
  rumble.frequency.exponentialRampToValueAtTime(220, start + length);
  const rumbleGain = ctx.createGain();
  rumbleGain.gain.value = 0.18;
  rumble.connect(rumbleGain);
  rumbleGain.connect(master);
  rumble.start(start);
  rumble.stop(start + length);

  window.setTimeout(() => void ctx.close(), (length + 0.4) * 1000);
}

/** Plays once if the person has not switched sound off. Never throws. */
export function playLaunch(): void {
  if (!isSoundOn()) return;
  try {
    const audio = new Audio("/sounds/launch.mp3");
    audio.volume = 0.7;
    audio.addEventListener("error", () => { try { synthesizeLaunch(); } catch { /* no audio available */ } }, { once: true });
    void audio.play().catch(() => { try { synthesizeLaunch(); } catch { /* blocked or unsupported */ } });
  } catch {
    try { synthesizeLaunch(); } catch { /* ignore */ }
  }
}
