"use client";

export type KeyGlyph = "mic" | "stop" | "play" | "pause" | "arrow";

export function VermilionKey({
  glyph,
  variant = "book",
  label,
  disabled,
  onClick,
}: {
  glyph: KeyGlyph;
  variant?: "book" | "dial" | "machined";
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  const cls =
    variant === "dial"
      ? "vermilion-key dial-key"
      : variant === "machined"
        ? "vermilion-key machined-key"
        : "vermilion-key";

  return (
    <button
      type="button"
      className={cls}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="glyph" aria-hidden="true">
        {glyph === "mic" ? (
          <svg width="26" height="34" viewBox="0 0 26 34" fill="none">
            <rect x="8" y="1.5" width="10" height="18" rx="5" fill="#fff5ec" />
            <path
              d="M3.5 15.5a9.5 9.5 0 0 0 19 0"
              stroke="#fff5ec"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d="M13 25v6"
              stroke="#fff5ec"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
        ) : glyph === "stop" ? (
          <span className="stop-sq" />
        ) : glyph === "play" ? (
          <svg width="28" height="30" viewBox="0 0 28 30" fill="none">
            <path
              d="M6 3.5L25 15L6 26.5V3.5Z"
              fill="#fff5ec"
              stroke="#fff5ec"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
        ) : glyph === "pause" ? (
          <svg width="24" height="28" viewBox="0 0 24 28" fill="none">
            <rect x="3" y="2" width="6.5" height="24" rx="2" fill="#fff5ec" />
            <rect x="14.5" y="2" width="6.5" height="24" rx="2" fill="#fff5ec" />
          </svg>
        ) : (
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
            <path
              d="M6 14h16M15 7l7 7-7 7"
              stroke="#fff5ec"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </span>
    </button>
  );
}
