import linesFile from "../../data/dharna-lines.json";
import { readerForPart } from "./book";
import type { RoomRow } from "./supabase";

export type DharnaStage = 1 | 2 | 3;

export type DharnaLine = {
  id: string;
  stage: DharnaStage;
  speaker: string;
  text: string;
};

export type DharnaFill = {
  name: string;
  part: string;
  friend: string;
};

type LinesFile = {
  language: string;
  dialect: string;
  fallbackFill: DharnaFill;
  lines: DharnaLine[];
  placards: string[];
};

const data = linesFile as LinesFile;

export const DHARNA_LINES: DharnaLine[] = data.lines;
export const DHARNA_PLACARDS: string[] = data.placards;
export const FALLBACK_FILL: DharnaFill = data.fallbackFill;

export function getDharnaLine(id: string): DharnaLine | null {
  return DHARNA_LINES.find((line) => line.id === id) ?? null;
}

export function fillLine(template: string, fill: DharnaFill): string {
  return template
    .replaceAll("{name}", fill.name)
    .replaceAll("{part}", fill.part)
    .replaceAll("{friend}", fill.friend);
}

export function cleanFillValue(raw: unknown, fallback: string, max = 24): string {
  if (typeof raw !== "string" && typeof raw !== "number") return fallback;
  const cleaned = String(raw)
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[{}<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
  return cleaned || fallback;
}

export function stageFromHours(hours: number): DharnaStage {
  if (hours >= 72) return 3;
  if (hours >= 48) return 2;
  return 1;
}

export type PublicDharna = {
  id: string;
  stalledName: string;
  waitingName: string;
  part: number;
  stalledHours: number;
  stage: DharnaStage;
  finished: boolean;
};

export function publicDharnaFromRoom(room: RoomRow): PublicDharna {
  const active = readerForPart(room.current_part);
  const stalledName = active === "A" ? room.reader_a_name : room.reader_b_name;
  const waitingName = active === "A" ? room.reader_b_name : room.reader_a_name;
  const lastMs = Date.parse(room.last_activity_at);
  const stalledHours = Number.isFinite(lastMs)
    ? Math.max(0, (Date.now() - lastMs) / 3_600_000)
    : 0;
  return {
    id: room.id,
    stalledName,
    waitingName,
    part: room.current_part,
    stalledHours,
    stage: stageFromHours(stalledHours),
    finished: room.phase === "finished",
  };
}

export function fillFromPublic(view: PublicDharna): DharnaFill {
  return {
    name: view.stalledName,
    part: String(view.part),
    friend: view.waitingName,
  };
}

type Voice = { model: string; speaker: string };

const PUBLIC_MODEL = "bulbul:v4-flash";

const V4: Record<string, Voice> = {
  Holmes: { model: PUBLIC_MODEL, speaker: "tarun_te_narration" },
  Watson: { model: PUBLIC_MODEL, speaker: "venkat_te_narration" },
  "Helen Stoner": { model: PUBLIC_MODEL, speaker: "kavitha_te_conversation" },
  "Dr. Roylott": { model: "bulbul:v3", speaker: "varun" },
  Crowd: { model: PUBLIC_MODEL, speaker: "raviteja_te_narration" },
};

const V3: Record<string, Voice> = {
  Holmes: { model: "bulbul:v3", speaker: "shubh" },
  Watson: { model: "bulbul:v3", speaker: "ratan" },
  "Helen Stoner": { model: "bulbul:v3", speaker: "neha" },
  "Dr. Roylott": { model: "bulbul:v3", speaker: "varun" },
  Crowd: { model: "bulbul:v3", speaker: "ratan" },
};

export const DHARNA_SPEAKERS = Object.keys(V4);

function envValue(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

/** Verified public voice for a character. Used as the retry when a configured override fails. */
export function publicVoiceForSpeaker(speaker: string): Voice {
  return { ...(V4[speaker] ?? V4.Holmes) };
}

/**
 * Voice for a character, with optional server-only overrides:
 * - SARVAM_TTS_MODEL: model for every character (default bulbul:v4-flash; Dr. Roylott defaults to bulbul:v3).
 * - SARVAM_TTS_MODEL_ROYLOTT: model for Dr. Roylott only (wins over SARVAM_TTS_MODEL).
 * - SARVAM_TTS_SPEAKER: speaker for every character (default: the character's verified speaker).
 */
export function voiceForSpeaker(speaker: string): Voice {
  const customModel = envValue("SARVAM_TTS_MODEL");
  const customSpeaker = envValue("SARVAM_TTS_SPEAKER");

  if (customModel === "bulbul:v3" && !customSpeaker) {
    const v3 = V3[speaker] ?? V3.Holmes;
    return { ...v3 };
  }

  const base = publicVoiceForSpeaker(speaker);
  if (speaker === "Dr. Roylott") {
    return {
      model: envValue("SARVAM_TTS_MODEL_ROYLOTT") || customModel || base.model,
      speaker: customSpeaker || base.speaker,
    };
  }
  return {
    model: customModel || base.model,
    speaker: customSpeaker || base.speaker,
  };
}

export const CROWD_LAYERS: { model: string; speaker: string; delayMs: number; pitch: number }[] = [
  { model: PUBLIC_MODEL, speaker: "raviteja_te_narration", delayMs: 0, pitch: 1 },
  { model: PUBLIC_MODEL, speaker: "srinath_te_customer", delayMs: 220, pitch: 0.92 },
  { model: PUBLIC_MODEL, speaker: "pooja_te_conversation", delayMs: 420, pitch: 1.1 },
];
