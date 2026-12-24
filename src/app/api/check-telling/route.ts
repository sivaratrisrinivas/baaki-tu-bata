import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NextResponse } from "next/server";

export const maxDuration = 60;

const PASS_AT = 0.6;
const UNLOCK_AT = 4;
const MAX_CHUNKS = 8;
const MAX_CHUNK_BYTES = 4_000_000;
const MAX_PREVIOUS = 20_000;

const KEYTERMS = [
  "Helen Stoner",
  "Dr Roylott",
  "Grimesby Roylott",
  "Sherlock Holmes",
  "Watson",
  "Calcutta",
  "Stoke Moran",
  "cheetah",
  "baboon",
];

type Beat = { id: string; claim: string; nudge: string };

type Book = {
  parts: { number: number; beats: Beat[] }[];
};

const QUESTIONS: Record<
  string,
  { type: "noul"; instructions: string; criteria: { true: string; false: string } }
> = {
  p1_fear: {
    type: "noul",
    instructions:
      "Did the speaker say that a woman (Helen Stoner) came to Holmes early, terrified or shaking with fear?",
    criteria: {
      true: "The speaker conveys this in any words, even roughly",
      false: "It is missing, contradicted or only hinted at",
    },
  },
  p1_roylott: {
    type: "noul",
    instructions: "Did the speaker say her stepfather is Dr Roylott, a violent or fierce man?",
    criteria: {
      true: "The speaker conveys this in any words, even roughly",
      false: "It is missing, contradicted or only hinted at",
    },
  },
  p1_calcutta: {
    type: "noul",
    instructions: "Did the speaker say he practised in Calcutta and was jailed for killing his butler?",
    criteria: {
      true: "The speaker conveys this in any words, even roughly",
      false: "It is missing, contradicted or only hinted at",
    },
  },
  p1_money: {
    type: "noul",
    instructions:
      "Did the speaker say he controls her late mother's money and that a daughter who marries is owed a yearly sum from it?",
    criteria: {
      true: "The speaker conveys this in any words, even roughly",
      false: "It is missing, contradicted or only hinted at",
    },
  },
  p1_animals: {
    type: "noul",
    instructions: "Did the speaker mention that a cheetah and a baboon roam his grounds?",
    criteria: {
      true: "The speaker conveys this in any words, even roughly",
      false: "It is missing, contradicted or only hinted at",
    },
  },
};

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function loadPart1(): Beat[] {
  const book = JSON.parse(
    readFileSync(join(process.cwd(), "data", "speckled-band.json"), "utf8"),
  ) as Book;
  const part = book.parts.find((p) => p.number === 1);
  if (!part || part.beats.length !== 5) {
    throw new Error("Part 1 beats missing");
  }
  return part.beats;
}

function extensionFor(type: string, name: string) {
  const lower = (type || name || "").toLowerCase();
  if (lower.includes("mp4") || lower.includes("m4a") || lower.includes("aac")) return "mp4";
  if (lower.includes("ogg") || lower.includes("opus")) return "ogg";
  if (lower.includes("wav")) return "wav";
  if (lower.includes("mpeg") || lower.includes("mp3")) return "mp3";
  return "webm";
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
  const err = new Error(`${label} HTTP ${lastStatus}`);
  (err as Error & { status?: number; detail?: string }).status = lastStatus;
  (err as Error & { status?: number; detail?: string }).detail = lastBody.slice(0, 400);
  throw err;
}

function safeAudioType(type: string, filename: string) {
  const lower = `${type} ${filename}`.toLowerCase();
  if (lower.includes("webm")) return "audio/webm";
  if (lower.includes("ogg")) return "audio/ogg";
  if (lower.includes("wav")) return "audio/wav";
  if (lower.includes("mpeg") || lower.includes("mp3")) return "audio/mpeg";
  if (lower.includes("aac") && !lower.includes("mp4")) return "audio/aac";
  if (lower.includes("mp4") || lower.includes("m4a")) return "audio/mp4";
  return "application/octet-stream";
}

async function transcribeChunk(file: Blob, filename: string, apiKey: string) {
  const form = new FormData();
  // Saaras rejects MIME types that include a codecs parameter, which browsers add.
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

export async function POST(request: Request) {
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) {
    return jsonError(
      "The check is not available yet. SARVAM_API_KEY is not set on the server.",
      503,
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError("Send the recording as multipart form data.", 400);
  }

  const partRaw = form.get("partNumber");
  const partNumber = partRaw == null || partRaw === "" ? 1 : Number(partRaw);
  if (partNumber !== 1) {
    return jsonError("Only Part 1 can be checked in this build.", 400);
  }

  const previousRaw = form.get("previousTranscript");
  const previousTranscript =
    typeof previousRaw === "string" ? previousRaw.trim().slice(0, MAX_PREVIOUS) : "";

  const files = [...form.getAll("chunks"), ...form.getAll("audio")].filter(
    (item): item is File => item instanceof File && item.size > 0,
  );
  if (files.length === 0) {
    return jsonError("No recording was received. Record again, or use the sample telling.", 400);
  }
  if (files.length > MAX_CHUNKS) {
    return jsonError("That recording is too long. Keep it under 2 minutes.", 400);
  }
  if (files.some((f) => f.size > MAX_CHUNK_BYTES)) {
    return jsonError("One audio piece is too large to check.", 400);
  }

  let beats: Beat[];
  try {
    beats = loadPart1();
  } catch {
    return jsonError("Part 1 story data could not be loaded.", 500);
  }

  try {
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
      return NextResponse.json({
        unlocked: false,
        passed: 0,
        transcript: "",
        beats: beats.map((b) => ({ id: b.id, probability: 0, passed: false })),
        nudge: "I could not hear a telling. Can you tell it again?",
        empty: true,
      });
    }

    const questions: Record<string, (typeof QUESTIONS)[string]> = {};
    for (const beat of beats) {
      const q = QUESTIONS[beat.id];
      if (!q) return jsonError("A Part 1 check question is missing.", 500);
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

    const scored = beats.map((beat) => {
      const p = Number(prism.answers?.[beat.id]?.noul);
      const probability = Number.isFinite(p) ? p : 0;
      return {
        id: beat.id,
        probability,
        passed: probability >= PASS_AT,
        nudge: beat.nudge,
      };
    });
    const passed = scored.filter((b) => b.passed).length;
    const unlocked = passed >= UNLOCK_AT;
    const missed = scored.find((b) => !b.passed);

    return NextResponse.json({
      unlocked,
      passed,
      transcript,
      beats: scored.map(({ id, probability, passed: ok }) => ({
        id,
        probability,
        passed: ok,
      })),
      nudge: unlocked ? null : (missed?.nudge ?? null),
    });
  } catch (err) {
    const status = (err as { status?: number }).status;
    if (status === 403) {
      return jsonError("Sarvam rejected the server key. The telling was not checked.", 502);
    }
    if (status === 402) {
      return jsonError("Sarvam credits are empty. The telling was not checked.", 502);
    }
    if (status === 429) {
      return jsonError("Sarvam is busy. Wait a moment and try again.", 503);
    }
    return jsonError("The telling could not be checked. Try again.", 502);
  }
}
