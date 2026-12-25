"use client";

export const ATTIC_CAST = ["Cyclops", "Circe", "Argos", "Penelope"] as const;
export type AtticCharacter = (typeof ATTIC_CAST)[number];

const CAST_IMAGES: Record<AtticCharacter, string> = {
  Cyclops: "/images/cast-cyclops.webp",
  Circe: "/images/cast-circe.webp",
  Argos: "/images/cast-argos.webp",
  Penelope: "/images/cast-penelope.webp",
};

export function DharnaScene({
  activeCharacter,
  availableCast,
  playing = false,
  onSelect,
}: {
  activeCharacter: string;
  availableCast?: string[];
  playing?: boolean;
  onSelect: (character: AtticCharacter) => void;
}) {
  const met = new Set(availableCast ?? ATTIC_CAST);

  return (
    <>
      {ATTIC_CAST.map((name) => {
        const unlocked = met.has(name);
        const isActive = activeCharacter === name;
        const cls = isActive ? (playing ? "on speaking" : "on") : "";
        const label = unlocked ? name : name + " joins later in the book";
        return (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={isActive}
            disabled={!unlocked}
            className={cls}
            aria-label={label}
            onClick={() => unlocked && onSelect(name)}
            title={label}
          >
            <img
              src={CAST_IMAGES[name]}
              alt={name}
              width={56}
              height={56}
              className="lg-cast-img"
              decoding="async"
            />
          </button>
        );
      })}
    </>
  );
}
