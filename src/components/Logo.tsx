export function Logo({
  inverted = false,
}: {
  compact?: boolean;
  inverted?: boolean;
}) {
  const stroke = inverted ? "#E5A276" : "#181614";
  const textColor = inverted ? "#F5EFE4" : "#181614";
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        fontFamily: "var(--font-serif), Georgia, serif",
        fontSize: "1.02rem",
        fontWeight: 500,
        letterSpacing: "-0.01em",
        color: textColor,
      }}
    >
      <svg
        width="18"
        height="15"
        viewBox="0 0 22 18"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M11 3.5C8.8 2 5.4 1.6 2 2.4V15.4C5.4 14.6 8.8 15 11 16.5C13.2 15 16.6 14.6 20 15.4V2.4C16.6 1.6 13.2 2 11 3.5Z"
          stroke={stroke}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <line
          x1="11"
          y1="3.5"
          x2="11"
          y2="16.5"
          stroke={stroke}
          strokeWidth="1.2"
        />
      </svg>
      <span>Baaki Tu Bata</span>
    </span>
  );
}
