"use client";

export type AtticCharacter = "Cyclops" | "Circe" | "Argos" | "Penelope";

export const ATTIC_CAST: AtticCharacter[] = ["Cyclops", "Circe", "Argos", "Penelope"];

function CyclopsPortrait() {
  return (
    <svg width="56" height="56" viewBox="0 0 72 72" fill="none" aria-hidden="true">
      {/* Attic medallion frame */}
      <circle cx="36" cy="36" r="33" stroke="#C85A32" strokeWidth="1.2" opacity="0.55" />
      {/* Lifted jagged boulder */}
      <path
        d="M22 14L31 9L43 10L51 16L48 25L37 26L25 23L22 14Z"
        fill="#C85A32"
      />
      <path
        d="M28 15L35 13L42 17M33 21L41 20"
        stroke="#1B1917"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      {/* Raised arms gripping boulder */}
      <path
        d="M17 44C16 34 19 25 25 20M55 44C56 34 53 25 47 20"
        stroke="#E5A276"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      {/* Bearded head & brow */}
      <path
        d="M26 32C26 26 30.5 23 36 23C41.5 23 46 26 46 32V42C46 49 41.5 55 36 55C30.5 55 26 49 26 42V32Z"
        fill="#E5A276"
      />
      {/* Full incised beard & brows */}
      <path
        d="M26 41C28 48 31.5 55 36 56C40.5 55 44 48 46 41C43 44 39.5 45.5 36 45.5C32.5 45.5 29 44 26 41Z"
        fill="#C85A32"
      />
      <path
        d="M30 46V52M34 47V54M38 47V54M42 46V52"
        stroke="#1B1917"
        strokeWidth="1"
        strokeLinecap="round"
      />
      {/* Single blazing central eye */}
      <path
        d="M29.5 33.5C31.8 30.5 40.2 30.5 42.5 33.5C40.2 36.5 31.8 36.5 29.5 33.5Z"
        fill="#1B1917"
      />
      <circle cx="36" cy="33.5" r="2.2" fill="#F5EFE4" />
      <circle cx="36" cy="33.5" r="1" fill="#1B1917" />
      {/* Shoulders */}
      <path
        d="M17 62C19 54 26 52 36 52C46 52 53 54 55 62"
        fill="#E5A276"
      />
    </svg>
  );
}

function CircePortrait() {
  return (
    <svg width="56" height="56" viewBox="0 0 72 72" fill="none" aria-hidden="true">
      <circle cx="36" cy="36" r="33" stroke="#C85A32" strokeWidth="1.2" opacity="0.55" />
      {/* Classical Greek profile & swept chignon */}
      <path
        d="M22 25C17 24 14 27 15 31C16 34 19 35 22 34"
        fill="#C85A32"
      />
      <path
        d="M22 24C24 18 32 16 37 21C39 23 39 26 40 28L42 32L39.5 33.5L40 36.5L37.5 38.5C37 41 35 43 32 43.5V48H24V38C21.5 34 21 28 22 24Z"
        fill="#E5A276"
      />
      {/* Fillet hairband & incised profile eye */}
      <path
        d="M23 24C27 23 32 23.5 36.5 26"
        stroke="#1B1917"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path
        d="M33.5 29.5C35 28.8 36.5 29.2 37.5 30"
        stroke="#1B1917"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      {/* Draped chiton */}
      <path
        d="M17 62C19 52 23 47 30 47C36 47 40 52 42 62H17Z"
        fill="#C85A32"
      />
      <path
        d="M24 49L22 61M29 48L28 61M34 49L35 61"
        stroke="#1B1917"
        strokeWidth="1"
        strokeLinecap="round"
      />
      {/* Raised arm & Greek kylix chalice */}
      <path
        d="M35 50C40 48 46 44 50 38"
        stroke="#E5A276"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M44 31H58C57 36 54 38 51 38C48 38 45 36 44 31Z"
        fill="#E5A276"
      />
      <path
        d="M51 38V44M47 44H55"
        stroke="#E5A276"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* Curling herb / potion vapor */}
      <path
        d="M49 27C48 24 51 22 50 18M54 27C55 24 53 21 55 18"
        stroke="#E5A276"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.85"
      />
    </svg>
  );
}

