import linesFile from "../../data/dharna-lines.json";
import { getAvailableCastForPart, readerForPart } from "./book";
import type { RoomRow } from "./supabase";

export type DharnaStage = 1 | 2 | 3;

export type DharnaLine = {
  id: string;
  stage: DharnaStage;
  speaker: string;
  minPart: number;
  languageCode: "en-IN" | "te-IN";
  model: string;
  speakerVoice: string;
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

export function getLinesForPart(partNumber: number): DharnaLine[] {
  const met = new Set(getAvailableCastForPart(partNumber));
  const filtered = DHARNA_LINES.filter((l) => met.has(l.speaker));
  return filtered.length > 0 ? filtered : DHARNA_LINES.filter((l) => l.speaker === "Cyclops");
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
  availableCast: string[];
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
    availableCast: getAvailableCastForPart(room.current_part),
  };
}

export function fillFromPublic(view: PublicDharna): DharnaFill {
  return {
    name: view.stalledName,
    part: String(view.part),
    friend: view.waitingName,
  };
}

type Voice = { model: string; speaker: string; languageCode: "en-IN" | "te-IN" };

const VOICES: Record<string, Voice> = {
  Cyclops: { model: "bulbul:v3", speaker: "varun", languageCode: "en-IN" },
  Circe: { model: "bulbul:v4-flash", speaker: "kavitha_te_conversation", languageCode: "te-IN" },
  Argos: { model: "bulbul:v4-flash", speaker: "tarun_te_narration", languageCode: "te-IN" },
  Penelope: { model: "bulbul:v4-flash", speaker: "kavitha_te_conversation", languageCode: "en-IN" },
};

export const DHARNA_SPEAKERS = Object.keys(VOICES);

export function voiceForSpeaker(speaker: string): Voice {
  return { ...(VOICES[speaker] ?? VOICES.Cyclops) };
}

export function publicVoiceForSpeaker(speaker: string): Voice {
  return voiceForSpeaker(speaker);
}

export const CROWD_LAYERS: { model: string; speaker: string; delayMs: number; pitch: number }[] = [
  { model: "bulbul:v4-flash", speaker: "raviteja_te_narration", delayMs: 0, pitch: 1 },
  { model: "bulbul:v4-flash", speaker: "tarun_te_narration", delayMs: 220, pitch: 0.92 },
  { model: "bulbul:v4-flash", speaker: "kavitha_te_conversation", delayMs: 420, pitch: 1.1 },
];
