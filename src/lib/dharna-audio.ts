import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  CROWD_LAYERS,
  publicVoiceForSpeaker,
  voiceForSpeaker,
  type DharnaLine,
} from "./dharna";

type WavPcm = {
  sampleRate: number;
  channels: number;
  bits: number;
  data: Buffer;
};

function parseWav(buf: Buffer): WavPcm | null {
  if (buf.length < 44 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
    return null;
  }
  let offset = 12;
  let sampleRate = 22050;
  let channels = 1;
  let bits = 16;
  let data: Buffer | null = null;
  while (offset + 8 <= buf.length) {
    const id = buf.toString("ascii", offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (id === "fmt ") {
      channels = buf.readUInt16LE(start + 2);
      sampleRate = buf.readUInt32LE(start + 4);
      bits = buf.readUInt16LE(start + 14);
    } else if (id === "data") {
      data = buf.subarray(start, Math.min(buf.length, start + size));
      break;
    }
    offset = start + size + (size % 2);
  }
  if (!data || bits !== 16 || channels < 1) return null;
  return { sampleRate, channels, bits, data };
}

function encodeWav(samples: Int16Array, sampleRate: number): Buffer {
  const dataSize = samples.length * 2;
  const out = Buffer.alloc(44 + dataSize);
  out.write("RIFF", 0);
  out.writeUInt32LE(36 + dataSize, 4);
  out.write("WAVE", 8);
  out.write("fmt ", 12);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(sampleRate, 24);
  out.writeUInt32LE(sampleRate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write("data", 36);
  out.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples.length; i++) out.writeInt16LE(samples[i], 44 + i * 2);
  return out;
}

function monoSamples(wav: WavPcm): Int16Array {
  const frames = Math.floor(wav.data.length / (2 * wav.channels));
  const out = new Int16Array(frames);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < wav.channels; c++) {
      sum += wav.data.readInt16LE((i * wav.channels + c) * 2);
    }
    out[i] = Math.round(sum / wav.channels);
  }
  return out;
}

function pitchShift(samples: Int16Array, pitch: number): Int16Array {
  if (Math.abs(pitch - 1) < 0.01) return samples;
  const outLen = Math.max(1, Math.round(samples.length / pitch));
  const out = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const src = i * pitch;
    const i0 = Math.floor(src);
    const i1 = Math.min(samples.length - 1, i0 + 1);
    const frac = src - i0;
    const a = samples[Math.min(i0, samples.length - 1)] ?? 0;
    const b = samples[i1] ?? 0;
    out[i] = Math.round(a + (b - a) * frac);
  }
  return out;
}

function mixCrowd(wavs: Buffer[]): Buffer | null {
  const layers = wavs.map((buf, i) => {
    const parsed = parseWav(buf);
    if (!parsed) return null;
    const shifted = pitchShift(monoSamples(parsed), CROWD_LAYERS[i]?.pitch ?? 1);
    const delay = Math.round(((CROWD_LAYERS[i]?.delayMs ?? 0) / 1000) * parsed.sampleRate);
    return { samples: shifted, delay, sampleRate: parsed.sampleRate };
  });
  if (layers.some((layer) => !layer)) return null;
  const ready = layers as { samples: Int16Array; delay: number; sampleRate: number }[];
  const sampleRate = ready[0].sampleRate;
  const length = Math.max(...ready.map((layer) => layer.delay + layer.samples.length));
  const mixed = new Int16Array(length);
  for (let i = 0; i < length; i++) {
    let sum = 0;
    for (const layer of ready) {
      const idx = i - layer.delay;
      if (idx >= 0 && idx < layer.samples.length) sum += layer.samples[idx] * 0.72;
    }
    mixed[i] = Math.max(-32767, Math.min(32767, Math.round(sum)));
  }
  return encodeWav(mixed, sampleRate);
}

