let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => { });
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
    ctx.resume().catch(() => { });
  }
  return true;
}

/**
 * Distinct, loud multi-tone chime for incoming new orders.
 */
export function playNewOrderChime(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => { });
  }
  if (ctx.state !== "running") return;

  const now = ctx.currentTime;
  // Bright, loud two-burst ascending chime (D5 -> F#5 -> A5 -> D6, repeated)
  const pattern = [
    { freq: 587.33, offset: 0.0, dur: 0.22 },
    { freq: 739.99, offset: 0.12, dur: 0.22 },
    { freq: 880.0, offset: 0.24, dur: 0.24 },
    { freq: 1174.66, offset: 0.36, dur: 0.42 },
    { freq: 880.0, offset: 0.65, dur: 0.2 },
    { freq: 1174.66, offset: 0.78, dur: 0.5 },
  ];

  pattern.forEach(({ freq, offset, dur }) => {
    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now + offset);
    harmonic.type = "sine";
    harmonic.frequency.setValueAtTime(freq * 2, now + offset);

    gain.gain.setValueAtTime(0.001, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.75, now + offset + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);

    osc.connect(gain);
    harmonic.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now + offset);
    harmonic.start(now + offset);
    osc.stop(now + offset + dur + 0.02);
    harmonic.stop(now + offset + dur + 0.02);
  });
}

/**
 * Distinct descending two-tone alert for cancelled orders.
 */
export function playCancelAlertSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => { });
  }
  if (ctx.state !== "running") return;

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

/**
 * Request browser Notification API permission if not yet granted or denied.
 */
export function requestAdminNotificationPermission(): void {
  if (typeof window === "undefined" || typeof Notification === "undefined") return;
  if (Notification.permission === "default") {
    Notification.requestPermission().catch(() => { });
  }
}

/**
 * Show a native browser desktop notification for admin order events.
 */
export function showAdminDesktopNotification(
  title: string,
  body: string,
  tag?: string
): void {
  if (typeof window === "undefined" || typeof Notification === "undefined") return;
  if (Notification.permission !== "granted") return;
  try {
    const notification = new Notification(title, {
      body,
      tag,
      icon: "/favicon.ico",
    });
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
  } catch {
    // Ignore environments where Notification constructor is restricted
  }
}
