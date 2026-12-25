"use client";

import { useRef, useState } from "react";

export function playPaperRipSound() {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate([18, 25, 40]);
    }
    if (typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const duration = 0.32;
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    // Filtered paper-fiber tear burst
    let last = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.sin(Math.PI * Math.min(1, t * 1.15)) * (0.65 + 0.35 * Math.sin(t * 48));
      const white = Math.random() * 2 - 1;
      last = last * 0.45 + white * 0.55;
      data[i] = (white * 0.7 + last * 0.3) * env * 0.22;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1600, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(2900, ctx.currentTime + duration);
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.35, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    src.onended = () => {
      void ctx.close();
    };
  } catch {
    // Ignore audio context errors on locked/silent devices
  }
}

export function TornStub({
  label,
  sublabel,
}: {
  label: string;
  sublabel: string;
}) {
  return (
    <div className="torn-stub" role="note" aria-label={label}>
      <svg
        className="torn-stub-edge"
        viewBox="0 0 360 18"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 18 L0 9 L14 4 L28 11 L43 3 L59 10 L76 5 L92 12 L109 4 L126 11 L143 3 L161 10 L179 4 L196 12 L214 5 L231 11 L249 3 L266 10 L284 4 L301 11 L319 5 L336 12 L352 6 L360 10 L360 18 Z"
          fill="#ebe1ce"
        />
        <path
          d="M0 9 L14 4 L28 11 L43 3 L59 10 L76 5 L92 12 L109 4 L126 11 L143 3 L161 10 L179 4 L196 12 L214 5 L231 11 L249 3 L266 10 L284 4 L301 11 L319 5 L336 12 L352 6 L360 10"
          fill="none"
          stroke="#cbbca3"
          strokeWidth="1.2"
        />
      </svg>
      <div className="torn-stub-body">
        <span className="torn-stub-label">{label}</span>
        <span className="torn-stub-sub">{sublabel}</span>
      </div>
    </div>
  );
}

export function InkWaveform({
  playing,
  progress,
}: {
  playing: boolean;
  progress: number;
}) {
  const bars = [14, 24, 18, 32, 22, 36, 26, 16, 30, 38, 20, 28, 34, 18, 26, 22, 30, 16, 24, 14];
  const activeCount = Math.round(progress * bars.length);

  return (
    <div className="ink-wave-wrap" aria-hidden="true">
      <svg className="ink-wave-rip" viewBox="0 0 320 12" preserveAspectRatio="none">
        <path
          d="M0 6 L16 2 L32 9 L48 3 L64 8 L80 2 L96 9 L112 4 L128 8 L144 3 L160 9 L176 2 L192 8 L208 4 L224 9 L240 3 L256 8 L272 2 L288 9 L304 4 L320 7"
          fill="none"
          stroke="#cbbca3"
          strokeWidth="1.1"
        />
      </svg>
      <div className={playing ? "ink-wave playing" : "ink-wave"}>
        {bars.map((h, i) => {
          const lit = i < activeCount || (playing && i === activeCount);
          return (
            <span
              key={i}
              className={lit ? "ink-bar lit" : "ink-bar"}
              style={{
                height: `${h}px`,
                animationDelay: `${(i % 5) * 90}ms`,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

export function MarginMarks({ filled }: { filled: boolean[] }) {
  return (
    <ul className="margin-marks" aria-label="Story beats covered">
      {filled.map((on, i) => (
        <li key={i} className={on ? "margin-mark on" : "margin-mark"}>
          <span className="margin-pin" />
        </li>
      ))}
    </ul>
  );
}

export function SpineTearCover({
  leftName,
  rightName,
  torn,
  onTear,
}: {
  leftName: string;
  rightName: string;
  torn: boolean;
  onTear: () => void;
}) {
  const [dragPct, setDragPct] = useState(0);
  const startXRef = useRef<number | null>(null);

  function triggerTear() {
    if (torn) return;
    setDragPct(1);
    playPaperRipSound();
    onTear();
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (torn) return;
    startXRef.current = e.clientX;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (torn || startXRef.current === null) return;
    const dx = Math.abs(e.clientX - startXRef.current);
    const pct = Math.min(1, dx / 72);
    setDragPct(pct);
    if (pct >= 0.72) {
      startXRef.current = null;
      triggerTear();
    }
  }

  function onPointerUp() {
    if (torn) return;
    if (startXRef.current !== null && dragPct < 0.72) {
      // Tap or short drag still tears cleanly (< 3 clicks)
      startXRef.current = null;
      triggerTear();
    }
  }

  const shift = torn ? 26 : Math.round(dragPct * 18);

  return (
    <div
      className={torn ? "spine-stage torn" : "spine-stage"}
      role="button"
      tabIndex={0}
      aria-label={torn ? "Book torn in half" : "Tap or drag to tear the book down the spine"}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          triggerTear();
        }
      }}
    >
      <div
        className="book-half book-left"
        style={{ transform: `translateX(${-shift}px) rotate(${torn ? -2.2 : -dragPct * 1.4}deg)` }}
      >
        <p className="book-half-kicker">Odd parts · 1, 3, 5</p>
        <p className="book-half-title">The Speckled</p>
        <p className="book-half-owner">{leftName}&apos;s half</p>
      </div>

      <svg className="spine-perf" viewBox="0 0 18 164" aria-hidden="true">
        <path
          d="M9 0 L13 12 L5 24 L13 36 L6 48 L12 60 L5 72 L13 84 L6 96 L12 108 L5 120 L13 132 L6 144 L12 156 L9 164"
          fill="none"
          stroke="#a63429"
          strokeWidth="1.5"
          strokeDasharray={torn ? "none" : "4 3"}
        />
      </svg>

      <div
        className="book-half book-right"
        style={{
          transform: torn
            ? "translateX(56px) translateY(8px) rotate(5deg)"
            : `translateX(${shift}px) rotate(${dragPct * 1.8}deg)`,
          opacity: torn ? 0.36 : 1,
        }}
      >
        <p className="book-half-kicker">Even parts · 2, 4, 6</p>
        <p className="book-half-title">Band</p>
        <p className="book-half-owner">{rightName}&apos;s half</p>
      </div>
    </div>
  );
}
