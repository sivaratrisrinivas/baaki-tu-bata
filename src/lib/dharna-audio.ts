import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { getDharnaLine, voiceForSpeaker } from "./dharna";

export function readSavedDharnaAudio(lineId: string): Buffer | null {
  if (!/^[a-z0-9-]+$/i.test(lineId)) return null;
  const mp3Path = join(process.cwd(), "public", "audio", "dharna", `${lineId}.mp3`);
  if (existsSync(mp3Path)) return readFileSync(mp3Path);
  return null;
}

export async function generateDharnaAudio(params: {
  lineId?: string;
  text?: string;
  speaker?: string;
}): Promise<{ buffer: Buffer; contentType: string } | null> {
  if (params.lineId && !params.text) {
    const saved = readSavedDharnaAudio(params.lineId);
    if (saved) return { buffer: saved, contentType: "audio/mpeg" };
  }

  const line = params.lineId ? getDharnaLine(params.lineId) : null;
  const text = (params.text || line?.text || "").trim().slice(0, 600);
  if (!text) return null;

  const speaker = params.speaker || line?.speaker || "Cyclops";
  const voice = voiceForSpeaker(speaker);
  const languageCode = line?.languageCode || (/[\u0C00-\u0C7F]/.test(text) ? "te-IN" : "en-IN");
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) {
    const fallback = line ? readSavedDharnaAudio(line.id) : null;
    return fallback ? { buffer: fallback, contentType: "audio/mpeg" } : null;
  }

  try {
    const res = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text,
        language_code: languageCode,
        model: voice.model,
        speaker: voice.speaker,
        pace: 1.02,
        output_audio_codec: "mp3",
      }),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
    const data = (await res.json()) as { audios?: string[] };
    const b64 = data.audios?.[0];
    if (!b64) throw new Error("Empty audio");
    return { buffer: Buffer.from(b64, "base64"), contentType: "audio/mpeg" };
  } catch {
    const fallback = line ? readSavedDharnaAudio(line.id) : null;
    return fallback ? { buffer: fallback, contentType: "audio/mpeg" } : null;
  }
}
