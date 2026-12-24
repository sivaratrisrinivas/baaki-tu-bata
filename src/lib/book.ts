import { readFileSync } from "node:fs";
import { join } from "node:path";

export type ReaderRole = "A" | "B";

export type Beat = {
  id: string;
  claim: string;
  nudge: string;
};

export type BookPartRaw = {
  number: number;
  reader: ReaderRole;
  title: string;
  wordCount: number;
  text: string;
  beats: Beat[];
};

export type BookRaw = {
  title: string;
  author: string;
  source: string;
  parts: BookPartRaw[];
};

export type SafePart = {
  number: number;
  reader: ReaderRole;
  title: string;
  wordCount: number;
  paragraphs: string[];
  beatsCount: number;
};

export const KEYTERMS = [
  "Helen Stoner",
  "Julia Stoner",
  "Dr Roylott",
  "Grimesby Roylott",
  "Sherlock Holmes",
  "Watson",
  "Calcutta",
  "Stoke Moran",
  "cheetah",
  "baboon",
  "speckled band",
  "ventilator",
  "bell-rope",
  "swamp adder",
  "iron safe",
  "saucer of milk",
  "poker",
  "revolver",
];

type PrismQuestion = {
  type: "noul";
  instructions: string;
  criteria: { true: string; false: string };
};

const CRITERIA = {
  true: "The speaker conveys this in any words, even roughly",
  false: "It is missing, contradicted or only hinted at",
};

function q(instructions: string): PrismQuestion {
  return { type: "noul", instructions, criteria: CRITERIA };
}

export const PRISM_QUESTIONS: Record<string, PrismQuestion> = {
  // Part 1
  p1_fear: q("Did the speaker say that a woman (Helen Stoner) came to Holmes early, terrified or shaking with fear?"),
  p1_roylott: q("Did the speaker say her stepfather is Dr Roylott, a violent or fierce man?"),
  p1_calcutta: q("Did the speaker say he practised in Calcutta and was jailed for killing his butler?"),
  p1_money: q("Did the speaker say he controls her late mother's money and that a daughter who marries is owed a yearly sum from it?"),
  p1_animals: q("Did the speaker mention that a cheetah and a baboon roam his grounds?"),
  // Part 2
  p2_whistle: q("Did the speaker say Helen's sister Julia asked about hearing a whistle at night?"),
  p2_death: q("Did the speaker say Helen heard Julia scream that night and Julia died soon after?"),
  p2_band: q("Did the speaker say Julia's last words were about the speckled band?"),
  p2_locked: q("Did the speaker say the door was locked from the inside and the windows were shuttered or barred?"),
  p2_engaged: q("Did the speaker say Helen is now engaged, moved into Julia's room, and has heard the same whistle?"),
  // Part 3
  p3_storms: q("Did the speaker say Dr Roylott bursts into Baker Street after Helen leaves?"),
  p3_threat: q("Did the speaker say Dr Roylott threatens Holmes and warns him not to meddle?"),
  p3_poker: q("Did the speaker say Dr Roylott bends the fireplace poker and throws it down?"),
  p3_will: q("Did the speaker say Holmes checked the will and found a daughter's marriage would cost Roylott much of the income?"),
  p3_travel: q("Did the speaker say Holmes asked Watson to bring his revolver and they travel to Stoke Moran?"),
  // Part 4
  p4_repairs: q("Did the speaker say the building repairs look unnecessary or like an excuse to move Helen?"),
  p4_bell: q("Did the speaker say the bell-rope is a dummy not attached to any wire?"),
  p4_vent: q("Did the speaker say the ventilator opens into Dr Roylott's room rather than outside?"),
  p4_milk: q("Did the speaker say Roylott's room has an iron safe with a saucer of milk on top?"),
  p4_whip: q("Did the speaker say a small dog lash or whip tied in a loop hangs on the bed?"),
  // Part 5
  p5_signal: q("Did the speaker say a lamp shines from the middle window as the signal Holmes was waiting for?"),
  p5_baboon: q("Did the speaker say something crosses the lawn and Holmes identifies it as the baboon?"),
  p5_dark: q("Did the speaker say Holmes and Watson sit and wait in total darkness?"),
  p5_strike: q("Did the speaker say Holmes strikes a match and lashes or hits the bell-rope with his cane?"),
  p5_cry: q("Did the speaker say a horrible cry or scream comes from the next room?"),
  // Part 6
  p6_dead: q("Did the speaker say they find Dr Roylott dead in his chair with a speckled band around his head?"),
  p6_snake: q("Did the speaker say the speckled band is a venomous snake or swamp adder?"),
  p6_path: q("Did the speaker say the snake came through the ventilator and down the bell-rope onto the bed?"),
  p6_train: q("Did the speaker say Roylott trained the snake with milk to return when he whistled?"),
  p6_blame: q("Did the speaker say Holmes's blows drove the snake back so he feels indirectly responsible for Roylott's death?"),
};

let cachedBook: BookRaw | null = null;

function loadBook(): BookRaw {
  if (!cachedBook) {
    cachedBook = JSON.parse(
      readFileSync(join(process.cwd(), "data", "speckled-band.json"), "utf8"),
    ) as BookRaw;
  }
  return cachedBook;
}

export function paragraphsOf(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);
}

export function readerForPart(partNumber: number): ReaderRole {
  return partNumber % 2 === 1 ? "A" : "B";
}

export function getBookMeta() {
  const book = loadBook();
  return {
    title: book.title,
    author: book.author,
    totalParts: book.parts.length,
  };
}

export function getPartBeats(partNumber: number): Beat[] {
  const book = loadBook();
  const part = book.parts.find((p) => p.number === partNumber);
  if (!part || part.beats.length !== 5) {
    throw new Error(`Beats missing for part ${partNumber}`);
  }
  return part.beats;
}

export function getSafePart(partNumber: number): SafePart {
  const book = loadBook();
  const part = book.parts.find((p) => p.number === partNumber);
  if (!part) {
    throw new Error(`Part ${partNumber} not found`);
  }
  return {
    number: part.number,
    reader: part.reader,
    title: part.title,
    wordCount: part.wordCount,
    paragraphs: paragraphsOf(part.text),
    beatsCount: part.beats.length,
  };
}
