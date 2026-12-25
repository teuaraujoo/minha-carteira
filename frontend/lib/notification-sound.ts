"use client";

let sharedAudioContext: AudioContext | null = null;
let unlockAttached = false;

function resolveAudioContextConstructor(): (typeof AudioContext) | null {
  if (typeof window === "undefined") return null;
  const win = window as Window & { webkitAudioContext?: typeof AudioContext };
  return window.AudioContext ?? win.webkitAudioContext ?? null;
}

function getOrCreateAudioContext(): AudioContext | null {
  if (sharedAudioContext) return sharedAudioContext;
  const AudioCtx = resolveAudioContextConstructor();
  if (!AudioCtx) return null;
  try {
    sharedAudioContext = new AudioCtx();
    return sharedAudioContext;
  } catch {
    return null;
  }
}

/** Desbloqueia o AudioContext após a primeira interação do usuário na página. */
export function registerNotificationSoundUnlock(): () => void {
  if (typeof window === "undefined" || unlockAttached) {
    return () => {};
  }
  unlockAttached = true;

  const unlock = () => {
    const ctx = getOrCreateAudioContext();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
    unlockAttached = false;
  };

  window.addEventListener("pointerdown", unlock, { passive: true, once: true });
  window.addEventListener("keydown", unlock, { passive: true, once: true });

  return () => {
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
    unlockAttached = false;
  };
}

/** Reproduz um toque suave de duas notas via Web Audio API. */
export async function playNotificationSound(): Promise<void> {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    if (ctx.state !== "running") return;

    const now = ctx.currentTime;
    const notes: Array<{ frequency: number; startOffset: number; duration: number }> = [
      { frequency: 880, startOffset: 0, duration: 0.14 },
      { frequency: 1174.66, startOffset: 0.09, duration: 0.22 },
    ];

    for (const note of notes) {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + note.startOffset;
      const end = start + note.duration;

      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(note.frequency, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.08, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      oscillator.connect(gain);
      gain.connect(ctx.destination);

      oscillator.start(start);
      oscillator.stop(end + 0.01);
    }
  } catch {
    // Ignora silenciosamente caso o navegador bloqueie reprodução sem gesto prévio.
  }
}
