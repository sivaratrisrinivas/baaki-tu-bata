"use client";

/**
 * Second Nature tactile-feel tuning & procedural Web Audio engine.
 * Pattern names & tuning-file discipline from Sunil Pai's Second Nature
 * (https://secondnature.sunilpai.dev / github.com/threepointone/second-nature).
 */
export const SN_TUNING = {
  // Impact: Hit stop
  hitstopEnabled: true,
  hitstopMs: 64,

  // Impact: Knockback and recoil
  recoilEnabled: true,
  recoilPx: 2.5,
  recoilDurationMs: 140,

  // Animation: Follow-through (verdict proof-leaf stagger)
  staggerStepMs: 55,

  // Sound: A sound for every verb + Small random changes
  soundEnabled: true,
  pitchVariancePct: 0.04,

  // Sound: Meaningful vibration
  hapticEnabled: true,

  // Splash timing (strictly < 1s so core objective stays < 5s)
  splashHoldMs: 620,
  splashFadeMs: 280,
} as const;

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined" || !SN_TUNING.soundEnabled) return null;
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === "suspended") {
      void audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function jitter(base: number): number {
  const delta = (Math.random() * 2 - 1) * SN_TUNING.pitchVariancePct;
  return base * (1 + delta);
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

export function haptic(pattern: number | number[] = 10): void {
  if (!SN_TUNING.hapticEnabled || typeof navigator === "undefined" || prefersReducedMotion()) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Graceful no-op on unsupported browsers
  }
}

/** Crisp paper/ink detent click — language toggle, dock tap, play/pause */
export function playClick(): void {
  haptic(8);
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(jitter(980), now);
    osc.frequency.exponentialRampToValueAtTime(jitter(320), now + 0.024);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.032);
  } catch {
    // Muted gracefully if blocked
  }
}

/** Low resonant wooden/wax-seal thud — slamming Abaddham */
export function playStampThud(): void {
  haptic([16, 24, 10]);
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = "sine";
    body.frequency.setValueAtTime(jitter(142), now);
    body.frequency.exponentialRampToValueAtTime(52, now + 0.11);
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(0.18, now + 0.005);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    body.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    body.start(now);
    body.stop(now + 0.14);

    const snap = ctx.createOscillator();
    const snapGain = ctx.createGain();
    snap.type = "triangle";
    snap.frequency.setValueAtTime(jitter(520), now);
    snap.frequency.exponentialRampToValueAtTime(160, now + 0.03);
    snapGain.gain.setValueAtTime(0.0001, now);
    snapGain.gain.linearRampToValueAtTime(0.07, now + 0.002);
    snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
    snap.connect(snapGain);
    snapGain.connect(ctx.destination);
    snap.start(now);
    snap.stop(now + 0.04);
  } catch {
    // Muted gracefully
  }
}

/** Verdict reveal sound — soft harmonic chime for Honest, dry gavel tap for Caught */
export function playVerdict(kind: "caught" | "honest" | "neutral"): void {
  haptic(kind === "caught" ? [12, 30, 12] : 10);
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    if (kind === "honest") {
      [523.25, 783.99].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.055;
        osc.type = "sine";
        osc.frequency.setValueAtTime(jitter(freq), start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.065, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.3);
      });
    } else if (kind === "caught") {
      [0, 0.085].forEach((offset, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + offset;
        osc.type = "triangle";
        osc.frequency.setValueAtTime(jitter(idx === 0 ? 290 : 215), start);
        osc.frequency.exponentialRampToValueAtTime(88, start + 0.055);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(idx === 0 ? 0.11 : 0.14, start + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.07);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.08);
      });
    } else {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(jitter(440), now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.22);
    }
  } catch {
    // Muted gracefully
  }
}

/** Soft page brush when requesting a fresh Dharna line */
export function playFreshFlip(): void {
  haptic(6);
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(jitter(360), now);
    osc.frequency.exponentialRampToValueAtTime(jitter(640), now + 0.065);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.04, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  } catch {
    // Muted gracefully
  }
}
