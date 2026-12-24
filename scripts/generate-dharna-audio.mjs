import { mkdir, writeFile, readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";

const key = process.env.SARVAM_API_KEY;
if (!key) {
  console.error("SARVAM_API_KEY missing");
  process.exit(1);
}

const root = path.resolve(import.meta.dirname, "..");
const data = JSON.parse(await readFile(path.join(root, "data/dharna-lines.json"), "utf8"));
const outDir = path.join(root, "public/audio/dharna");
const tmpDir = "/tmp/dharna-gen";
await mkdir(outDir, { recursive: true });
await mkdir(tmpDir, { recursive: true });

const voices = {
  Holmes: { model: "bulbul:v4-flash", speaker: "tarun_te_narration" },
  Watson: { model: "bulbul:v4-flash", speaker: "venkat_te_narration" },
  "Helen Stoner": { model: "bulbul:v4-flash", speaker: "kavitha_te_conversation" },
  "Dr. Roylott": { model: "bulbul:v3", speaker: "varun" },
};

function fill(text) {
  return text
    .replaceAll("{name}", data.fallbackFill.name)
    .replaceAll("{part}", data.fallbackFill.part)
    .replaceAll("{friend}", data.fallbackFill.friend);
}

async function tts(text, model, speaker, pace = 1) {
  const res = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: { "api-subscription-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      language_code: "te-IN",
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

function paceFor(durationAtNatural) {
  if (durationAtNatural >= 12) return 1;
  return Math.max(0.5, Math.min(1, Number((durationAtNatural / 13.2).toFixed(2))));
}

function durationOf(file) {
  const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" });
  return Number(r.stdout.trim());
}

function toMp3(wavPath, mp3Path) {
  const r = spawnSync("ffmpeg", ["-y", "-i", wavPath, "-codec:a", "libmp3lame", "-q:a", "4", mp3Path], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr.slice(-400));
}

async function synthToTarget(text, model, speaker, wavPath) {
  let buf = await tts(text, model, speaker, 1);
  await writeFile(wavPath, buf);
  const natural = durationOf(wavPath);
  const pace = paceFor(natural);
  if (pace < 0.98) {
    buf = await tts(text, model, speaker, pace);
    await writeFile(wavPath, buf);
  }
  return { pace, natural, final: durationOf(wavPath) };
}

for (const line of data.lines) {
  const text = fill(line.text);
  if (line.speaker === "Crowd") {
    const layers = [
      { model: "bulbul:v4-flash", speaker: "raviteja_te_narration", delay: 0, pitch: 1.0 },
      { model: "bulbul:v4-flash", speaker: "srinath_te_customer", delay: 220, pitch: 0.92 },
      { model: "bulbul:v4-flash", speaker: "pooja_te_conversation", delay: 420, pitch: 1.1 },
    ];
    const inputs = [];
    let crowdPace = 1;
    for (let i = 0; i < layers.length; i++) {
      const p = path.join(tmpDir, `crowd-${i}.wav`);
      if (i === 0) {
        const info = await synthToTarget(text, layers[i].model, layers[i].speaker, p);
        crowdPace = info.pace;
        console.log("crowd pace", crowdPace, "natural", info.natural.toFixed(2), "final", info.final.toFixed(2));
      } else {
        const buf = await tts(text, layers[i].model, layers[i].speaker, crowdPace);
        await writeFile(p, buf);
      }
      inputs.push(p);
      console.log("crowd layer", i, layers[i].speaker);
    }
    const mixed = path.join(tmpDir, "crowd.wav");
    const filters = layers.map((layer, i) => {
      const rate = Math.round(22050 * layer.pitch);
      return `[${i}:a]asetrate=${rate},aresample=22050,adelay=${layer.delay}|${layer.delay},volume=0.9[a${i}]`;
    }).join(";");
    const mix = `${filters};[a0][a1][a2]amix=inputs=3:duration=longest:normalize=0,alimiter=limit=0.95[out]`;
    const r = spawnSync("ffmpeg", ["-y", "-i", inputs[0], "-i", inputs[1], "-i", inputs[2], "-filter_complex", mix, "-map", "[out]", mixed], { encoding: "utf8" });
    if (r.status !== 0) throw new Error(r.stderr.slice(-800));
    toMp3(mixed, path.join(outDir, "12.mp3"));
    console.log("wrote 12 crowd");
    continue;
  }
  const voice = voices[line.speaker];
  const wav = path.join(tmpDir, `${line.id}.wav`);
  const info = await synthToTarget(text, voice.model, voice.speaker, wav);
  toMp3(wav, path.join(outDir, `${line.id}.mp3`));
  console.log("wrote", line.id, line.speaker, voice.model, voice.speaker, "pace", info.pace, "dur", info.final.toFixed(2));
}