function ArgosPortrait() {
  return (
    <svg width="56" height="56" viewBox="0 0 72 72" fill="none" aria-hidden="true">
      <circle cx="36" cy="36" r="33" stroke="#C85A32" strokeWidth="1.2" opacity="0.55" />
      {/* Loyal Greek hound crouched in profile */}
      {/* Perked triangular ears */}
      <path d="M44 22L48 13L51 23Z" fill="#C85A32" />
      <path d="M48 23L54 15L55 25Z" fill="#E5A276" />
      {/* Head & long muzzle */}
      <path
        d="M42 26C44 22 50 21 54 24L62 27C63 28 62.5 31 60 31.5L53 32.5C51 35 48 37 46 40L42 26Z"
        fill="#E5A276"
      />
      <circle cx="51.5" cy="26.5" r="1.2" fill="#1B1917" />
      {/* Curled loyal body & haunches */}
      <path
        d="M19 52C19 41 27 34 38 34C44 34 49 36 51 40L49 54H20C19.2 54 19 53 19 52Z"
        fill="#E5A276"
      />
      {/* Incised shoulder & rib curves */}
      <path
        d="M32 39C28 42 27 47 29 52M42 40C41 44 42 48 44 52"
        stroke="#1B1917"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      {/* Collar */}
      <path
        d="M42.5 33.5L48.5 36.5"
        stroke="#C85A32"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Extended front paws */}
      <path
        d="M46 53H59C60.5 53 60.5 55.5 58.5 55.5H45"
        fill="#E5A276"
      />
      {/* Curved tail */}
      <path
        d="M20 50C14 48 13 40 17 35"
        stroke="#C85A32"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PenelopePortrait() {
  return (
    <svg width="56" height="56" viewBox="0 0 72 72" fill="none" aria-hidden="true">
      <circle cx="36" cy="36" r="33" stroke="#C85A32" strokeWidth="1.2" opacity="0.55" />
      {/* Upright Greek loom frame & vertical warp threads */}
      <path
        d="M44 15V59M57 15V59M42 18H59"
        stroke="#C85A32"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M47.5 19V54M50.5 19V54M53.5 19V54"
        stroke="#E5A276"
        strokeWidth="1"
        opacity="0.8"
      />
      {/* Woven cloth band & loom weights */}
      <rect x="46" y="23" width="9" height="12" fill="#C85A32" />
      <circle cx="47.5" cy="56" r="1.4" fill="#E5A276" />
      <circle cx="50.5" cy="56" r="1.4" fill="#E5A276" />
      <circle cx="53.5" cy="56" r="1.4" fill="#E5A276" />
      {/* Seated veiled profile */}
      <path
        d="M21 24C24 19 31 19 34 24L36 29L34 31L34.5 34L31.5 36.5V41H22V31C20.5 28.5 20.2 26 21 24Z"
        fill="#E5A276"
      />
      <path
        d="M20 26C17 31 16 39 17 47L15 61H35C35 52 33 44 29 41H22"
        fill="#C85A32"
      />
      <path
        d="M30 28C31.2 27.6 32.5 27.8 33.4 28.5"
        stroke="#1B1917"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      {/* Hand reaching to loom shuttle */}
      <path
        d="M29 44C34 42 39 38 45 35"
        stroke="#E5A276"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function DharnaScene({
  activeCharacter,
  availableCast,
  onSelect,
}: {
  activeCharacter: string;
  availableCast?: string[];
  onSelect: (character: AtticCharacter) => void;
}) {
  const met = new Set(availableCast ?? ATTIC_CAST);

  function renderPortrait(name: AtticCharacter) {
    if (name === "Cyclops") return <CyclopsPortrait />;
    if (name === "Circe") return <CircePortrait />;
    if (name === "Argos") return <ArgosPortrait />;
    return <PenelopePortrait />;
  }

  return (
    <div className="lp-frieze-grid" role="tablist" aria-label="Odyssey cast on dharna">
      {ATTIC_CAST.map((name) => {
        const unlocked = met.has(name);
        const isActive = activeCharacter === name;
        return (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={isActive}
            disabled={!unlocked}
            className={`lp-frieze-btn ${isActive ? "active" : ""}`}
            onClick={() => unlocked && onSelect(name)}
            title={unlocked ? name : `${name} joins later in the book`}
          >
            {renderPortrait(name)}
            <span className="lp-frieze-name">{name}</span>
            <span className="lp-frieze-dot" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
