#!/usr/bin/env node
// Voice bridge A/B test for Baaki Tu Bata v2.
// Usage: node scripts/test-voice-bridge.mjs <path-to-telugu-audio> [output-dir]
//
// Option A: Saaras (saaras:v4, mode=translate) -> English.
// Option B: Saaras (saaras:v4, mode=codemix) -> Sarvam 105B translates with a Telugu slang glossary.
// Both English texts are spoken in the teller's cloned voice (POST /voices/clone, ref_audio, en-IN).
//
// Reads SARVAM_API_KEY from the environment. Never prints it. Node 20+, ffmpeg + ffprobe on PATH. Zero npm deps.

import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile, stat } from "node:fs/promises";
import path from "node:path";

const BASE = "https://api.sarvam.ai";
const KEYTERMS = ["Odysseus", "Penelope", "Telemachus", "Argos", "Scylla", "Circe", "Cyclops", "suitors"];
const SAARAS_MAX_S = 25; // REST limit is 30 s; stay under it.
const REF_MAX_S = 15;
const REF_MAX_BYTES = 10 * 1024 * 1024;
const CLONE_MAX_CHARS = 1000;

const SLANG_GLOSSARY = [
  ["లేపేసి / లేపేశాడు / లేపేశారు", "wiped them all out, finished every last one of them. NEVER \"woke them up\""],
  ["పెళ్ళికొడుకులు", "guys trying to marry his wife (mocking, funny — never textbook \"suitors\")"],
  ["అరేయ్ విను", "Dude, listen! / Bro, listen!"],
  ["అరేయ్ / ఒరేయ్", "Dude / Bro (casual, to a friend)"],
  ["మస్తు", "super, totally, awesome"],
  ["ఇగ / ఇక", "so, then, basically"],
  ["ఏంది / ఏంటి", "what even?"],
  ["కదా", "right?"],
  ["బాగా", "properly, really"],
  ["చంపేసి / చంపేశాడు", "took them out, killed them off"],
  ["ఉడాయించేసి / ఉడాయించాడు", "bolted, ran off, swiped it"],
  ["పీకేసి / పీకేశాడు", "yanked it out, pulled it off"],
  ["తెగ / తెగ నవ్వాడు", "laughed his head off"],
  ["సూటిగా", "straight up"],
  ["మామ / మావా", "bro, dude"],
  ["గురూ", "dude"],
  ["అసలు", "literally, even"],
  ["ఇంటి నిండా", "house full of"],
  ["రాజయ్యి కూర్చున్నాడు", "sits right back down as king"],
];

function die(msg) {
  console.error("ERROR: " + msg);
  process.exit(1);
}

const apiKey = process.env.SARVAM_API_KEY;
const input = process.argv[2];
const outDir = path.resolve(process.argv[3] || "bridge-out");
if (!input) die("Usage: node scripts/test-voice-bridge.mjs <path-to-telugu-audio> [output-dir]");
if (!apiKey) die("SARVAM_API_KEY is not set in the environment.");

function run(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: "utf8" });
  if (r.status !== 0) die(cmd + " failed: " + (r.stderr || "").slice(-600));
  return r.stdout;
}

function durationOf(file) {
  return Number(run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).trim());
}

function wavInfo(file) {
  const out = run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,sample_rate,channels:format=duration,size", "-of", "json", file]);
  const j = JSON.parse(out);
  const s = j.streams?.[0] || {};
  return {
    codec: s.codec_name,
    sampleRate: Number(s.sample_rate),
    channels: s.channels,
    durationSec: Number(Number(j.format?.duration).toFixed(3)),
    bytes: Number(j.format?.size),
  };
}

async function sarvam(url, init, label) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const t0 = Date.now();
    const res = await fetch(url, { ...init, headers: { "api-subscription-key": apiKey, ...(init.headers || {}) } });
    const body = await res.text();
    if (res.status === 429 && attempt < 2) {
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
      continue;
    }
    if (!res.ok) throw new Error(label + " HTTP " + res.status + ": " + body.slice(0, 400));
    return { status: res.status, json: JSON.parse(body), ms: Date.now() - t0 };
  }
  throw new Error(label + " rate limited");
}

