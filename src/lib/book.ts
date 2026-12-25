import odysseyData from "../../data/odyssey.json";

export type ReaderRole = "A" | "B";

export type LocalizedText = {
  en: string;
  te?: string;
};

export type BookBeat = {
  id: string;
  claim: string;
  nudge: string;
  proofLine: LocalizedText;
  film?: string;
  filmConfirmed: boolean;
};

export type BookPart = {
  number: number;
  reader: ReaderRole;
  sourceBook: string;
  title: string;
  text: LocalizedText;
  beats: BookBeat[];
  cast: string[];
  unrevealed: string[];
};

export type BookData = {
  id: string;
  title: string;
  author: string;
  totalParts: number;
  parts: BookPart[];
};

export const BOOK: BookData = odysseyData as BookData;

export const KEYTERMS = [
  "Odysseus",
  "Penelope",
  "Telemachus",
  "Argos",
  "Scylla",
  "Circe",
  "Cyclops",
  "Laertes",
  "Ithaca",
  "Athena",
  "Zeus",
];

export type PrismQuestion = {
  type: "noul";
  instructions: string;
  criteria: { true: string; false: string };
};

export const PRISM_QUESTIONS: Record<string, PrismQuestion> = Object.fromEntries(
  BOOK.parts.flatMap((part) =>
    part.beats.map((beat) => [
      beat.id,
      {
        type: "noul" as const,
        instructions: `Did the speaker convey this event from the story? Event: ${beat.claim}`,
        criteria: {
          true: "The speaker conveys this event in any words, even roughly or casually.",
          false: "It is missing, contradicted, or only vaguely hinted at.",
        },
      },
    ]),
  ),
);

export function getBookMeta() {
  return {
    id: BOOK.id,
    title: BOOK.title,
    author: BOOK.author,
    totalParts: BOOK.totalParts,
  };
}

export function readerForPart(partNumber: number): ReaderRole {
  return partNumber % 2 === 1 ? "A" : "B";
}

export function getPart(partNumber: number): BookPart {
  const part = BOOK.parts.find((p) => p.number === partNumber);
  if (!part) throw new Error(`Unknown part number: ${partNumber}`);
  return part;
}

export function getPartBeats(partNumber: number): BookBeat[] {
  return getPart(partNumber).beats;
}

export function getBeatById(partNumber: number, beatId: string): BookBeat | null {
  return getPart(partNumber).beats.find((b) => b.id === beatId) ?? null;
}

export function getUnrevealedFromPart(partNumber: number): string[] {
  const facts = new Set<string>();
  for (const p of BOOK.parts) {
    if (p.number >= partNumber) {
      for (const fact of p.unrevealed) facts.add(fact);
    }
  }
  return [...facts];
}

export function getAvailableCastForPart(partNumber: number): string[] {
  // Only characters the stalled reader has already met (from parts strictly before partNumber).
  // If stalled on Part 1, Cyclops is the lead character of Part 1.
  if (partNumber <= 1) return ["Cyclops"];
  const met = new Set<string>();
  for (const p of BOOK.parts) {
    if (p.number < partNumber) {
      for (const c of p.cast) met.add(c);
    }
  }
  return met.size > 0 ? [...met] : ["Cyclops"];
}

export type SafePart = {
  number: number;
  title: string;
  text: string;
  textTe: string | null;
  paragraphs: string[];
  paragraphsTe: string[] | null;
  wordCount: number;
  beatCount: number;
  bookTitle: string;
  bookAuthor: string;
};

export function getSafePart(partNumber: number): SafePart {
  const p = getPart(partNumber);
  return {
    number: p.number,
    title: p.title,
    text: p.text.en,
    textTe: p.text.te ?? null,
    paragraphs: p.text.en.split(/\n\n+/).map((x) => x.trim()).filter(Boolean),
    paragraphsTe: p.text.te ? p.text.te.split(/\n\n+/).map((x) => x.trim()).filter(Boolean) : null,
    wordCount: p.text.en.split(/\s+/).filter(Boolean).length,
    beatCount: p.beats.length,
    bookTitle: BOOK.title,
    bookAuthor: BOOK.author,
  };
}
