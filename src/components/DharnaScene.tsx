import type { DharnaStage } from "@/lib/dharna";

/**
 * Original woodcut-style silhouettes for the Odyssey dharna cast:
 * Cyclops, Circe, Argos the dog, and Penelope.
 */
export function DharnaScene({
  stage,
  availableCast = ["Cyclops", "Circe", "Argos", "Penelope"],
}: {
  stage: DharnaStage;
  availableCast?: string[];
}) {
  const showCyclops = availableCast.includes("Cyclops");
  const showCirce = availableCast.includes("Circe") && stage >= 2;
  const showArgos = availableCast.includes("Argos");
  const showPenelope = availableCast.includes("Penelope") && stage >= 2;

  return (
    <svg
      viewBox="0 0 360 150"
      role="img"
      aria-label="Odyssey characters sitting on a peaceful dharna protest"
      style={{ width: "100%", maxWidth: 360, height: "auto", display: "block", margin: "10px auto" }}
    >
      {/* Ground line */}
      <line x1="16" y1="132" x2="344" y2="132" stroke="#1c1814" strokeWidth="2" />

      {/* Argos the loyal dog (sitting patiently) */}
      {showArgos && (
        <g transform="translate(48, 80)">
          <ellipse cx="26" cy="40" rx="18" ry="12" fill="#1c1814" />
          <circle cx="40" cy="24" r="10" fill="#1c1814" />
          <path d="M35 16 L30 6 L40 14 Z" fill="#1c1814" />
          <path d="M10 38 Q2 28 8 20" stroke="#1c1814" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <line x1="22" y1="48" x2="22" y2="52" stroke="#1c1814" strokeWidth="4" />
          <line x1="36" y1="48" x2="36" y2="52" stroke="#1c1814" strokeWidth="4" />
          <text x="26" y="66" textAnchor="middle" fill="#4e473e" fontSize="10" fontWeight="600">Argos</text>
        </g>
      )}

      {/* Circe holding placard */}
      {showCirce && (
        <g transform="translate(118, 42)">
          <circle cx="24" cy="24" r="11" fill="#1c1814" />
          <path d="M12 88 L17 38 L31 38 L36 88 Z" fill="#1c1814" />
          <line x1="34" y1="48" x2="48" y2="24" stroke="#1c1814" strokeWidth="2" />
          <rect x="34" y="6" width="32" height="18" fill="#fbf6ea" stroke="#1c1814" strokeWidth="1.5" />
          <line x1="39" y1="13" x2="61" y2="13" stroke="#c92a1f" strokeWidth="1.5" />
          <line x1="39" y1="18" x2="56" y2="18" stroke="#1c1814" strokeWidth="1.3" />
          <text x="24" y="104" textAnchor="middle" fill="#4e473e" fontSize="10" fontWeight="600">Circe</text>
        </g>
      )}

      {/* Cyclops (tall giant silhouette with single eye) */}
      {showCyclops && (
        <g transform={stage === 1 && !showArgos ? "translate(152, 22)" : "translate(184, 20)"}>
          <circle cx="28" cy="26" r="16" fill="#1c1814" />
          <circle cx="28" cy="25" r="5" fill="#f3ead8" />
          <circle cx="28" cy="25" r="2.2" fill="#c92a1f" />
          <path d="M8 110 L14 44 L42 44 L48 110 Z" fill="#1c1814" />
          {stage === 3 && (
            <>
              <line x1="46" y1="64" x2="60" y2="22" stroke="#1c1814" strokeWidth="2.5" />
              <rect x="42" y="2" width="44" height="22" fill="#c92a1f" stroke="#1c1814" strokeWidth="1.5" />
              <text x="64" y="16" textAnchor="middle" fill="#fff8f2" fontSize="8.5" fontWeight="700">READ!</text>
            </>
          )}
          <text x="28" y="126" textAnchor="middle" fill="#4e473e" fontSize="10" fontWeight="600">Cyclops</text>
        </g>
      )}

      {/* Penelope with loom shuttle */}
      {showPenelope && (
        <g transform="translate(274, 44)">
          <circle cx="22" cy="22" r="10.5" fill="#1c1814" />
          <path d="M10 86 L15 36 L29 36 L34 86 Z" fill="#1c1814" />
          <text x="22" y="102" textAnchor="middle" fill="#4e473e" fontSize="10" fontWeight="600">Penelope</text>
        </g>
      )}
    </svg>
  );
}
