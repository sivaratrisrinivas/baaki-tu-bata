import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  DHARNA_LINES,
  DHARNA_SPEAKERS,
  FALLBACK_FILL,
  cleanFillValue,
  fillFromPublic,
  fillLine,
  publicDharnaFromRoom,
  type DharnaFill,
  type DharnaLine,
  type DharnaStage,
} from "./dharna";
import { getRoom } from "./supabase";

export const SPOILER_LIMIT = 0.2;
export const MAX_FRESH_CHARS = 400;

export type FreshResult = {
  text: string;
  source: "generated" | "fallback";
  spoilerScore: number | null;
  speaker: string;
  fallbackLineId: string;
};

type BookPart = { number: number; unrevealed?: string[] };

export function unrevealedFromPart(part: number): string[] {
  const book = JSON.parse(
    readFileSync(join(process.cwd(), "data", "speckled-band.json"), "utf8"),
  ) as { parts: BookPart[] };
  const facts = new Set<string>();
  for (const p of book.parts) {
    if (p.number >= part) for (const fact of p.unrevealed ?? []) facts.add(fact);
  }
  return [...facts];
}

export function leadCharacterForStage(stage: DharnaStage): string {
  return stage === 3 ? "Dr. Roylott" : "Holmes";
}

export function parseStage(raw: unknown): DharnaStage {
  const n = Number(raw);
  return n === 2 || n === 3 ? n : 1;
}

export function parseCharacter(raw: unknown, stage: DharnaStage): string {
  if (typeof raw === "string") {
    const cleaned = cleanFillValue(raw, "", 24);
    const match = DHARNA_SPEAKERS.find((s) => s.toLowerCase() === cleaned.toLowerCase());
    if (match) return match;
  }
  return leadCharacterForStage(stage);
}

export async function resolveFreshFill(input: {
  roomId?: unknown;
  name?: unknown;
  part?: unknown;
  friend?: unknown;
}): Promise<DharnaFill> {
  const roomId = typeof input.roomId === "string" ? cleanFillValue(input.roomId, "", 40) : "";
  if (roomId) {
    try {
      const room = await getRoom(roomId);
      if (room) return fillFromPublic(publicDharnaFromRoom(room));
    } catch {
      // Fall through to explicit names.
    }
  }
  const partNum = Number(cleanFillValue(input.part, FALLBACK_FILL.part, 2));
  const part = Number.isInteger(partNum) && partNum >= 1 && partNum <= 6 ? String(partNum) : FALLBACK_FILL.part;
  return {
    name: cleanFillValue(input.name, FALLBACK_FILL.name, 24),
    part,
    friend: cleanFillValue(input.friend, FALLBACK_FILL.friend, 24),
  };
}

export function pickFallbackLine(stage: DharnaStage, speaker: string): DharnaLine {
  return (
    DHARNA_LINES.find((l) => l.stage === stage && l.speaker === speaker) ??
    DHARNA_LINES.find((l) => l.stage === stage) ??
    DHARNA_LINES[0]
  );
}

function fallbackResult(stage: DharnaStage, speaker: string, fill: DharnaFill, spoilerScore: number | null): FreshResult {
  const line = pickFallbackLine(stage, speaker);
  return {
    text: fillLine(line.text, fill),
    source: "fallback",
    spoilerScore,
    speaker: line.speaker,
    fallbackLineId: line.id,
  };
}

async function postJson(url: string, apiKey: string, body: unknown, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "api-subscription-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return JSON.parse(await res.text());
  } finally {
    clearTimeout(timer);
  }
}

const STAGE_MOOD: Record<DharnaStage, string> = {
  1: "Stage 1: one day stalled. Polite, a little hurt, gently teasing.",
  2: "Stage 2: two days stalled. Annoyed, complaining about waiting so long.",
  3: "Stage 3: three days stalled. Dramatic protest; the villain has joined the dharna.",
};

