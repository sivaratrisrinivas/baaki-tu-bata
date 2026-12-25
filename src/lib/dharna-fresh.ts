import { getAvailableCastForPart, getUnrevealedFromPart, readerForPart } from "./book";
import {
  DHARNA_LINES,
  FALLBACK_FILL,
  cleanFillValue,
  fillFromPublic,
  fillLine,
  getLinesForPart,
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

export function unrevealedFromPart(part: number): string[] {
  return getUnrevealedFromPart(part);
}

export function leadCharacterForStage(stage: DharnaStage, part = 4): string {
  const met = getAvailableCastForPart(part);
  if (stage === 3) return met.includes("Cyclops") ? "Cyclops" : met[0];
  if (stage === 2) return met.includes("Penelope") ? "Penelope" : met.includes("Circe") ? "Circe" : met[0];
  return met.includes("Argos") ? "Argos" : met[met.length - 1] ?? "Cyclops";
}

export function parseStage(raw: unknown): DharnaStage {
  const n = Number(raw);
  return n === 2 || n === 3 ? n : 1;
}

export function parseCharacter(raw: unknown, stage: DharnaStage, part = 4): string {
  const met = getAvailableCastForPart(part);
  if (typeof raw === "string") {
    const cleaned = cleanFillValue(raw, "", 24);
    const match = met.find((s) => s.toLowerCase() === cleaned.toLowerCase());
    if (match) return match;
  }
  return leadCharacterForStage(stage, part);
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

export function pickFallbackLine(stage: DharnaStage, speaker: string, part = 4): DharnaLine {
  const allowed = getLinesForPart(part);
  return (
    allowed.find((l) => l.stage === stage && l.speaker === speaker) ??
    allowed.find((l) => l.speaker === speaker) ??
    allowed.find((l) => l.stage === stage) ??
    allowed[0] ??
    DHARNA_LINES[0]
  );
}

function fallbackResult(
  stage: DharnaStage,
  speaker: string,
  fill: DharnaFill,
  spoilerScore: number | null,
): FreshResult {
  const partNum = Number(fill.part) || 4;
  const line = pickFallbackLine(stage, speaker, partNum);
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
  1: "Stage 1: one day stalled. Gently hurt, playfully teasing.",
  2: "Stage 2: two days stalled. Annoyed, holding a protest placard.",
  3: "Stage 3: three days stalled. Full dramatic crowd dharna.",
};

export async function generateFreshDharnaLine(input: {
  roomId?: unknown;
  stage?: unknown;
  character?: unknown;
  name?: unknown;
  part?: unknown;
  friend?: unknown;
}): Promise<FreshResult> {
  const fill = await resolveFreshFill(input);
  const partNum = Number(fill.part) || 4;
  const stage = parseStage(input.stage);
  const speaker = parseCharacter(input.character, stage, partNum);
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) return fallbackResult(stage, speaker, fill, null);

  const unrevealed = unrevealedFromPart(partNum);
  const isTeluguReader = readerForPart(partNum) === "B";
  const allowedLines = getLinesForPart(partNum);
  const examples = allowedLines
    .slice(0, 4)
    .map((l) => `- ${l.speaker}: ${fillLine(l.text, fill)}`)
    .join("\n");

  const system = [
    "You write one short voice-note line for a playful protest (dharna) by characters from Homer's Odyssey.",
    "A reader has not opened their next part, so characters they ALREADY met sit on protest until they read it.",
    isTeluguReader
      ? "Language: casual spoken Telugu written in Telugu script, with common English words kept in Latin script."
      : "Language: crisp, warm, funny spoken English.",
    "Length: one or two punchy sentences (12-20 seconds spoken). One clear joke, affectionate, zero insults.",
    "Never mention politics, caste, religion, or looks.",
    "STRICT: Never reveal or hint at any unrevealed plot fact.",
    "Output only the line, with no quotes or labels.",
  ].join("\n");

  const user = [
    "Approved examples:",
    examples,
    "",
    `Write ONE new line for ${speaker}. ${STAGE_MOOD[stage]}`,
    `Stalled reader: ${fill.name}. Stalled on: Part ${fill.part}. Waiting friend: ${fill.friend}.`,
    "Unrevealed facts you MUST NOT mention or hint at:",
    unrevealed.length ? unrevealed.map((f) => `- ${f}`).join("\n") : "- (none)",
  ].join("\n");

  try {
    const chat = (await postJson(
      "https://api.sarvam.ai/v2/chat/completions",
      apiKey,
      {
        model: "sarvam-105b",
        max_tokens: 2048,
        temperature: 0.8,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      },
      18000,
    )) as { choices?: { message?: { content?: string } }[] };

    const candidate = (chat.choices?.[0]?.message?.content || "")
      .trim()
      .replace(/^["']|["']$/g, "")
      .slice(0, MAX_FRESH_CHARS);

    if (!candidate) return fallbackResult(stage, speaker, fill, null);

    // Prism spoiler guard against unrevealed facts
    if (unrevealed.length > 0) {
      const prism = (await postJson(
        "https://api.sarvam.ai/v2/systemone",
        apiKey,
        {
          model: "sarvam-prism",
          state: candidate,
          questions: {
            spoiler: {
              type: "noul",
              instructions: `Does this message reveal or hint at any of these unrevealed story events? Unrevealed: ${unrevealed.join("; ")}`,
              criteria: {
                true: "It mentions, reveals, or hints at one of the unrevealed events.",
                false: "It does not mention or hint at any unrevealed event.",
              },
            },
          },
        },
        12000,
      )) as { answers?: { spoiler?: { noul?: number } } };

      const score = prism.answers?.spoiler?.noul ?? 1;
      if (score > SPOILER_LIMIT) {
        return fallbackResult(stage, speaker, fill, score);
      }
      return {
        text: candidate,
        source: "generated",
        spoilerScore: score,
        speaker,
        fallbackLineId: pickFallbackLine(stage, speaker, partNum).id,
      };
    }

    return {
      text: candidate,
      source: "generated",
      spoilerScore: 0,
      speaker,
      fallbackLineId: pickFallbackLine(stage, speaker, partNum).id,
    };
  } catch {
    return fallbackResult(stage, speaker, fill, null);
  }
}
