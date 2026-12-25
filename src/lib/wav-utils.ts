/**
 * Pure TypeScript WAV utilities (zero ffmpeg dependency — works in browser & Vercel serverless).
 */

export type ParsedWav = {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  pcm: Uint8Array;
};

export function parseWavBytes(bytes: Uint8Array): ParsedWav | null {
  if (bytes.length < 44) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const wave = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  if (riff !== "RIFF" || wave !== "WAVE") return null;

  let sampleRate = 24000;
  let channels = 1;
  let bitsPerSample = 16;
  let offset = 12;

  while (offset + 8 <= bytes.length) {
    const id = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3],
    );
    const size = view.getUint32(offset + 4, true);
    if (id === "fmt " && offset + 24 <= bytes.length) {
      channels = view.getUint16(offset + 10, true);
      sampleRate = view.getUint32(offset + 12, true);
      bitsPerSample = view.getUint16(offset + 22, true);
    } else if (id === "data") {
      const end = Math.min(bytes.length, offset + 8 + size);
      return {
        sampleRate,
        channels,
        bitsPerSample,
        pcm: bytes.subarray(offset + 8, end),
      };
    }
    offset += 8 + size + (size % 2);
  }
  return null;
}

export function buildWavBytes(
  pcm: Uint8Array,
  sampleRate = 24000,
  channels = 1,
  bitsPerSample = 16,
): Uint8Array {
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);
  const out = new Uint8Array(44 + pcm.length);
  const view = new DataView(out.buffer);

  out.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  view.setUint32(4, 36 + pcm.length, true);
  out.set([0x57, 0x41, 0x56, 0x45], 8); // WAVE
  out.set([0x66, 0x6d, 0x74, 0x20], 12); // fmt
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  out.set([0x64, 0x61, 0x74, 0x61], 36); // data
  view.setUint32(40, pcm.length, true);
  out.set(pcm, 44);
  return out;
}

/**
 * Concatenates multiple WAV buffers (from multi-sentence voice cloning) into one seamless WAV.
 */
export function concatWavBuffers(buffers: Uint8Array[], gapMs = 140): Uint8Array {
  if (buffers.length === 0) return new Uint8Array(0);
  if (buffers.length === 1) return buffers[0];

  const parsed = buffers.map(parseWavBytes).filter((p): p is ParsedWav => p !== null);
  if (parsed.length === 0) return buffers[0];

  const { sampleRate, channels, bitsPerSample } = parsed[0];
  const bytesPerSample = bitsPerSample / 8;
  const gapBytes = Math.round((gapMs / 1000) * sampleRate) * channels * bytesPerSample;
  const totalPcm =
    parsed.reduce((acc, p) => acc + p.pcm.length, 0) +
    gapBytes * Math.max(0, parsed.length - 1);

  const merged = new Uint8Array(totalPcm);
  let cursor = 0;
  for (let i = 0; i < parsed.length; i++) {
    merged.set(parsed[i].pcm, cursor);
    cursor += parsed[i].pcm.length;
    if (i < parsed.length - 1) cursor += gapBytes;
  }
  return buildWavBytes(merged, sampleRate, channels, bitsPerSample);
}

/**
 * Trims a WAV buffer to at most maxSeconds (e.g. 14.5s for Sarvam ref_audio 15s limit).
 */
export function trimWavSeconds(bytes: Uint8Array, maxSeconds = 14.5): Uint8Array {
  const parsed = parseWavBytes(bytes);
  if (!parsed) return bytes;
  const bytesPerSec = parsed.sampleRate * parsed.channels * (parsed.bitsPerSample / 8);
  const maxBytes = Math.floor(maxSeconds * bytesPerSec);
  if (parsed.pcm.length <= maxBytes) return bytes;
  const aligned = maxBytes - (maxBytes % (parsed.channels * (parsed.bitsPerSample / 8)));
  return buildWavBytes(
    parsed.pcm.subarray(0, aligned),
    parsed.sampleRate,
    parsed.channels,
    parsed.bitsPerSample,
  );
}

/**
 * Encodes Float32 PCM samples (browser AudioBuffer) to mono 16-bit WAV at targetRate (default 24000 Hz).
 */
export function encodeFloat32ToMonoWav(
  channels: Float32Array[],
  inputSampleRate: number,
  targetSampleRate = 24000,
): Uint8Array {
  const len = channels[0]?.length ?? 0;
  if (len === 0) return buildWavBytes(new Uint8Array(0), targetSampleRate, 1, 16);

  // Mix down to mono
  const mono = new Float32Array(len);
  const chCount = channels.length;
  for (let i = 0; i < len; i++) {
    let sum = 0;
    for (let c = 0; c < chCount; c++) sum += channels[c][i] ?? 0;
    mono[i] = sum / chCount;
  }

  // Linear resample to targetSampleRate
  const ratio = inputSampleRate / targetSampleRate;
  const outLen = Math.max(1, Math.round(len / ratio));
  const pcm = new Uint8Array(outLen * 2);
  const view = new DataView(pcm.buffer);

  for (let i = 0; i < outLen; i++) {
    const srcIdx = i * ratio;
    const i0 = Math.floor(srcIdx);
    const i1 = Math.min(len - 1, i0 + 1);
    const frac = srcIdx - i0;
    const sample = mono[i0] * (1 - frac) + mono[i1] * frac;
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }

  return buildWavBytes(pcm, targetSampleRate, 1, 16);
}
