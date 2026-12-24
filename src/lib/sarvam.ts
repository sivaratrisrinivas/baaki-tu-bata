import { KEYTERMS, PRISM_QUESTIONS, getPartBeats } from "./book";

export const PASS_AT = 0.6;
export const UNLOCK_AT = 4;
export const MAX_CHUNKS = 8;
export const MAX_CHUNK_BYTES = 4_000_000;
export const MAX_PLAYBACK_BYTES = 12_000_000;
export const MAX_PREVIOUS = 20_000;

export type BeatScore = {
  id: string;
  probability: number;
  passed: boolean;
};

export type CheckOutcome = {
  unlocked: boolean;
  passed: number;
  transcript: string;
  beats: BeatScore[];
  nudge: string | null;
  empty?: boolean;
};

export function extensionFor(type: string, name: string) {
  const lower = (type || name || "").toLowerCase();
  if (lower.includes("mp4") || lower.includes("m4a") || lower.includes("aac")) return "mp4";
  if (lower.includes("ogg") || lower.includes("opus")) return "ogg";
  if (lower.includes("wav")) return "wav";
  if (lower.includes("mpeg") || lower.includes("mp3")) return "mp3";
  return "webm";
}

export function safeAudioType(type: string, filename: string) {
  const lower = `${type} ${filename}`.toLowerCase();
  if (lower.includes("webm")) return "audio/webm";
  if (lower.includes("ogg")) return "audio/ogg";
  if (lower.includes("wav")) return "audio/wav";
  if (lower.includes("mpeg") || lower.includes("mp3")) return "audio/mpeg";
  if (lower.includes("aac") && !lower.includes("mp4")) return "audio/aac";
  if (lower.includes("mp4") || lower.includes("m4a")) return "audio/mp4";
  return "application/octet-stream";
}

async function sarvamFetch(url: string, init: RequestInit, label: string) {
  let lastStatus = 0;
  let lastBody = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(url, init);
    const body = await res.text();
    if (res.ok) return body;
    lastStatus = res.status;
    lastBody = body;
    if (res.status !== 429 || attempt === 1) break;
    await new Promise((r) => setTimeout(r, 1500));
  }
  const err = new Error(`${label} HTTP ${lastStatus}`) as Error & {
    status?: number;
    detail?: string;
  };
  err.status = lastStatus;
  err.detail = lastBody.slice(0, 400);
  throw err;
}

async function transcribeChunk(file: Blob, filename: string, apiKey: string) {
  const form = new FormData();
  const clean = new Blob([await file.arrayBuffer()], {
    type: safeAudioType(file.type, filename),
  });
  form.append("file", clean, filename);
  form.append("model", "saaras:v4");
  form.append("mode", "translate");
  form.append("keyterms", JSON.stringify(KEYTERMS));
  const body = await sarvamFetch(
    "https://api.sarvam.ai/speech-to-text",
    {
      method: "POST",
      headers: { "api-subscription-key": apiKey },
      body: form,
    },
    "Saaras",
  );
  const data = JSON.parse(body) as { transcript?: string };
  return (data.transcript || "").trim();
}

export async function transcribeAndScore(params: {
  partNumber: number;
  files: File[];
  previousTranscript?: string;
  apiKey: string;
}): Promise<CheckOutcome> {
  const { partNumber, files, apiKey } = params;
  const previousTranscript = (params.previousTranscript || "").trim().slice(0, MAX_PREVIOUS);
  const beats = getPartBeats(partNumber);

  const transcripts = await Promise.all(
    files.map((file, i) => {
      const ext = extensionFor(file.type, file.name);
      const filename = file.name && file.name.includes(".") ? file.name : `chunk-${i}.${ext}`;
      return transcribeChunk(file, filename, apiKey);
    }),
  );

  const fresh = transcripts.filter(Boolean).join(" ").trim();
  const transcript = [previousTranscript, fresh].filter(Boolean).join(" ").trim();

  if (!transcript) {
    return {
      unlocked: false,
      passed: 0,
      transcript: "",
      beats: beats.map((b) => ({ id: b.id, probability: 0, passed: false })),
      nudge: "I could not hear a telling. Can you tell it again?",
      empty: true,
    };
  }

  const questions: Record<string, (typeof PRISM_QUESTIONS)[string]> = {};
  for (const beat of beats) {
    const q = PRISM_QUESTIONS[beat.id];
    if (!q) throw new Error(`Missing Prism question for ${beat.id}`);
    questions[beat.id] = q;
  }

  const prismBody = await sarvamFetch(
    "https://api.sarvam.ai/v2/systemone",
    {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "sarvam-prism",
        state: transcript,
        questions,
      }),
    },
    "Prism",
  );

  const prism = JSON.parse(prismBody) as {
    answers?: Record<string, { noul?: number }>;
  };

  const scored: BeatScore[] = beats.map((beat) => {
    const raw = prism.answers?.[beat.id]?.noul;
    const probability = typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
    return { id: beat.id, probability, passed: probability >= PASS_AT };
  });

  const passed = scored.filter((b) => b.passed).length;
  const unlocked = passed >= UNLOCK_AT;

  let nudge: string | null = null;
  if (!unlocked) {
    const missed = scored
      .map((s, idx) => ({ ...s, beat: beats[idx] }))
      .filter((s) => !s.passed)
      .sort((a, b) => a.probability - b.probability);
    nudge = missed[0]?.beat.nudge ?? "Tell a little more of what happened.";
  }

  return { unlocked, passed, transcript, beats: scored, nudge };
}

export function mapSarvamError(err: unknown): { message: string; status: number } {
  const status = (err as { status?: number })?.status;
  if (status === 402) {
    return { message: "Sarvam credits ran out. Please try again later.", status: 502 };
  }
  if (status === 403) {
    return { message: "Sarvam rejected the server API key.", status: 502 };
  }
  if (status === 429) {
    return { message: "Sarvam is busy right now. Wait a few seconds and try again.", status: 429 };
  }
  return { message: "Could not check the telling right now. Try again.", status: 502 };
}
