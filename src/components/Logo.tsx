export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="btb-logo" aria-label="Baaki Tu Bata">
      <svg
        width={compact ? 36 : 44}
        height={compact ? 26 : 32}
        viewBox="0 0 44 32"
        fill="none"
        aria-hidden="true"
      >
        {/* Left speech bubble shaped like left facing page */}
        <path
          d="M3 5.5C3 4.12 4.12 3 5.5 3H19C20.66 3 22 4.34 22 6V24.5C20.5 23.4 18.6 22.8 16.5 22.8H9.2L4.2 27.5V22.8H5.5C4.12 22.8 3 21.68 3 20.3V5.5Z"
          fill="#fbf8f1"
          stroke="#1a1714"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Right speech bubble shaped like right facing page */}
        <path
          d="M41 5.5C41 4.12 39.88 3 38.5 3H25C23.34 3 22 4.34 22 6V24.5C23.5 23.4 25.4 22.8 27.5 22.8H34.8L39.8 27.5V22.8H38.5C39.88 22.8 41 21.68 41 20.3V5.5Z"
          fill="#c92a1f"
          stroke="#1a1714"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Subtle ink lines on left page */}
        <line x1="7.5" y1="9.5" x2="17" y2="9.5" stroke="#1a1714" strokeWidth="1.3" strokeLinecap="round" />
        <line x1="7.5" y1="14" x2="15" y2="14" stroke="#1a1714" strokeWidth="1.3" strokeLinecap="round" />
        {/* Voice wave bars on right page */}
        <line x1="27.5" y1="11" x2="27.5" y2="15" stroke="#fff8f2" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="31.5" y1="8.5" x2="31.5" y2="17.5" stroke="#fff8f2" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="35.5" y1="11" x2="35.5" y2="15" stroke="#fff8f2" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <span className="btb-logo-wordmark">Baaki Tu Bata</span>
    </span>
  );
}
