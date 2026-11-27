let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Unlock Web Audio on user interaction so background polling alerts can play safely.
 */
export function unlockAdminAudio(): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
  return true;
}

/**
 * Pleasant ascending two-tone chime for incoming new orders.
 */
export function playNewOrderChime(): void {
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== "running") return;

  const now = ctx.currentTime;
  const notes = [587.33, 880]; // D5 -> A5
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now + idx * 0.14);
    gain.gain.setValueAtTime(0.001, now + idx * 0.14);
    gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.14 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.14);
    osc.stop(now + idx * 0.14 + 0.36);
  });
}

/**
 * Distinct descending two-tone alert for cancelled orders.
 */
export function playCancelAlertSound(): void {
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== "running") return;

  const now = ctx.currentTime;
  const notes = [440, 293.66]; // A4 -> D4
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now + idx * 0.18);
    gain.gain.setValueAtTime(0.001, now + idx * 0.18);
    gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.18 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.18 + 0.32);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.18);
    osc.stop(now + idx * 0.18 + 0.34);
  });
}
