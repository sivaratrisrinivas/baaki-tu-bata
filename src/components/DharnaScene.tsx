type Stage = 1 | 2 | 3;

function HolmesShadow({ x, y }: { x: number; y: number }) {
  return (
    <g transform={"translate(" + x + " " + y + ")"} fill="#1b1f26">
      <path d="M16 18 C21 5 45 5 50 18 L57 22 L9 22 Z" />
      <circle cx="33" cy="31" r="11" />
      <path d="M43 34 L57 38 C60 39 62 36 62 33" fill="none" stroke="#1b1f26" strokeWidth="2.8" strokeLinecap="round" />
      <ellipse cx="62" cy="32" rx="3.4" ry="2.2" />
      <path d="M11 45 C18 39 48 39 55 45 L62 104 L4 104 Z" />
      <rect x="64" y="92" width="12" height="9" rx="2" />
      <path d="M76 94 C80 94 80 99 76 99" fill="none" stroke="#1b1f26" strokeWidth="1.8" />
    </g>
  );
}

function WatsonShadow({ x, y }: { x: number; y: number }) {
  return (
    <g transform={"translate(" + x + " " + y + ")"} fill="#1b1f26">
      <path d="M16 20 C19 9 43 9 46 20 Z" />
      <rect x="11" y="19" width="40" height="3.2" rx="1.6" />
      <circle cx="31" cy="32" r="10.5" />
      <path d="M13 45 C20 40 42 40 49 45 L53 102 L9 102 Z" />
      <rect x="49" y="84" width="19" height="15" rx="3" />
      <path d="M54 84 C54 78 63 78 63 84" fill="none" stroke="#1b1f26" strokeWidth="2" />
    </g>
  );
}

function HelenShadow({ x, y }: { x: number; y: number }) {
  return (
    <g transform={"translate(" + x + " " + y + ")"} fill="#1b1f26">
      <path d="M15 24 C17 9 41 9 43 24 L47 46 L11 46 Z" />
      <circle cx="29" cy="30" r="9.5" />
      <path d="M14 44 C21 40 37 40 44 44 L51 102 L7 102 Z" />
    </g>
  );
}

function RoylottShadow({ x, y }: { x: number; y: number }) {
  return (
    <g transform={"translate(" + x + " " + y + ")"} fill="#1b1f26">
      <rect x="18" y="2" width="24" height="18" rx="1.5" />
      <rect x="12" y="19" width="36" height="3.4" rx="1.6" />
      <circle cx="30" cy="33" r="11" />
      <path d="M6 47 C16 40 44 40 54 47 L60 110 L0 110 Z" />
      <path d="M54 58 L69 24 L78 30" fill="none" stroke="#1b1f26" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

function ShojiPlacard({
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
    <g transform={"translate(" + x + " " + y + ") rotate(" + rotate + ")"}>
      <rect x="0" y="0" width={w} height="27" rx="2" fill="rgba(248, 250, 252, 0.92)" stroke="rgba(179, 58, 43, 0.45)" strokeWidth="1" />
      <text x={w / 2} y="17.5" textAnchor="middle" fill="#b33a2b" fontFamily="var(--font-literata), Literata, serif" fontSize="9.2" fontWeight="600">
        {text}
      </text>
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
  const showRoylott = stage >= 3;
  const count = stage === 1 ? 1 : stage === 2 ? 2 : 4;
  const shown = placards.slice(0, count);

  return (
    <div className="dharna-stage-wrap">
      <svg
        className="dharna-scene"
        viewBox="0 0 390 264"
        role="img"
        aria-label={
          stage === 3
            ? "Holmes, Watson, Helen, and Dr. Roylott shadows pressed against the shoji screen on dharna"
            : stage === 2
              ? "Holmes, Watson, and Helen shadows pressed against the shoji screen"
              : "Holmes shadow sitting behind the shoji screen"
        }
      >
        <defs>
          <radialGradient id="twilightGlow" cx="50%" cy="44%" r="65%">
            <stop offset="0%" stopColor="#f2f6fa" />
            <stop offset="58%" stopColor="#dce4ed" />
            <stop offset="100%" stopColor="#c5d1de" />
          </radialGradient>
          <filter id="shojiBlur" x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation="1.1" />
          </filter>
        </defs>
        <rect x="0" y="0" width="390" height="264" fill="url(#twilightGlow)" />
        <g filter="url(#shojiBlur)" opacity={stage === 3 ? "0.84" : "0.78"}>
          {showRoylott ? (
            <g fill="#2b3340" opacity="0.45">
              <circle cx="24" cy="126" r="10" />
              <path d="M8 194 C10 150 38 150 40 194 Z" />
              <circle cx="364" cy="124" r="10" />
              <path d="M348 194 C350 150 378 150 380 194 Z" />
            </g>
          ) : null}
          <HolmesShadow x={showWatson ? 32 : 158} y={88} />
          {showWatson ? <WatsonShadow x={116} y={90} /> : null}
          {showHelen ? <HelenShadow x={198} y={90} /> : null}
          {showRoylott ? <RoylottShadow x={274} y={82} /> : null}
          <rect x="0" y="191" width="390" height="6" fill="#1b1f26" opacity="0.22" />
        </g>
        <g stroke="rgba(45, 58, 74, 0.18)" strokeWidth="1">
          <line x1="97.5" y1="0" x2="97.5" y2="264" />
          <line x1="195" y1="0" x2="195" y2="264" />
          <line x1="292.5" y1="0" x2="292.5" y2="264" />
          <line x1="0" y1="66" x2="390" y2="66" />
          <line x1="0" y1="132" x2="390" y2="132" />
          <line x1="0" y1="196" x2="390" y2="196" />
        </g>
        {shown[0] ? <ShojiPlacard x={16} y={198} w={172} rotate={-1.8} text={shown[0]} /> : null}
        {shown[1] ? <ShojiPlacard x={196} y={196} w={180} rotate={1.4} text={shown[1]} /> : null}
        {shown[2] ? <ShojiPlacard x={22} y={230} w={168} rotate={1.2} text={shown[2]} /> : null}
        {shown[3] ? <ShojiPlacard x={202} y={230} w={170} rotate={-1.5} text={shown[3]} /> : null}
      </svg>
    </div>
  );
}
