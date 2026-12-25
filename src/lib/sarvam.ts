import {
  KEYTERMS,
  PRISM_QUESTIONS,
  getPartBeats,
  type BookBeat,
} from "./book";
import { concatWavBuffers, trimWavSeconds } from "./wav-utils";

export const PASS_AT = 0.6;
export const CHALLENGE_MATCH_AT = 0.7;
export const CHALLENGE_MARGIN = 0.15;
export const MAX_CHUNKS = 8;
export const MAX_CHUNK_BYTES = 6_000_000;
export const MAX_PLAYBACK_BYTES = 16_000_000;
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
  codemixTranscript?: string;
  languageCode?: string;
  beats: BeatScore[];
  nudge: string | null;
  empty?: boolean;
};

export type BridgeOutcome = {
  needsBridge: boolean;
  sourceLanguage: string;
  codemixTranscript: string;
  englishText: string;
  bridgedWav: Uint8Array | null;
  voiceIdUsed: string | null;
  bridgeFallback: boolean;
  fallbackReason?: string;
};

export type ChallengeMatchOutcome = {
  matchedBeat: BookBeat | null;
  topScore: number;
  secondScore: number;
  scores: { id: string; probability: number }[];
  unsure: boolean;
};

const SLANG_LIST = [
  '- "లేపేసి" / "లేపేశాడు" / "లేపేసాడు" in a fight or revenge context = wiped them all out / finished them off / killed them all (NOT "woke them up").',
  '- "అరేయ్" / "అరే" / "ఒరేయ్" / "మావా" = hey bro / dude / man (casual friend-to-friend).',
  '- "పెళ్ళికొడుకులు" (about Penelope\'s suitors) = guys lined up to marry his wife / suitors.',
  '- "రాజయ్యి కూర్చున్నాడు" = sat right back down as king.',
  '- "బతికి బయటపడ్డాడు" = barely made it out alive.',
  '- "దిమ్మతిరిగిపోయింది" = blew his mind / left him stunned.',
  '- "చెప్పేసి" / "చేసేశాడు" = keep punchy, spoken, conversational.',
].join("\n");

export function extensionFor(type: string, name: string) {
  const lower = (type || name || "").toLowerCase();
  if (lower.includes("wav")) return "wav";
  if (lower.includes("mp4") || lower.includes("m4a") || lower.includes("aac")) return "mp4";
  if (lower.includes("ogg") || lower.includes("opus")) return "ogg";
  if (lower.includes("mpeg") || lower.includes("mp3")) return "mp3";
  return "webm";
}

export function safeAudioType(type: string, filename: string) {
  const lower = `${type} ${filename}`.toLowerCase();
  if (lower.includes("wav")) return "audio/wav";
  if (lower.includes("webm")) return "audio/webm";
  if (lower.includes("ogg")) return "audio/ogg";
  if (lower.includes("mpeg") || lower.includes("mp3")) return "audio/mpeg";
  if (lower.includes("aac") && !lower.includes("mp4")) return "audio/aac";
  if (lower.includes("mp4") || lower.includes("m4a")) return "audio/mp4";
  return "audio/wav";
}