async function sarvamTts(text: string, model: string, speaker: string, pace: number): Promise<Buffer> {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new Error("missing key");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const res = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: {
        "api-subscription-key": key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text,
        language_code: "te-IN",
        model,
        speaker,
        pace,
        output_audio_codec: "wav",
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    const body = await res.text();
    if (!res.ok) throw new Error(`tts ${res.status}`);
    const json = JSON.parse(body) as { audios?: string[] };
    const b64 = json.audios?.[0];
    if (!b64) throw new Error("empty audio");
    return Buffer.from(b64, "base64");
  } finally {
    clearTimeout(timer);
  }
}

function wavDurationSeconds(buf: Buffer): number {
  const parsed = parseWav(buf);
  if (!parsed) return 0;
  const bytesPerFrame = 2 * parsed.channels;
  return parsed.data.length / bytesPerFrame / parsed.sampleRate;
}

function paceFor(duration: number): number {
  if (duration >= 12) return 1;
  if (duration <= 0) return 1;
  return Math.max(0.5, Math.min(1, duration / 13.2));
}

async function synthOne(text: string, model: string, speaker: string): Promise<Buffer> {
  const first = await sarvamTts(text, model, speaker, 1);
  const pace = paceFor(wavDurationSeconds(first));
  if (pace >= 0.98) return first;
  return sarvamTts(text, model, speaker, pace);
}

function sameVoice(a: { model: string; speaker: string }, b: { model: string; speaker: string }) {
  return a.model === b.model && a.speaker === b.speaker;
}

/**
 * Synthesize with the configured voice. If a configured override (model or speaker)
 * fails, retry once with the character's verified public voice.
 */
async function synthWithRetry(
  text: string,
  speaker: string,
  configured: { model: string; speaker: string },
): Promise<Buffer> {
  try {
    return await synthOne(text, configured.model, configured.speaker);
  } catch (err) {
    const fallback = publicVoiceForSpeaker(speaker);
    if (sameVoice(configured, fallback)) throw err;
    console.error(
      "configured TTS voice failed, retrying public voice",
      err instanceof Error ? err.message : "error",
    );
    return synthOne(text, fallback.model, fallback.speaker);
  }
}

async function synthCrowd(text: string): Promise<Buffer> {
  const configuredModel = process.env.SARVAM_TTS_MODEL?.trim();
  const layers =
    configuredModel && configuredModel !== "bulbul:v3"
      ? CROWD_LAYERS.map((layer) => ({ ...layer, model: configuredModel }))
      : CROWD_LAYERS;
  const mix = async (use: typeof CROWD_LAYERS) => {
    const wavs = await Promise.all(use.map((layer) => synthOne(text, layer.model, layer.speaker)));
    const mixed = mixCrowd(wavs);
    if (!mixed) throw new Error("crowd mix failed");
    return mixed;
  };
  try {
    return await mix(layers);
  } catch (err) {
    if (layers === CROWD_LAYERS) throw err;
    console.error(
      "configured crowd TTS failed, retrying public voices",
      err instanceof Error ? err.message : "error",
    );
    return mix(CROWD_LAYERS);
  }
}

export async function synthesizeDharnaLine(line: DharnaLine, text: string): Promise<{ bytes: Buffer; contentType: string }> {
  return synthesizeForSpeaker(line.speaker, text);
}

export async function synthesizeForSpeaker(
  speaker: string,
  text: string,
): Promise<{ bytes: Buffer; contentType: string }> {
  if (speaker === "Crowd") {
    return { bytes: await synthCrowd(text), contentType: "audio/wav" };
  }
  const bytes = await synthWithRetry(text, speaker, voiceForSpeaker(speaker));
  return { bytes, contentType: "audio/wav" };
}

export async function fallbackDharnaAudio(lineId: string): Promise<Buffer> {
  const file = path.join(process.cwd(), "public", "audio", "dharna", `${lineId}.mp3`);
  return readFile(file);
}