function buildMessages(stage: DharnaStage, speaker: string, fill: DharnaFill, unrevealed: string[]) {
  const examples = DHARNA_LINES.map(
    (l) => `- Stage ${l.stage}, ${l.speaker}: ${fillLine(l.text, fill)}`,
  ).join("\n");
  const system = [
    "You write one short voice-note line for a playful protest (dharna) by Sherlock Holmes story characters.",
    "A reader has not opened their next part of the book, so the characters sit on protest until they read it.",
    "Style: Telangana Telugu slang written in Telugu script, with English words kept in Latin script, exactly like the examples.",
    "Length: 12 to 20 seconds spoken, one or two punchy sentences.",
    "Tone: funny and affectionate, one clear joke, zero insults.",
    "Never mention politics, caste, religion, or looks.",
    "Never reveal or hint at any plot fact listed as unrevealed. Do not mention the mystery's solution, deaths, or clues from later parts.",
    "Use the reader's name naturally. Output only the line, with no quotes, labels, or explanation.",
  ].join("\n");
  const user = [
    "Approved example lines:",
    examples,
    "",
    `Now write ONE new line, different from every example, for: ${speaker}.`,
    STAGE_MOOD[stage],
    `Reader name: ${fill.name}. Waiting part: Part ${fill.part}. Friend waiting: ${fill.friend}.`,
    "Unrevealed plot facts you must not reveal or hint at:",
    unrevealed.length ? unrevealed.map((f) => `- ${f}`).join("\n") : "- (none)",
  ].join("\n");
  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

export function cleanGeneratedLine(raw: unknown): string {
  if (typeof raw !== "string") return "";
  let text = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  text = text.replace(/^```[a-z]*\s*/i, "").replace(/```$/, "").trim();
  const lines = text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  text = lines.length ? lines[lines.length - 1] : "";
  text = text.replace(/^(line|output)\s*:\s*/i, "");
  text = text.replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();
  text = text.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  return text;
}

async function generateLine(
  apiKey: string,
  stage: DharnaStage,
  speaker: string,
  fill: DharnaFill,
  unrevealed: string[],
): Promise<string> {
  const data = (await postJson(
    "https://api.sarvam.ai/v2/chat/completions",
    apiKey,
    {
      model: "sarvam-105b",
      messages: buildMessages(stage, speaker, fill, unrevealed),
      max_tokens: 5000,
      reasoning_effort: null,
      temperature: 0.9,
    },
    25000,
  )) as { choices?: { message?: { content?: unknown } }[] };
  return cleanGeneratedLine(data.choices?.[0]?.message?.content);
}

async function spoilerScore(apiKey: string, line: string, unrevealed: string[]): Promise<number> {
  if (unrevealed.length === 0) return 0;
  const data = (await postJson(
    "https://api.sarvam.ai/v2/systemone",
    apiKey,
    {
      model: "sarvam-prism",
      state: { line, unrevealed_plot_facts: unrevealed },
      questions: {
        spoiler: {
          type: "noul",
          instructions:
            "Does the line reveal, mention, or hint at any of the unrevealed plot facts? Answer yes if it names or alludes to any of them, even indirectly.",
          criteria: {
            true: "The line reveals or hints at at least one unrevealed plot fact.",
            false: "The line does not reveal or hint at any unrevealed plot fact.",
          },
        },
      },
    },
    15000,
  )) as { answers?: { spoiler?: { noul?: unknown } } };
  const noul = data.answers?.spoiler?.noul;
  if (typeof noul !== "number" || !Number.isFinite(noul)) throw new Error("no spoiler score");
  return noul;
}

const SPOILER_WORDS = [
  "snake",
  "adder",
  "పాము",
  "ventilator",
  "bell-rope",
  "bell rope",
  "dummy",
  "whistle",
  "speckled",
];

function localSpoilerHit(line: string, unrevealed: string[]): boolean {
  const facts = unrevealed.join(" ").toLowerCase();
  const lower = line.toLowerCase();
  return SPOILER_WORDS.some((w) => facts.includes(w) && lower.includes(w));
}

export async function freshDharnaLine(input: {
  stage: DharnaStage;
  speaker: string;
  fill: DharnaFill;
}): Promise<FreshResult> {
  const { stage, speaker, fill } = input;
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) return fallbackResult(stage, speaker, fill, null);

  const unrevealed = unrevealedFromPart(Number(fill.part) || 1);

  let line = "";
  try {
    line = await generateLine(apiKey, stage, speaker, fill, unrevealed);
  } catch (err) {
    console.error("fresh dharna generation failed", err instanceof Error ? err.message : "error");
  }
  if (!line || line.length < 12 || line.length > MAX_FRESH_CHARS) {
    return fallbackResult(stage, speaker, fill, null);
  }

  let score: number;
  try {
    score = await spoilerScore(apiKey, line, unrevealed);
  } catch (err) {
    console.error("fresh dharna spoiler check failed", err instanceof Error ? err.message : "error");
    return fallbackResult(stage, speaker, fill, null);
  }

  if (score > SPOILER_LIMIT || localSpoilerHit(line, unrevealed)) {
    return fallbackResult(stage, speaker, fill, score);
  }

  return {
    text: line,
    source: "generated",
    spoilerScore: score,
    speaker,
    fallbackLineId: pickFallbackLine(stage, speaker).id,
  };
}