export async function sarvamFetch(url: string, init: RequestInit, label: string) {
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

export async function transcribeChunk(
  file: Blob,
  filename: string,
  apiKey: string,
  mode: "codemix" | "translate" | "transcribe" = "codemix",
): Promise<{ transcript: string; languageCode: string }> {
  const form = new FormData();
  const clean = new Blob([await file.arrayBuffer()], {
    type: safeAudioType(file.type, filename),
  });
  form.append("file", clean, filename);
  form.append("model", "saaras:v4");
  form.append("mode", mode);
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
  const data = JSON.parse(body) as { transcript?: string; language_code?: string };
  return {
    transcript: (data.transcript || "").trim(),
    languageCode: (data.language_code || "unknown").trim(),
  };
}

/**
 * Locked Option B translation prompt (verified in commit f4e06c5).
 * No numeric word caps so sarvam-105b never burns its reasoning budget.
 */
export async function translateCodemixToEnglish(
  codemix: string,
  apiKey: string,
): Promise<string> {
  const body = await sarvamFetch(
    "https://api.sarvam.ai/v2/chat/completions",
    {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "sarvam-105b",
        max_tokens: 3500,
        temperature: 0.7,
        messages: [
          {
            role: "system",
            content: [
              "Translate a friend's spoken Indian-language book retelling into punchy, funny spoken English for voice cloning.",
              "Write like one friend cracking up another friend over chai — short, snappy beats, zero textbook words, tight comedic punchline at the end.",
              "Keep the exact facts, add nothing new, and use everyday words (e.g. 'guys trying to marry his wife', never 'suitors').",
              "Use this slang glossary:",
              SLANG_LIST,
              "Output only the spoken English lines. No quotes, no notes.",
            ].join("\n"),
          },
          { role: "user", content: codemix },
        ],
      }),
    },
    "Sarvam-105B",
  );
  const data = JSON.parse(body) as {
    choices?: { message?: { content?: string } }[];
  };
  return (data.choices?.[0]?.message?.content || "").trim().replace(/^["']|["']$/g, "");
}

/**
 * For Solo Trial "Now you try" when a judge speaks English -> translate to natural spoken Telugu.
 */
export async function translateEnglishToTelugu(
  english: string,
  apiKey: string,
): Promise<string> {
  const body = await sarvamFetch(
    "https://api.sarvam.ai/v2/chat/completions",
    {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "sarvam-105b",
        max_tokens: 3500,
        temperature: 0.6,
        messages: [
          {
            role: "system",
            content: [
              "Translate this short spoken English line into casual, natural spoken Telugu written in Telugu script.",
              "Sound like a friend talking over chai, not a textbook. Keep any common English words in Latin script if natural.",
              "Keep the exact meaning, add nothing new. Output only the Telugu line, no quotes or notes.",
            ].join("\n"),
          },
          { role: "user", content: english },
        ],
      }),
    },
    "Sarvam-105B-Te",
  );
  const data = JSON.parse(body) as {
    choices?: { message?: { content?: string } }[];
  };
  return (data.choices?.[0]?.message?.content || "").trim().replace(/^["']|["']$/g, "");
}

export function splitForCloning(text: string, maxChars = 900): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxChars) return [trimmed];
  const sentences = trimmed.match(/[^.!?।\n]+[.!?।\n]*\s*/g) || [trimmed];
  const out: string[] = [];
  let cur = "";
  for (const s of sentences) {
    if ((cur + s).length > maxChars && cur.trim()) {
      out.push(cur.trim());
      cur = s;
    } else {
      cur += s;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export async function createSavedVoice(params: {
  refWav: Uint8Array;
  name: string;
  language: string;
  apiKey: string;
}): Promise<string> {
  const trimmed = trimWavSeconds(params.refWav, 14.5);
  const form = new FormData();
  form.append("file", new Blob([trimmed.slice()], { type: "audio/wav" }), "ref.wav");
  form.append("name", params.name.slice(0, 48));
  form.append("language", params.language || "te-IN");
  const body = await sarvamFetch(
    "https://api.sarvam.ai/voices/create",
    {
      method: "POST",
      headers: { "api-subscription-key": params.apiKey },
      body: form,
    },
    "VoicesCreate",
  );
  const data = JSON.parse(body) as { data?: { voice_id?: string }; voice_id?: string };
  const voiceId = data.data?.voice_id || data.voice_id;
  if (!voiceId) throw new Error("VoicesCreate returned no voice_id");
  return voiceId;
}

export async function deleteSavedVoice(voiceId: string, apiKey: string): Promise<void> {
  if (!voiceId) return;
  try {
    await fetch(`https://api.sarvam.ai/voices/delete/${encodeURIComponent(voiceId)}`, {
      method: "DELETE",
      headers: { "api-subscription-key": apiKey },
    });
  } catch {
    // Best-effort cleanup
  }
}

export async function cloneTextToWav(params: {
  text: string;
  languageCode: "en-IN" | "te-IN";
  apiKey: string;
  voiceId?: string | null;
  refWav?: Uint8Array | null;
}): Promise<Uint8Array> {
  const { text, languageCode, apiKey, voiceId, refWav } = params;
  if (!voiceId && !refWav) {
    throw new Error("cloneTextToWav requires exactly one of voiceId or refWav");
  }
  const chunks = splitForCloning(text, 900);
  const wavParts: Uint8Array[] = [];
  const trimmedRef = !voiceId && refWav ? trimWavSeconds(refWav, 14.5) : null;

  for (const chunk of chunks) {
    const form = new FormData();
    // Strictly send ONLY ONE of voice_id or ref_audio
    if (voiceId) {
      form.append("voice_id", voiceId);
    } else if (trimmedRef) {
      form.append("ref_audio", new Blob([trimmedRef.slice()], { type: "audio/wav" }), "ref.wav");
    }
    form.append("text", chunk);
    form.append("language_code", languageCode);
    form.append("output_audio_codec", "wav");
    form.append("speech_sample_rate", "24000");

    const body = await sarvamFetch(
      "https://api.sarvam.ai/voices/clone",
      {
        method: "POST",
        headers: { "api-subscription-key": apiKey },
        body: form,
      },
      "VoicesClone",
    );
    const data = JSON.parse(body) as { audio_b64?: string; audio?: string };
    const b64 = data.audio_b64 || data.audio;
    if (!b64) throw new Error("VoicesClone returned empty audio");
    wavParts.push(new Uint8Array(Buffer.from(b64, "base64")));
  }

  return concatWavBuffers(wavParts, 140);
}

export async function scorePartBeats(params: {
  partNumber: number;
  englishTranscript: string;
  apiKey: string;
}): Promise<{ unlocked: boolean; passed: number; beats: BeatScore[]; nudge: string | null }> {
  const { partNumber, englishTranscript, apiKey } = params;
  const beats = getPartBeats(partNumber);
  const unlockAt = Math.max(1, beats.length - 1); // All-but-one rule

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
        state: englishTranscript,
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
  const unlocked = passed >= unlockAt;

  let nudge: string | null = null;
  if (!unlocked) {
    const missed = scored
      .map((s, idx) => ({ ...s, beat: beats[idx] }))
      .filter((s) => !s.passed)
      .sort((a, b) => a.probability - b.probability);
    nudge = missed[0]?.beat.nudge ?? "Tell a little more of what happened.";
  }

  return { unlocked, passed, beats: scored, nudge };
}

/**
 * Full Option B transcribe + translate (if non-English) + Prism beat check.
 */
export async function transcribeAndScore(params: {
  partNumber: number;
  files: File[];
  previousTranscript?: string;
  apiKey: string;
}): Promise<CheckOutcome> {
  const { partNumber, files, apiKey } = params;
  const previousTranscript = (params.previousTranscript || "").trim().slice(0, MAX_PREVIOUS);
  const beats = getPartBeats(partNumber);

  const results = await Promise.all(
    files.map((file, i) => {
      const ext = extensionFor(file.type, file.name);
      const filename = file.name && file.name.includes(".") ? file.name : `chunk-${i}.${ext}`;
      return transcribeChunk(file, filename, apiKey, "codemix");
    }),
  );

  const codemix = results.map((r) => r.transcript).filter(Boolean).join(" ").trim();
  const detectedLang = results.find((r) => r.languageCode && r.languageCode !== "unknown")?.languageCode || "en-IN";

  if (!codemix && !previousTranscript) {
    return {
      unlocked: false,
      passed: 0,
      transcript: "",
      codemixTranscript: "",
      languageCode: detectedLang,
      beats: beats.map((b) => ({ id: b.id, probability: 0, passed: false })),
      nudge: "I could not hear a telling. Can you tell it again?",
      empty: true,
    };
  }

  const isEnglish = detectedLang.toLowerCase().startsWith("en");
  let freshEnglish = codemix;
  if (!isEnglish && codemix) {
    freshEnglish = await translateCodemixToEnglish(codemix, apiKey);
  }
  const transcript = [previousTranscript, freshEnglish].filter(Boolean).join(" ").trim();

  const score = await scorePartBeats({
    partNumber,
    englishTranscript: transcript,
    apiKey,
  });

  return {
    ...score,
    transcript,
    codemixTranscript: codemix,
    languageCode: detectedLang,
  };
}

/**
 * Matches a spoken "Abaddham!" accusation against the part's stored beats using Prism.
 * Safe rule: highest score >= 0.7 AND clearly ahead of #2 (>= 0.15 margin), else unsure ("You two decide.").
 */
export async function matchChallengeBeat(params: {
  partNumber: number;
  accusationEnglish: string;
  apiKey: string;
}): Promise<ChallengeMatchOutcome> {
  const { partNumber, accusationEnglish, apiKey } = params;
  const beats = getPartBeats(partNumber);

  const questions: Record<string, { type: "noul"; instructions: string; criteria: { true: string; false: string } }> = {};
  for (const beat of beats) {
    const filmHint = beat.film ? ` (Film difference: ${beat.film})` : "";
    questions[beat.id] = {
      type: "noul",
      instructions: `Is the speaker challenging, contradicting, or calling out this specific story event? Event: ${beat.claim}${filmHint}`,
      criteria: {
        true: "The speaker is questioning or contradicting this specific event.",
        false: "The speaker is talking about a different event or something unrelated.",
      },
    };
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
        state: accusationEnglish,
        questions,
      }),
    },
    "PrismChallengeMatch",
  );

  const prism = JSON.parse(prismBody) as {
    answers?: Record<string, { noul?: number }>;
  };

  const scores = beats
    .map((b) => ({
      id: b.id,
      beat: b,
      probability:
        typeof prism.answers?.[b.id]?.noul === "number" ? prism.answers[b.id].noul! : 0,
    }))
    .sort((a, b) => b.probability - a.probability);

  const top = scores[0];
  const second = scores[1];
  const topScore = top?.probability ?? 0;
  const secondScore = second?.probability ?? 0;

  const confident =
    Boolean(top) &&
    topScore >= CHALLENGE_MATCH_AT &&
    topScore - secondScore >= CHALLENGE_MARGIN;

  return {
    matchedBeat: confident ? top.beat : null,
    topScore,
    secondScore,
    scores: scores.map((s) => ({ id: s.id, probability: s.probability })),
    unsure: !confident,
  };
}

