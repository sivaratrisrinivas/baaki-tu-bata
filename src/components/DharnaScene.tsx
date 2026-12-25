type Stage = 1 | 2 | 3;

function CardboardPlacard({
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
      {/* Wooden stick */}
      <line x1={w / 2} y1="30" x2={w / 2} y2="48" stroke="#6b4423" strokeWidth="2.4" strokeLinecap="round" />
      {/* Cardboard */}
      <rect x="0" y="0" width={w} height="31" rx="2" fill="#efe0bc" stroke="#5b3a22" strokeWidth="1.3" />
      <rect x="3" y="3" width={w - 6} height="25" rx="1" fill="none" stroke="#a63429" strokeWidth="0.7" strokeDasharray="3 2" />
      <text
        x={w / 2}
        y="20"
        textAnchor="middle"
        fill="#2b1812"
        fontSize="10.5"
        fontFamily="Georgia, serif"
        fontWeight="700"
      >
        {text}
      </text>
    </g>
  );
}

function HolmesInk({ x, y, coldTea }: { x: number; y: number; coldTea: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`} aria-label="Sherlock Holmes">
      <ellipse cx="28" cy="112" rx="24" ry="5" fill="#1c1917" opacity="0.12" />
      {/* Coat & seated ink silhouette */}
      <path d="M14 66c2-18 8-26 16-28 10-2 17 8 19 26l4 42H10l4-40Z" fill="#1c1917" />
      <path d="M18 74c8 5 17 5 24 0" fill="none" stroke="#f7f3ea" strokeWidth="1.1" opacity="0.35" />
      <circle cx="30" cy="30" r="12" fill="#1c1917" />
      {/* Deerstalker */}
      <path d="M13 28c4-11 26-13 34-2 2 3-2 5-6 4-8-2-17-2-24 1-4 1-6-1-4-3Z" fill="#2c241f" />
      <path d="M16 26h28" stroke="#1c1917" strokeWidth="2.8" />
      {/* Pipe */}
      <path d="M39 34c8 2 11 7 8 11" fill="none" stroke="#1c1917" strokeWidth="2" strokeLinecap="round" />
      <circle cx="48" cy="46" r="2.1" fill="#a63429" />
      {/* Cold teacup beside him */}
      <ellipse cx="58" cy="102" rx="7" ry="4.5" fill="#f7f3ea" stroke="#1c1917" strokeWidth="1.3" />
      <path d="M65 101c3 0 3 4 0 4" fill="none" stroke="#1c1917" strokeWidth="1.2" />
      {coldTea ? (
        <path
          d="M55 94c1-3 3-3 4-6 M60 95c1-2 2-3 3-5"
          fill="none"
          stroke="#9c8d7a"
          strokeWidth="1"
          strokeDasharray="2 3"
        />
      ) : null}
    </g>
  );
}

function WatsonInk({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} aria-label="Dr Watson">
      <ellipse cx="26" cy="112" rx="22" ry="5" fill="#1c1917" opacity="0.12" />
      <path d="M12 64c3-16 8-24 15-25 9-1 15 8 17 25l3 42H9l3-42Z" fill="#322a24" />
      <circle cx="27" cy="32" r="11.5" fill="#322a24" />
      <path d="M16 26c6-8 17-8 23 0" fill="#1c1917" />
      {/* Medical bag */}
      <rect x="40" y="76" width="18" height="14" rx="2" fill="#8b5e34" stroke="#1c1917" strokeWidth="1.2" />
      <path d="M45 76v-4h8v4" fill="none" stroke="#1c1917" strokeWidth="1.2" />
    </g>
  );
}

function HelenInk({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} aria-label="Helen Stoner">
      <ellipse cx="24" cy="112" rx="20" ry="5" fill="#1c1917" opacity="0.12" />
      <path d="M10 68c4-14 8-22 15-22 8 0 13 8 15 22l6 38H6l4-38Z" fill="#46362e" />
      <circle cx="25" cy="34" r="10.5" fill="#46362e" />
      <path d="M12 32c2-15 23-17 27-2 1 8-2 15-6 17-2-8-4-11-8-11s-7 4-8 11c-5-3-7-9-5-15Z" fill="#1c1917" opacity="0.9" />
    </g>
  );
}

function RoylottChairInk({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} aria-label="Dr Roylott">
      <ellipse cx="34" cy="118" rx="30" ry="6" fill="#1c1917" opacity="0.14" />
      {/* Wooden chair dragged out of the book gutter */}
      <path d="M8 70 L8 116 M50 86 L50 116 M8 86 L52 86" stroke="#6b4423" strokeWidth="3" strokeLinecap="round" />
      <path d="M12 72c4-22 12-34 24-34 13 0 21 13 24 34l5 40H8l4-40Z" fill="#1c1917" />
      <circle cx="34" cy="30" r="14" fill="#1c1917" />
      <path d="M19 22c8-5 22-5 30 2" stroke="#0d0b0a" strokeWidth="3.5" />
      {/* Bent fireplace poker */}
      <path d="M56 54c10 8 8 26-2 38" fill="none" stroke="#5c5147" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M50 90c6 2 10-2 12-8" fill="none" stroke="#5c5147" strokeWidth="3.2" strokeLinecap="round" />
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
      className="dharna-scene living-margin-scene"
      viewBox="0 0 390 296"
      role="img"
      aria-label={`Living margin dharna stage ${stage}`}
    >
      {/* Paperback page background */}
      <rect width="390" height="296" fill="#f7f3ea" />

      {/* Book gutter shadow on left */}
      <rect x="0" y="0" width="16" height="296" fill="#e6dac4" opacity="0.55" />
      {/* Vertical margin rule */}
      <line x1="28" y1="0" x2="28" y2="296" stroke="#a63429" strokeWidth="0.9" opacity="0.35" />

      {/* Faint serif book lines fading into the torn margin */}
      <g fill="#5c5147" opacity="0.28" fontFamily="Georgia, serif" fontSize="9.5">
        <text x="42" y="24">“It is not cold which makes me shiver,” said the woman in a low</text>
        <text x="42" y="40">voice, changing her seat as requested. “It is fear, Mr. Holmes.</text>
        <text x="42" y="56">It is terror.” She raised her veil as she spoke, and we could see</text>
        <text x="42" y="72">that she was indeed in a pitiable state of agitation…</text>
      </g>

      {/* Jagged torn paperback bottom edge */}
      <path
        d="M0 90 L18 85 L34 94 L52 84 L71 93 L90 86 L109 95 L128 85 L147 93 L166 84 L186 94 L205 86 L225 94 L244 85 L264 93 L283 84 L303 94 L322 86 L341 93 L360 85 L376 92 L390 88 L390 296 L0 296 Z"
        fill="#ede3cf"
      />
      <path
        d="M0 90 L18 85 L34 94 L52 84 L71 93 L90 86 L109 95 L128 85 L147 93 L166 84 L186 94 L205 86 L225 94 L244 85 L264 93 L283 84 L303 94 L322 86 L341 93 L360 85 L376 92 L390 88"
        fill="none"
        stroke="#c6b599"
        strokeWidth="1.2"
      />

      {/* Marigold garland draped along the torn paper edge at 48h+ */}
      {stage >= 2 ? (
        <g opacity="0.92">
          <path d="M18 92 Q105 114 195 96 Q285 114 372 90" fill="none" stroke="#8b5e34" strokeWidth="1.1" />
          {[36, 68, 102, 138, 174, 212, 248, 286, 322, 354].map((cx, i) => (
            <circle
              key={cx}
              cx={cx}
              cy={i % 2 === 0 ? 100 : 105}
              r={i % 3 === 0 ? 5.2 : 4.2}
              fill={i % 2 === 0 ? "#df7a26" : "#d9a21b"}
            />
          ))}
        </g>
      ) : null}

      {/* Dharna mat along the margin */}
      <rect x="34" y="198" width="322" height="16" rx="6" fill="#dfd0b2" stroke="#9e8762" strokeWidth="1" />

      {/* Megaphone at 72h */}
      {showVillain ? (
        <g transform="translate(340 166)">
          <path d="M0 14 L16 6 L16 22 Z" fill="#1c1917" />
          <rect x="15" y="5" width="9" height="18" rx="2" fill="#a63429" />
          <path d="M27 7c6 3 6 12 0 15" fill="none" stroke="#a63429" strokeWidth="1.5" />
        </g>
      ) : null}

      {/* Characters climbing out of the margin */}
      <HolmesInk x={showWatson ? 36 : 152} y={96} coldTea />
      {showWatson ? <WatsonInk x={118} y={98} /> : null}
      {showHelen ? <HelenInk x={196} y={98} /> : null}
      {showVillain ? <RoylottChairInk x={262} y={88} /> : null}

      {/* Hand-lettered cardboard placards */}
      {shown[0] ? <CardboardPlacard x={16} y={214} w={170} rotate={-3} text={shown[0]} /> : null}
      {shown[1] ? <CardboardPlacard x={198} y={210} w={176} rotate={2.5} text={shown[1]} /> : null}
      {shown[2] ? <CardboardPlacard x={24} y={252} w={162} rotate={1.8} text={shown[2]} /> : null}
      {shown[3] ? <CardboardPlacard x={198} y={252} w={172} rotate={-2.5} text={shown[3]} /> : null}
    </svg>
  );
}
