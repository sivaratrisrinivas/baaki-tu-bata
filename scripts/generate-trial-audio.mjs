import { mkdir, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";

const key = process.env.SARVAM_API_KEY;
if (!key) {
  console.error("SARVAM_API_KEY missing");
  process.exit(1);
}

const root = path.resolve(import.meta.dirname, "..");
const trialDir = path.join(root, "public/audio/trial");
const samplesDir = path.join(root, "public/samples");
const tmpDir = "/tmp/trial-gen";
await mkdir(trialDir, { recursive: true });
await mkdir(samplesDir, { recursive: true });
await mkdir(tmpDir, { recursive: true });

async function tts({ text, language_code, model, speaker, pace = 1 }) {
  const res = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: { "api-subscription-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      language_code,
      model,
      speaker,
      pace,
      output_audio_codec: "wav",
    }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`TTS ${model}/${speaker} HTTP ${res.status}: ${body.slice(0, 400)}`);
  const json = JSON.parse(body);
  const b64 = json.audios?.[0];
  if (!b64) throw new Error("no audio");
  return Buffer.from(b64, "base64");
}

function durationOf(file) {
  const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" });
  return Number(r.stdout.trim());
}

function toMp3(wavPath, mp3Path) {
  const r = spawnSync("ffmpeg", ["-y", "-i", wavPath, "-codec:a", "libmp3lame", "-q:a", "4", mp3Path], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr.slice(-400));
}

// 1. Ravi's Telangana-slang Tinglish Part 2 voice note (~18-20s, zero spoilers of Parts 3-6)
const part2Text =
  "అరేయ్, Part 2 మస్తు scary ఉంది! Julia రాత్రి whistle వినిపించిందా అని Helen ని అడిగింది. ఆ రాత్రే Julia అరిచి చనిపోయింది, లాస్ట్ మాట speckled band అన్నది. కానీ door లోపల lock ఉంది, windows barred! ఇప్పుడు Helen కు పెళ్లి fix అయి Julia room కి మారింది, రాత్రి ఆ same whistle వినిపించింది! ఇగ Part 3 నువ్వు చెప్పు!";

const part2Wav = path.join(tmpDir, "friend-part2.wav");
const part2Buf = await tts({
  text: part2Text,
  language_code: "te-IN",
  model: "bulbul:v4-flash",
  speaker: "raviteja_te_narration",
  pace: 1.15,
});
await writeFile(part2Wav, part2Buf);
const part2Mp3 = path.join(trialDir, "friend-part2.mp3");
toMp3(part2Wav, part2Mp3);
console.log("friend-part2.mp3 duration:", durationOf(part2Mp3).toFixed(2) + "s");

// 2. Confident Part 1 bluff sample (~6s) for silent-laptop judge testing
const bluffText =
  "Yeah, I read Part 1. Sherlock Holmes walked down Baker Street, drank tea, and solved a theft in London.";
const bluffWav = path.join(tmpDir, "part1-bluff.wav");
const bluffBuf = await tts({
  text: bluffText,
  language_code: "en-IN",
  model: "bulbul:v3",
  speaker: "varun",
  pace: 1.15,
});
await writeFile(bluffWav, bluffBuf);
const bluffMp3 = path.join(samplesDir, "part1-bluff.mp3");
toMp3(bluffWav, bluffMp3);
console.log("part1-bluff.mp3 duration:", durationOf(bluffMp3).toFixed(2) + "s");
