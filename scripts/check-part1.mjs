#!/usr/bin/env node
// Usage: SARVAM_API_KEY=... node scripts/check-part1.mjs path/to/part1-recording.m4a
// Chunks audio longer than 25s into complete 16 kHz mono WAV files, transcribes
// each with saaras:v4 in translate mode, then asks sarvam-prism about the five
// verified Part 1 beats. Does not print the API key.

import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const API_KEY = process.env.SARVAM_API_KEY;
const audioPath = process.argv[2];
if (!API_KEY || !audioPath) {
  console.error("Usage: SARVAM_API_KEY=... node scripts/check-part1.mjs <audio-file>");
  process.exit(1);
}

const book = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "data", "speckled-band.json"), "utf8"),
);
const part1 = book.parts.find((p) => p.number === 1);
if (!part1 || part1.beats.length !== 5) {
  console.error("Part 1 beats missing from data/speckled-band.json");
  process.exit(1);
}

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

const QUESTIONS = {
  p1_fear: {
    type: "noul",
    instructions: "Did the speaker say that a woman (Helen Stoner) came to Holmes early, terrified or shaking with fear?",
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
    instructions: "Did the speaker say he controls her late mother's money and that a daughter who marries is owed a yearly sum from it?",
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

const PASS_AT = 0.6; // TUNE
const UNLOCK_AT = 4; // TUNE: events needed out of 5

function durationSeconds(path) {
  const out = execFileSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", path],
    { encoding: "utf8" },
  ).trim();
  const n = Number(out);
  if (!Number.isFinite(n)) throw new Error("Could not read audio duration");
  return n;
}

async function transcribe(wavPath, name) {
  const form = new FormData();
  form.append("file", new Blob([readFileSync(wavPath)], { type: "audio/wav" }), name);
  form.append("model", "saaras:v4");
  form.append("mode", "translate");
  form.append("keyterms", JSON.stringify(KEYTERMS));
  const res = await fetch("https://api.sarvam.ai/speech-to-text", {
    method: "POST",
    headers: { "api-subscription-key": API_KEY },
    body: form,
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`Saaras HTTP ${res.status}: ${body}`);
  const data = JSON.parse(body);
  return (data.transcript || "").trim();
}

const dir = mkdtempSync(join(tmpdir(), "btb-"));
try {
  const seconds = durationSeconds(audioPath);
  const ffmpegArgs = ["-y", "-i", audioPath, "-ac", "1", "-ar", "16000"];
  if (seconds > 25) {
    ffmpegArgs.push("-f", "segment", "-segment_time", "25", "-c:a", "pcm_s16le", join(dir, "chunk-%03d.wav"));
  } else {
    ffmpegArgs.push("-c:a", "pcm_s16le", join(dir, "chunk-000.wav"));
  }
  execFileSync("ffmpeg", ffmpegArgs, { stdio: "ignore" });

  const chunks = readdirSync(dir).filter((f) => f.endsWith(".wav")).sort();
  if (chunks.length === 0) throw new Error("ffmpeg produced no WAV chunks");
  console.log(`Audio: ${seconds.toFixed(2)}s, ${chunks.length} chunk(s)`);

  const transcripts = [];
  for (const file of chunks) {
    transcripts.push(await transcribe(join(dir, file), file));
  }
  const fullTranscript = transcripts.join(" ").trim();
  console.log("\nEnglish transcript:\n" + fullTranscript + "\n");

  const prismRes = await fetch("https://api.sarvam.ai/v2/systemone", {
    method: "POST",
    headers: { "api-subscription-key": API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "sarvam-prism", state: fullTranscript, questions: QUESTIONS }),
  });
  const prismBody = await prismRes.text();
  if (!prismRes.ok) throw new Error(`Prism HTTP ${prismRes.status}: ${prismBody}`);
  const prism = JSON.parse(prismBody);

  let passed = 0;
  for (const beat of part1.beats) {
    const ans = prism.answers?.[beat.id];
    const p = Number(ans?.noul);
    const ok = Number.isFinite(p) && p >= PASS_AT;
    if (ok) passed++;
    const shown = Number.isFinite(p) ? p.toFixed(4) : "missing";
    console.log(`${beat.id.padEnd(14)} ${shown}  ${ok ? "PASS" : "MISS"}  ${beat.claim}`);
  }
  console.log(`\nScore: ${passed}/5 (${passed >= UNLOCK_AT ? "UNLOCK" : "NUDGE"})`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
