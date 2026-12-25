"use client";

export function ShojiSplitDoor({
  leftName,
  rightName,
  open,
  onToggle,
}: {
  leftName: string;
  rightName: string;
  open: boolean;
  onToggle: () => void;
}) {
  function handleTap() {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate?.(15);
    }
    onToggle();
  }

  return (
    <button
      type="button"
      className={open ? "shoji-door open" : "shoji-door"}
      onClick={handleTap}
      aria-pressed={open}
      aria-label={open ? "Shoji room open" : "Slide open the shoji screen"}
    >
      <div className="shoji-door-glow" aria-hidden="true">
        <span className="shoji-door-seam-label">{open ? "Room open" : ""}</span>
      </div>
      <div className="shoji-panel left">
        <span className="shoji-panel-name">{leftName}</span>
        <span className="shoji-panel-half">Odd</span>
      </div>
      <div className="shoji-panel right">
        <span className="shoji-panel-name">{rightName}</span>
        <span className="shoji-panel-half">Even</span>
      </div>
      <span className="shoji-gold-crack" aria-hidden="true" />
    </button>
  );
}

export function ShojiDivider({ label }: { label: string }) {
  return (
    <div className="shoji-divider" role="note" aria-label={label}>
      <p className="shoji-divider-label">{label}</p>
    </div>
  );
}

const SEAM_SEGMENTS = [
  "M 4 14 Q 30 9 58 14",
  "M 62 14 Q 90 19 118 13",
  "M 122 13 Q 150 8 178 15",
  "M 182 15 Q 210 20 238 13",
  "M 242 13 Q 270 9 296 14",
];

export function KintsugiSeam({ filled }: { filled: boolean[] }) {
  const count = filled.filter(Boolean).length;
  return (
    <div className="kintsugi-seam" role="status" aria-label={String(count) + " of 5 beats sealed in gold"}>
      <svg className="kintsugi-svg" viewBox="0 0 300 28" aria-hidden="true">
        <defs>
          <linearGradient id="kintsugiGoldGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#c6973f" />
            <stop offset="50%" stopColor="#e6c26e" />
            <stop offset="100%" stopColor="#c6973f" />
          </linearGradient>
        </defs>
        {SEAM_SEGMENTS.map((d, i) => (
          <path key={i} d={d} className={filled[i] ? "kintsugi-crack sealed" : "kintsugi-crack"} />
        ))}
      </svg>
    </div>
  );
}

export function ShojiPresence({
  playing,
  children,
}: {
  playing: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={playing ? "shoji-presence playing" : "shoji-presence"}>
      <div className="shoji-presence-glow" aria-hidden="true" />
      <svg className="shoji-presence-shadow" viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="40" r="20" fill="#1e1a16" />
        <path d="M24 118 C28 76 42 64 60 64 C78 64 92 76 96 118 Z" fill="#1e1a16" />
      </svg>
      <div className="shoji-presence-lattice" aria-hidden="true" />
      <div className="shoji-presence-controls">{children}</div>
    </div>
  );
}

export function KintsugiStepBar({ step }: { step: 1 | 2 | 3 | 4 }) {
  return (
    <div className="kintsugi-steps" aria-label={"Step " + String(step) + " of 4"}>
      {([1, 2, 3, 4] as const).map((n) => (
        <span key={n} className={n <= step ? "kintsugi-step on" : "kintsugi-step"} />
      ))}
    </div>
  );
}
