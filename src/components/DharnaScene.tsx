type Stage = 1 | 2 | 3;

function Placard({
  x,
  y,
  w,
  rotate,
  text,
}: {
  x: number;
  y: number;
  w: number;
  rotate: number;
  text: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <rect x="0" y="0" width={w} height="34" rx="2" fill="#f6e7c1" stroke="#6b3a28" strokeWidth="1.4" />
      <rect x="3" y="3" width={w - 6} height="28" rx="1" fill="none" stroke="#c45c3e" strokeWidth="0.8" />
      <text
        x={w / 2}
        y="22"
        textAnchor="middle"
        fill="#5c241c"
        fontSize="11"
        fontFamily="Georgia, serif"
        fontWeight="700"
      >
        {text}
      </text>
    </g>
  );
}

function Holmes({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} aria-label="Sherlock Holmes">
      <ellipse cx="28" cy="118" rx="26" ry="6" fill="#000" opacity="0.12" />
      <path d="M14 70c2-18 8-28 16-30 10-2 18 8 20 28l4 42H10l4-40Z" fill="#2c241f" />
      <path d="M18 78c8 6 18 6 26 0" fill="none" stroke="#1a1512" strokeWidth="2" />
      <circle cx="30" cy="32" r="13" fill="#2c241f" />
      <path d="M12 30c4-12 28-14 36-2 2 3-2 5-6 4-8-2-18-2-26 1-4 1-6-1-4-3Z" fill="#3a2c24" />
      <path d="M16 28h30" stroke="#2c241f" strokeWidth="3" />
      <path d="M40 36c8 2 12 8 8 12" fill="none" stroke="#2c241f" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="50" cy="50" r="2.2" fill="#7a3b2e" />
      <path d="M46 78c8 2 12 8 10 14" fill="none" stroke="#2c241f" strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="58" cy="96" rx="7" ry="5" fill="#f4efe6" stroke="#2c241f" strokeWidth="1.2" />
      <path d="M54 92c2-4 6-4 8 0" fill="none" stroke="#cbbba6" strokeWidth="1" />
    </g>
  );
}

function Watson({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} aria-label="Dr Watson">
      <ellipse cx="26" cy="116" rx="24" ry="6" fill="#000" opacity="0.12" />
      <path d="M12 68c3-16 8-24 15-25 9-1 16 8 18 26l3 40H9l3-41Z" fill="#3d342c" />
      <circle cx="27" cy="34" r="12" fill="#3d342c" />
      <path d="M16 28c6-8 18-8 24 0" fill="#2a211c" />
      <rect x="40" y="78" width="18" height="14" rx="2" fill="#6b3a28" stroke="#2c241f" strokeWidth="1.2" />
      <path d="M45 78v-4h8v4" fill="none" stroke="#2c241f" strokeWidth="1.2" />
    </g>
  );
}

function Helen({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} aria-label="Helen Stoner">
      <ellipse cx="24" cy="116" rx="22" ry="6" fill="#000" opacity="0.12" />
      <path d="M10 72c4-14 8-22 15-22 8 0 14 8 16 22l6 38H6l4-38Z" fill="#4a3830" />
      <circle cx="25" cy="36" r="11" fill="#4a3830" />
      <path d="M12 34c2-16 24-18 28-2 1 8-2 16-6 18-2-8-4-12-8-12s-7 5-8 12c-5-3-7-9-6-16Z" fill="#2c241f" opacity="0.9" />
      <path d="M14 48c6 10 16 10 22 0" fill="#2c241f" opacity="0.35" />
    </g>
  );
}

function Roylott({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} aria-label="Dr Roylott">
      <ellipse cx="34" cy="124" rx="32" ry="7" fill="#000" opacity="0.14" />
      <path d="M10 74c4-22 12-34 24-34 14 0 22 14 26 34l6 44H6l4-44Z" fill="#241c18" />
      <circle cx="34" cy="32" r="15" fill="#241c18" />
      <path d="M18 24c8-6 24-6 32 2" stroke="#1a1512" strokeWidth="4" />
      <path d="M58 58c10 8 8 28-2 40" fill="none" stroke="#5c4e43" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M52 96c6 2 10-2 12-8" fill="none" stroke="#5c4e43" strokeWidth="3.2" strokeLinecap="round" />
    </g>
  );
}

export function DharnaScene({
  stage,
  placards,
}: {
  stage: Stage;
  placards: string[];
}) {
  const showWatson = stage >= 2;
  const showHelen = stage >= 2;
  const showVillain = stage >= 3;
  const shown = stage === 1 ? placards.slice(0, 1) : stage === 2 ? placards.slice(0, 3) : placards;

  return (
    <svg
      className="dharna-scene"
      viewBox="0 0 390 280"
      role="img"
      aria-label={`Dharna stage ${stage}`}
    >
      <rect width="390" height="280" fill="#e7c98a" />
      <path d="M0 168h390v112H0Z" fill="#d7b56e" />
      <path d="M28 78 L195 28 L362 78 L340 92 L195 50 L50 92 Z" fill="#c4533a" />
      <path d="M50 92 L195 50 L340 92 L340 176 L50 176 Z" fill="#f3e0b5" />
      <path d="M50 92 L195 50 L340 92" fill="none" stroke="#8d3b2c" strokeWidth="2" />
      <path d="M70 176 V210 M320 176 V210" stroke="#6b3a28" strokeWidth="3" />
      <ellipse cx="196" cy="214" rx="120" ry="16" fill="#c9a15a" />
      <rect x="78" y="196" width="230" height="22" rx="8" fill="#efe2c4" stroke="#8d6a3a" strokeWidth="1.2" />

      <g transform="translate(18 150)">
        <circle cx="10" cy="10" r="7" fill="#e07a2f" />
        <circle cx="22" cy="16" r="6" fill="#d4a017" />
        <circle cx="8" cy="22" r="5" fill="#c4533a" />
      </g>
      <g transform="translate(348 156)">
        <circle cx="10" cy="10" r="7" fill="#e07a2f" />
        <circle cx="20" cy="18" r="5.5" fill="#d4a017" />
      </g>

      <g transform="translate(332 188)">
        <path d="M0 18 L18 8 L18 28 Z" fill="#2c241f" />
        <rect x="16" y="6" width="10" height="24" rx="2" fill="#3d342c" />
        <path d="M28 10c8 4 8 16 0 20" fill="none" stroke="#2c241f" strokeWidth="1.6" />
      </g>

      <Holmes x={showWatson ? 46 : 150} y={78} />
      {showWatson ? <Watson x={128} y={82} /> : null}
      {showHelen ? <Helen x={206} y={82} /> : null}
      {showVillain ? <Roylott x={268} y={70} /> : null}

      {shown[0] ? <Placard x={18} y={214} w={168} rotate={-4} text={shown[0]} /> : null}
      {shown[1] ? <Placard x={196} y={210} w={176} rotate={3} text={shown[1]} /> : null}
      {shown[2] ? <Placard x={28} y={246} w={160} rotate={2} text={shown[2]} /> : null}
      {shown[3] ? <Placard x={198} y={246} w={168} rotate={-3} text={shown[3]} /> : null}
    </svg>
  );
}
