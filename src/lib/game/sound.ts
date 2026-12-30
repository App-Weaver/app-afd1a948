"use client";

let audioCtx: AudioContext | null = null;
let muted = false;

const MUTE_KEY = "bb_sound_muted_v1";

export function isSoundMuted(): boolean {
  if (typeof window === "undefined") return muted;
  try {
    const saved = window.localStorage.getItem(MUTE_KEY);
    if (saved !== null) muted = saved === "1";
  } catch {
    // ignore
  }
  return muted;
}

export function setSoundMuted(next: boolean): void {
  muted = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(MUTE_KEY, next ? "1" : "0");
    } catch {
      // ignore
    }
  }
}

function getCtx(): AudioContext | null {
  if (muted || typeof window === "undefined") return null;
  if (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    // Still allow subtle audio unless muted, just keep it gentle
  }
  try {
    if (!audioCtx) {
      const AudioContextCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextCtor) return null;
      audioCtx = new AudioContextCtor();
    }
    if (audioCtx.state === "suspended") {
      void audioCtx.resume();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(
  freq: number,
  durationMs: number,
  type: OscillatorType = "triangle",
  gainPeak = 0.08,
  delayMs = 0,
) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delayMs / 1000;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationMs / 1000 + 0.02);
}

export function triggerHaptic(pattern: number | number[]): void {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(pattern);
    } catch {
      // ignore
    }
  }
}

export function playSaleSound(streak = 1): void {
  // Ascending pitch shift (+1 to +2 semitones per streak step, clamped)
  const semitoneShift = Math.min(10, Math.max(0, streak - 1));
  const base = 523.25 * Math.pow(2, semitoneShift / 12); // C5 ascending
  playTone(base, 110, "triangle", 0.09, 0);
  playTone(base * 1.25, 160, "sine", 0.08, 65);
  triggerHaptic(12);
}

export function playCardBuySound(): void {
  playTone(392, 95, "triangle", 0.08, 0);
  playTone(587.33, 150, "triangle", 0.08, 55);
  triggerHaptic([10, 25, 12]);
}

export function playCounterSound(): void {
  playTone(440, 110, "sine", 0.06, 0);
  playTone(493.88, 120, "sine", 0.06, 70);
  triggerHaptic(8);
}

export function playWalkawaySound(): void {
  playTone(220, 140, "sawtooth", 0.045, 0);
  playTone(174.61, 180, "triangle", 0.05, 80);
  triggerHaptic(20);
}

export function playOrderSound(): void {
  playTone(329.63, 90, "triangle", 0.07, 0);
  playTone(440, 100, "triangle", 0.07, 60);
  playTone(659.25, 160, "sine", 0.08, 120);
  triggerHaptic([12, 30, 16]);
}

export function playLevelUpSound(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, idx) => playTone(n, 220, "triangle", 0.09, idx * 75));
  triggerHaptic([15, 40, 15, 40, 25]);
}

export function playTapSound(): void {
  playTone(620, 45, "sine", 0.035, 0);
}

/**
 * Compute local YYYY-MM-DD date key using the user's local timezone
 * (never toISOString().slice(0, 10) or UTC midnight).
 */
export function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function msUntilNextLocalMidnight(now = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1, 0);
  return Math.max(1000, next.getTime() - now.getTime());
}
