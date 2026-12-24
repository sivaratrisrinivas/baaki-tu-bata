export function Logo() {
  return (
    <svg
      className="logo"
      viewBox="0 0 168 72"
      role="img"
      aria-label="Baaki Tu Bata"
    >
      <path
        d="M84 14C70 6 46 4 18 8c-4 1-6 4-6 8v36c0 4 3 7 7 6 22-3 44-1 65 8V14Z"
        fill="#fbf6ee"
        stroke="#3c2a22"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M84 14c14-8 38-10 66-6 4 1 6 4 6 8v36c0 4-3 7-7 6-22-3-44-1-65 8V14Z"
        fill="#f7efe3"
        stroke="#3c2a22"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M84 14v52" stroke="#3c2a22" strokeWidth="1.4" />
      <path
        d="M28 58c-2 6-8 9-14 10 7 1 14-2 18-8"
        fill="#fbf6ee"
        stroke="#3c2a22"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M140 58c2 6 8 9 14 10-7 1-14-2-18-8"
        fill="#f7efe3"
        stroke="#3c2a22"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <text
        x="48"
        y="40"
        textAnchor="middle"
        fill="#3c2a22"
        fontFamily="var(--font-literata), Literata, serif"
        fontSize="15"
      >
        Baaki
      </text>
      <text
        x="120"
        y="40"
        textAnchor="middle"
        fill="#3c2a22"
        fontFamily="var(--font-literata), Literata, serif"
        fontSize="15"
      >
        Tu Bata
      </text>
    </svg>
  );
}
