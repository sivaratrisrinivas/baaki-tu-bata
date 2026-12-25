"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { VermilionKey, type KeyGlyph } from "./PhysicalKey";

const TICK_COUNT = 60;
const TICK_RADIUS = 104;

function deterministicLevel(k: number) {
  return 0.5 + 0.5 * Math.sin(k * 1.7) * Math.cos(k * 0.6);
}

export function formatDialTime(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  return m + ":" + String(s % 60).padStart(2, "0");
}

export function VoiceDial({
  eyebrow,
  heading,
  timeText,
  recording = false,
  checking = false,
  progress = 0,
  liveStream = null,
  beats = null,
  keyGlyph,
  keyVariant = "dial",
  keyLabel,
  keyDisabled = false,
  onKeyPress,
  note = "",
  footer = null,
}: {
  eyebrow: string;
  heading: string;
  timeText: string;
  recording?: boolean;
  checking?: boolean;
  /** 0..1 sweep for playback, or ignored when recording uses elapsed/live */
  progress?: number;
  liveStream?: MediaStream | null;
  beats?: boolean[] | null;
  keyGlyph: KeyGlyph;
  keyVariant?: "dial" | "machined";
  keyLabel: string;
  keyDisabled?: boolean;
  onKeyPress: () => void;
  note?: string;
  footer?: ReactNode;
}) {
  const [liveLevels, setLiveLevels] = useState<number[] | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!recording || !liveStream || typeof window === "undefined") {
      setLiveLevels(null);
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(liveStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      const bins = new Uint8Array(analyser.frequencyBinCount);

      const pump = () => {
        analyser.getByteFrequencyData(bins);
        const next: number[] = new Array(TICK_COUNT);
        for (let k = 0; k < TICK_COUNT; k++) {
          const binIdx = Math.floor((k / TICK_COUNT) * Math.min(bins.length, 48));
          const v = (bins[binIdx] ?? 0) / 255;
          next[k] = Math.min(1, 0.18 + v * 1.15);
        }
        setLiveLevels(next);
        rafRef.current = window.requestAnimationFrame(pump);
      };
      rafRef.current = window.requestAnimationFrame(pump);
    } catch {
      setLiveLevels(null);
    }

    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      if (ctx && ctx.state !== "closed") {
        void ctx.close().catch(() => {});
      }
    };
  }, [recording, liveStream]);

  const baseLevels = useMemo(
    () => Array.from({ length: TICK_COUNT }, (_, k) => deterministicLevel(k)),
    [],
  );

  // Calibrated arc: starts at 7 o'clock (k=35) and sweeps clockwise across top to 5 o'clock.
  // For an ambient resting dial (progress === 0 && !recording), keep a subtle signature Nagra arc
  // matching screen-2-voice.png when recording/active.
  const litCount = recording
    ? Math.max(12, Math.round(Math.min(1, progress) * 44) + 12)
    : checking
      ? 48
      : Math.round(Math.max(0, Math.min(1, progress)) * TICK_COUNT);

  const ticks = useMemo(() => {
    const startIdx = 42; // 7 o'clock clockwise through 12 o'clock
    return Array.from({ length: TICK_COUNT }, (_, k) => {
      const ang = (k / TICK_COUNT) * 360;
      const lv = liveLevels ? liveLevels[k] : baseLevels[k];
      const len = 6 + Math.round(lv * 12);
      const offsetFromStart = (k - startIdx + TICK_COUNT) % TICK_COUNT;
      const isOn =
        litCount > 0 ? offsetFromStart < litCount : k >= 42 || k <= 8;
      const isHot =
        isOn &&
        ((recording && liveLevels && lv > 0.78) ||
          (!liveLevels && k >= 6 && k <= 8 && (recording || litCount === 0)));

      return { k, ang, len, isOn, isHot };
    });
  }, [baseLevels, liveLevels, litCount, recording]);

  return (
    <div className="stage-frame">
      <main className="stage-surface dial-surface">
        <header className="dial-header">
          <p className="dial-top">{eyebrow}</p>
          <h1 className="dial-who">{heading}</h1>
        </header>

        <div className="dial-housing" aria-label={eyebrow + " dial"}>
          <div className="dial-chamfer" />
          <div className="dial-face">
            <div className="dial-ticks" aria-hidden="true">
              {ticks.map((t) => (
                <i
                  key={t.k}
                  className={t.isHot ? "hot" : t.isOn ? "on" : undefined}
                  style={{
                    height: t.len + "px",
                    transform: `rotate(${t.ang}deg) translateY(-${TICK_RADIUS}px)`,
                  }}
                />
              ))}
            </div>
            <div className="dial-time">{timeText}</div>
            {recording ? (
              <div className="dial-rec">
                <b />
                REC
              </div>
            ) : checking ? (
              <div className="dial-rec" style={{ color: "#e3b85b" }}>
                CHECKING
              </div>
            ) : null}
          </div>
        </div>

        <div className="dial-controls">
          {beats ? (
            <div className="beat-ticks" aria-label="Story beats">
              {beats.map((passed, idx) => (
                <span
                  key={idx}
                  className={passed ? "beat-tick lit" : "beat-tick missed"}
                />
              ))}
            </div>
          ) : null}

          {note ? (
            <p className="dial-nudge" role="status">
              {note}
            </p>
          ) : null}

          <VermilionKey
            glyph={keyGlyph}
            variant={keyVariant}
            label={keyLabel}
            disabled={keyDisabled}
            onClick={onKeyPress}
          />
          <p className="dial-lbl">{keyLabel}</p>
        </div>

        <footer className="dial-foot">{footer}</footer>
      </main>
    </div>
  );
}
