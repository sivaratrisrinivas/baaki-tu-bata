#!/usr/bin/env node
// Standalone Lego smoke test for the four public Sarvam endpoints.
// Usage: node scripts/test-sarvam-apis.mjs
// Reads SARVAM_API_KEY from the environment. Never prints the key.
// Optional: SARVAM_PREVIEW_TTS_MODEL and SARVAM_PREVIEW_TTS_SPEAKER to also
// try an unreleased TTS model without writing its name into this repo.

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const API_KEY = process.env.SARVAM_API_KEY;
if (!API_KEY) {
  console.error("SARVAM_API_KEY is not set");
  process.exit(1);
}

const results = [];

function record(name, status, detail) {
  results.push({ name, status, detail });
  console.log(`\n== ${name} ==`);
  console.log(`HTTP ${status}`);
  console.log(detail);
}

async function readJson(res) {
  const text = await res.text();
  try {
    return { text, json: JSON.parse(text) };
  } catch {
    return { text, json: null };
  }
}

const dir = mkdtempSync(join(tmpdir(), "btb-smoke-"));
try {
  // 1. Bulbul v4-flash makes a short clip we can feed to Saaras.
  const ttsFlash = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: { "api-subscription-key": API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      text: "हेलेन स्टोनर सुबह डर के मारे काँपती हुई आई।",
      language_code: "hi-IN",
      model: "bulbul:v4-flash",
      speaker: "shubh_enhi_ads",
    }),
  });
  const flash = await readJson(ttsFlash);
  const flashAudio = flash.json?.audios?.[0];
  record(
    "Bulbul bulbul:v4-flash speaker shubh_enhi_ads",
    ttsFlash.status,
    flashAudio
      ? `audios[0] base64 length ${flashAudio.length}, request_id ${flash.json.request_id ?? "none"}`
      : flash.text.slice(0, 500),
  );
  if (flashAudio) writeFileSync(join(dir, "flash.wav"), Buffer.from(flashAudio, "base64"));

  // 2. Bulbul v3 varun
  const ttsVarun = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: { "api-subscription-key": API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      text: "मैं इस कहानी का villain हूँ।",
      language_code: "hi-IN",
      model: "bulbul:v3",
      speaker: "varun",
    }),
  });
  const varun = await readJson(ttsVarun);
  const varunAudio = varun.json?.audios?.[0];
  record(
    "Bulbul bulbul:v3 speaker varun",
    ttsVarun.status,
    varunAudio
      ? `audios[0] base64 length ${varunAudio.length}, request_id ${varun.json.request_id ?? "none"}`
      : varun.text.slice(0, 500),
  );

  // 3. Saaras v4 translate, using the flash clip when we have it.
  let transcript = "";
  if (flashAudio) {
    const wav = join(dir, "flash-16k.wav");
    execFileSync("ffmpeg", ["-y", "-i", join(dir, "flash.wav"), "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", wav], {
      stdio: "ignore",
    });
    const form = new FormData();
    form.append("file", new Blob([readFileSync(wav)], { type: "audio/wav" }), "flash-16k.wav");
    form.append("model", "saaras:v4");
    form.append("mode", "translate");
    form.append("keyterms", JSON.stringify(["Helen Stoner"]));
    const stt = await fetch("https://api.sarvam.ai/speech-to-text", {
      method: "POST",
      headers: { "api-subscription-key": API_KEY },
      body: form,
    });
    const sttBody = await readJson(stt);
    transcript = (sttBody.json?.transcript || "").trim();
    record(
      "Saaras saaras:v4 mode=translate",
      stt.status,
      sttBody.json
        ? `transcript: ${transcript || "(empty)"} | language_code: ${sttBody.json.language_code ?? "none"}`
        : sttBody.text.slice(0, 500),
    );
  } else {
    record("Saaras saaras:v4 mode=translate", "skipped", "No Bulbul clip to transcribe");
  }

  // 4. Prism
  const state = transcript || "Helen Stoner came to Holmes early in the morning, shaking with fear.";
  const prismRes = await fetch("https://api.sarvam.ai/v2/systemone", {
    method: "POST",
    headers: { "api-subscription-key": API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "sarvam-prism",
      state,
      questions: {
        p1_fear: {
          type: "noul",
          instructions: "Did the speaker say that a woman came to Holmes very frightened?",
          criteria: {
            true: "The speaker conveys this in any words, even roughly",
            false: "It is missing, contradicted or only hinted at",
          },
        },
      },
    }),
  });
  const prism = await readJson(prismRes);
  const noul = prism.json?.answers?.p1_fear?.noul;
  record(
    "Prism sarvam-prism",
    prismRes.status,
    prism.json ? `answers.p1_fear.noul: ${noul}` : prism.text.slice(0, 500),
  );

  // 5. Sarvam 105B, reasoning off
  const chatRes = await fetch("https://api.sarvam.ai/v2/chat/completions", {
    method: "POST",
    headers: { "api-subscription-key": API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "sarvam-105b",
      messages: [{ role: "user", content: "Reply with exactly: ready" }],
      max_tokens: 256,
      reasoning_effort: null,
    }),
  });
  const chat = await readJson(chatRes);
  const content = chat.json?.choices?.[0]?.message?.content;
  const finish = chat.json?.choices?.[0]?.finish_reason;
  record(
    "Sarvam 105B sarvam-105b",
    chatRes.status,
    chat.json
      ? `content: ${JSON.stringify(content)} | finish_reason: ${finish ?? "none"}`
      : chat.text.slice(0, 500),
  );

  // 6. Optional unreleased TTS, configured only via env so the public repo stays unnamed.
  const previewModel = process.env.SARVAM_PREVIEW_TTS_MODEL;
  const previewSpeaker = process.env.SARVAM_PREVIEW_TTS_SPEAKER;
  if (previewModel && previewSpeaker) {
    const prev = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: { "api-subscription-key": API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        text: "तीन दिन से बैठा हूँ।",
        language_code: "hi-IN",
        model: previewModel,
        speaker: previewSpeaker,
      }),
    });
    const prevBody = await readJson(prev);
    const prevAudio = prevBody.json?.audios?.[0];
    record(
      "Unreleased TTS (from env)",
      prev.status,
      prevAudio
        ? `audios[0] base64 length ${prevAudio.length}, request_id ${prevBody.json.request_id ?? "none"}`
        : prevBody.text.slice(0, 500),
    );
  } else {
    console.log("\n== Unreleased TTS ==\nskipped (SARVAM_PREVIEW_TTS_MODEL / SARVAM_PREVIEW_TTS_SPEAKER not set)");
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}

const failed = results.filter((r) => r.status !== 200);
process.exit(failed.length ? 1 : 0);