/**
 * Checks whether the teller's telling actually matches the book's version of that beat.
 */
export async function verifyTellingMatchesBook(params: {
  beat: BookBeat;
  tellingEnglish: string;
  apiKey: string;
}): Promise<{ matches: boolean; probability: number }> {
  const { beat, tellingEnglish, apiKey } = params;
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
        state: tellingEnglish,
        questions: {
          matches_book: {
            type: "noul",
            instructions: `Does the teller's story match this book event? Book event: ${beat.claim}`,
            criteria: {
              true: "The teller's version matches this book event, even in casual or slang words.",
              false: "The teller contradicted this event or made up something different.",
            },
          },
        },
      }),
    },
    "PrismTellingVerify",
  );
  const prism = JSON.parse(prismBody) as { answers?: { matches_book?: { noul?: number } } };
  const probability = prism.answers?.matches_book?.noul ?? 0;
  return { matches: probability >= PASS_AT, probability };
}

/**
 * Compares the teller's spoken proof reading against the stored proofLine (in English or Telugu).
 * Accepts small ASR mistakes.
 */
export function verifyProofReading(expected: string, spoken: string): { matched: boolean; overlap: number } {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[.,!?;:"'()\[\]\-—–]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  const exp = norm(expected);
  const spk = norm(spoken);
  if (!exp || !spk) return { matched: false, overlap: 0 };

  const expTokens = exp.split(" ").filter((t) => t.length > 1);
  const spkSet = new Set(spk.split(" ").filter((t) => t.length > 1));
  if (expTokens.length === 0) return { matched: false, overlap: 0 };

  let hits = 0;
  for (const tok of expTokens) {
    if (spkSet.has(tok)) {
      hits++;
    } else {
      // Allow partial stem/character match for Telugu inflections & minor ASR slips
      for (const sTok of spkSet) {
        if (tok.length >= 4 && sTok.length >= 4 && (sTok.includes(tok.slice(0, 4)) || tok.includes(sTok.slice(0, 4)))) {
          hits += 0.8;
          break;
        }
      }
    }
  }
  const overlap = Math.min(1, hits / expTokens.length);
  return { matched: overlap >= 0.45, overlap };
}

export function mapSarvamError(err: unknown): { message: string; status: number } {
  const status = (err as { status?: number })?.status;
  if (status === 402) {
    return { message: "Sarvam credits ran out. Please try again later.", status: 502 };
  }
  if (status === 403 || status === 401) {
    return { message: "Sarvam rejected the server API key.", status: 502 };
  }
  if (status === 429) {
    return { message: "Sarvam is busy right now. Wait a few seconds and try again.", status: 429 };
  }
  return { message: "Could not reach Sarvam right now. Try again.", status: 502 };
}