async function saaras(wavPath, mode) {
  const form = new FormData();
  form.append("file", new Blob([await readFile(wavPath)], { type: "audio/wav" }), path.basename(wavPath));
  form.append("model", "saaras:v4");
  form.append("mode", mode);
  form.append("keyterms", JSON.stringify(KEYTERMS));
  const r = await sarvam(BASE + "/speech-to-text", { method: "POST", body: form }, "Saaras " + mode);
  return { text: String(r.json.transcript || "").trim(), language: r.json.language_code ?? null, status: r.status, ms: r.ms };
}

async function translateWith105b(codemixText) {
  const glossary = SLANG_GLOSSARY.map(([te, en]) => "- " + te + " = " + en).join("\n");
  const system = [
    "You translate a casual Telugu voice note into spoken, funny, friend-to-friend English—like you're gossiping over chai, NOT writing a schoolbook summary.",
    "Rules:",
    "- Nail the comedic timing and punchline. Keep it super short, snappy, and spoken — like a friend spilling tea. Plain commas, periods, and exclamation marks only, no em-dashes.",
    "- Ban stiff textbook or literary words (no \"suitors\", \"returned\", \"the whole lot\"). Use everyday spoken words friends actually say.",
    "- Add NO new plot facts, character names, or events that aren't in the Telugu.",
    "- Keep English words the speaker already said in English.",
    "- Read Telugu slang by its real street/comedy meaning using the glossary below.",
    "- Output ONLY the spoken English lines. No notes, no quotes, no labels.",
    "",
    "Telugu slang glossary:",
    glossary,
  ].join("\n");
  const r = await sarvam(
    BASE + "/v2/chat/completions",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "sarvam-105b",
        messages: [
          { role: "system", content: system },
          { role: "user", content: codemixText },
        ],
        max_tokens: 3500,
        reasoning_effort: "low",
        temperature: 0.55,
      }),
    },
    "Sarvam 105B",
  );
  const choice = r.json.choices?.[0] || {};
  let text = choice.message?.content;
  if (typeof text !== "string" || !text.trim()) {
    throw new Error("Sarvam 105B returned no content (finish_reason=" + choice.finish_reason + ")");
  }
  text = text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  text = text.replace(/^["'“”]+|["'“”]+$/g, "").trim();
  return {
    text,
    status: r.status,
    ms: r.ms,
    finishReason: choice.finish_reason ?? null,
    reasoningTokens: r.json.usage?.completion_tokens_details?.reasoning_tokens ?? null,
  };
}

function splitForClone(text) {
  const sentences = text.match(/[^.!?।]+[.!?।]+["'”’]?|[^.!?।]+$/g) || [text];
  const chunks = [];
  let cur = "";
  for (const raw of sentences) {
    const s = raw.trim();
    if (!s) continue;
    if (s.length > CLONE_MAX_CHARS) {
      if (cur) chunks.push(cur);
      cur = "";
      for (let i = 0; i < s.length; i += CLONE_MAX_CHARS) chunks.push(s.slice(i, i + CLONE_MAX_CHARS));
      continue;
    }
    if ((cur + " " + s).trim().length > CLONE_MAX_CHARS) {
      chunks.push(cur);
      cur = s;
    } else {
      cur = (cur + " " + s).trim();
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

async function cloneChunk(refPath, text) {
  const form = new FormData();
  // Explicit audio/wav type. No voice_id, no ref_text.
  form.append("ref_audio", new Blob([await readFile(refPath)], { type: "audio/wav" }), "ref-voice.wav");
  form.append("text", text);
  form.append("language_code", "en-IN");
  form.append("output_audio_codec", "wav");
  form.append("speech_sample_rate", "24000");
  const r = await sarvam(BASE + "/voices/clone", { method: "POST", body: form }, "Voice clone");
  const b64 = r.json.audio_b64 || r.json.audio;
  if (!b64) throw new Error("Voice clone returned no audio_b64");
  return { buf: Buffer.from(b64, "base64"), status: r.status, ms: r.ms, apiDuration: r.json.audio_duration ?? null };
}

async function cloneAll(refPath, text, label, workDir) {
  const chunks = splitForClone(text);
  const parts = [];
  const calls = [];
  for (let i = 0; i < chunks.length; i++) {
    const c = await cloneChunk(refPath, chunks[i]);
    const p = path.join(workDir, label + "-chunk-" + i + ".wav");
    await writeFile(p, c.buf);
    parts.push(p);
    calls.push({ chars: chunks[i].length, status: c.status, ms: c.ms, apiDuration: c.apiDuration });
  }
  const out = path.join(outDir, "out-" + label + ".wav");
  if (parts.length === 1) {
    await writeFile(out, await readFile(parts[0]));
  } else {
    const list = path.join(workDir, label + "-concat.txt");
    await writeFile(list, parts.map((p) => "file '" + p.replace(/'/g, "'\\''") + "'").join("\n"));
    run("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", list, "-c:a", "pcm_s16le", out]);
  }
  return { out, chunks, calls };
}

function slangVerdict(english) {
  const t = english.toLowerCase();
  const killed = /\b(kill|killed|killing|wipe|wiped|finish|finished|slaughter|slaughtered|took (them|everyone) out|destroy|destroyed|eliminate|eliminated|knock(ed)? (them|everyone) off)\b/.test(t);
  const woke = /\b(woke|wake|waking|woken|awoke|awaken|awakened|roused|raised them)\b/.test(t);
  if (killed && !woke) return "PASS (says killed / wiped out)";
  if (woke) return "FAIL (says woke up)";
  return "UNCLEAR (neither killed nor woke found; read it yourself)";
}

async function main() {
  await stat(input).catch(() => die("Input file not found: " + input));
  await mkdir(outDir, { recursive: true });
  const workDir = path.join(outDir, "work");
  await mkdir(workDir, { recursive: true });
  const timings = {};
  const tStart = Date.now();

  // 1. Convert.
  const clean = path.join(outDir, "clean-input.wav");
  run("ffmpeg", ["-y", "-v", "error", "-i", input, "-ac", "1", "-ar", "24000", "-c:a", "pcm_s16le", clean]);
  const total = durationOf(clean);

  const ref = path.join(outDir, "ref-voice.wav");
  run("ffmpeg", ["-y", "-v", "error", "-i", clean, "-t", String(REF_MAX_S), "-ac", "1", "-ar", "24000", "-c:a", "pcm_s16le", ref]);
  const refInfo = wavInfo(ref);
  if (refInfo.bytes > REF_MAX_BYTES) die("ref-voice.wav is over 10 MB");
  if (refInfo.durationSec < 5) console.warn("WARN: reference clip is under 5 s; cloning may fail or sound weak.");
  else if (refInfo.durationSec < 10) console.warn("WARN: reference clip is under 10 s; 10-15 s is recommended.");

  // Saaras chunks of <= 25 s.
  const chunks = [];
  if (total <= SAARAS_MAX_S) {
    chunks.push(clean);
  } else {
    const n = Math.ceil(total / SAARAS_MAX_S);
    const len = total / n;
    for (let i = 0; i < n; i++) {
      const p = path.join(workDir, "stt-chunk-" + i + ".wav");
      run("ffmpeg", ["-y", "-v", "error", "-ss", String(i * len), "-t", String(len), "-i", clean, "-ac", "1", "-ar", "24000", "-c:a", "pcm_s16le", p]);
      chunks.push(p);
    }
  }
  timings.convertMs = Date.now() - tStart;

  // 2. Option A.
  let t0 = Date.now();
  const aParts = [];
  const aCalls = [];
  for (const c of chunks) {
    const r = await saaras(c, "translate");
    aParts.push(r.text);
    aCalls.push({ status: r.status, ms: r.ms, language: r.language });
  }
  const textA = aParts.filter(Boolean).join(" ").trim();
  timings.optionA_sttMs = Date.now() - t0;

  // 3. Option B.
  t0 = Date.now();
  const bParts = [];
  const bCalls = [];
  for (const c of chunks) {
    const r = await saaras(c, "codemix");
    bParts.push(r.text);
    bCalls.push({ status: r.status, ms: r.ms, language: r.language });
  }
  const codemix = bParts.filter(Boolean).join(" ").trim();
  timings.optionB_sttMs = Date.now() - t0;
  if (!textA && !codemix) die("Saaras returned empty transcripts for both modes.");
  t0 = Date.now();
  const tr = codemix ? await translateWith105b(codemix) : { text: "", status: null, ms: 0 };
  const textB = tr.text;
  timings.optionB_translateMs = Date.now() - t0;

  // 4. Clone both.
  const result = { A: null, B: null };
  for (const [label, text] of [["A", textA], ["B", textB]]) {
    if (!text) {
      result[label] = { error: "empty English text" };
      continue;
    }
    t0 = Date.now();
    try {
      const c = await cloneAll(ref, text, label, workDir);
      result[label] = { file: c.out, chunks: c.chunks, calls: c.calls, info: wavInfo(c.out) };
    } catch (err) {
      result[label] = { error: err instanceof Error ? err.message : String(err) };
    }
    timings["clone" + label + "Ms"] = Date.now() - t0;
  }
  timings.totalMs = Date.now() - tStart;

  const comparison = {
    input: path.resolve(input),
    createdAt: new Date().toISOString(),
    cleanInput: { file: clean, ...wavInfo(clean) },
    reference: { file: ref, ...refInfo },
    saarasChunks: chunks.length,
    keyterms: KEYTERMS,
    optionA: { method: "saaras:v4 mode=translate", english: textA, slangTest: slangVerdict(textA), sttCalls: aCalls, clone: result.A },
    optionB: {
      method: "saaras:v4 mode=codemix -> sarvam-105b translate",
      codemixTranscript: codemix,
      english: textB,
      slangTest: slangVerdict(textB),
      sttCalls: bCalls,
      translate: { status: tr.status, ms: tr.ms, finishReason: tr.finishReason ?? null, reasoningTokens: tr.reasoningTokens ?? null },
      clone: result.B,
    },
    timingsMs: timings,
  };
  const cmpPath = path.join(outDir, "comparison.json");
  await writeFile(cmpPath, JSON.stringify(comparison, null, 2));

  console.log("Input: " + path.resolve(input) + " (" + total.toFixed(2) + " s, " + chunks.length + " Saaras chunk(s))");
  console.log("Reference: " + ref + " (" + refInfo.durationSec + " s, " + refInfo.bytes + " bytes)");
  console.log("");
  console.log("Option A [saaras:v4 translate]: " + textA);
  console.log("  slang test: " + slangVerdict(textA));
  console.log("Option B codemix transcript: " + codemix);
  console.log("Option B [codemix -> sarvam-105b]: " + textB);
  console.log("  slang test: " + slangVerdict(textB));
  console.log("");
  for (const label of ["A", "B"]) {
    const r = result[label];
    if (r?.file) console.log("out-" + label + ".wav: " + r.file + " (" + r.info.bytes + " bytes, " + r.info.durationSec + " s, " + r.info.sampleRate + " Hz)");
    else console.log("out-" + label + ".wav: FAILED - " + (r?.error || "unknown"));
  }
  console.log("comparison: " + cmpPath);
  console.log("timings (ms): " + JSON.stringify(timings));
}

main().catch((err) => die(err instanceof Error ? err.message : String(err)));
