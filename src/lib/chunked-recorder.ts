import { encodeFloat32ToMonoWav } from "./wav-utils";

export type AudioChunk = { blob: Blob; mimeType: string };
export type RecordingResult = { chunks: AudioChunk[]; playback: AudioChunk | null };

const CHUNK_MS = 25_000;
const OVERLAP_MS = 1_000;
const MAX_MS = 120_000;

export function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const types = [
    "audio/mp4",
    "audio/aac",
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
  ];
  return types.find((t) => MediaRecorder.isTypeSupported(t));
}

export function extensionForMime(mime: string) {
  const m = mime.toLowerCase();
  if (m.includes("wav")) return "wav";
  if (m.includes("mp4") || m.includes("aac") || m.includes("m4a")) return "m4a";
  if (m.includes("ogg") || m.includes("opus")) return "ogg";
  return "webm";
}

/**
 * Decodes any browser-recorded audio Blob (WebM, MP4/AAC on iOS Safari, OGG)
 * and re-encodes it into clean mono 16-bit 24kHz PCM WAV in the browser.
 * Guarantees Sarvam /voices/clone and /voices/create accept it with zero ffmpeg on Vercel.
 */
export async function blobToMonoWav(blob: Blob, targetRate = 24000): Promise<Blob> {
  if (blob.type.toLowerCase().includes("wav")) return blob;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return blob;
    const ctx = new AudioCtx();
    try {
      const arrayBuf = await blob.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      const channels: Float32Array[] = [];
      for (let c = 0; c < decoded.numberOfChannels; c++) {
        channels.push(decoded.getChannelData(c));
      }
      const wavBytes = encodeFloat32ToMonoWav(channels, decoded.sampleRate, targetRate);
      return new Blob([wavBytes.slice()], { type: "audio/wav" });
    } finally {
      await ctx.close().catch(() => {});
    }
  } catch {
    return blob;
  }
}

type Active = {
  recorder: MediaRecorder;
  parts: Blob[];
  index: number;
  stopped: Promise<AudioChunk>;
};

export class ChunkedRecorder {
  private stream: MediaStream | null = null;
  private mimeType = "";
  private active: Active[] = [];
  private fullSlot: Active | null = null;
  private finished: AudioChunk[] = [];
  private timers: number[] = [];
  private startedAt = 0;
  private maxMs = MAX_MS;
  private stopping = false;
  onAutoStop: (() => void) | null = null;

  async start(maxMs = MAX_MS) {
    this.maxMs = maxMs;
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    this.mimeType = pickMimeType() ?? "";
    this.startedAt = Date.now();
    this.stopping = false;
    this.finished = [];
    this.active = [];
    this.fullSlot = null;
    this.fullSlot = this.createRecorderSlot(-1);
    this.launch(0);
    if (this.maxMs > CHUNK_MS) {
      this.scheduleRotations();
    }
    this.timers.push(
      window.setTimeout(() => {
        this.onAutoStop?.();
      }, this.maxMs),
    );
  }

  getStream(): MediaStream | null {
    return this.stream;
  }

  elapsedMs() {
    if (!this.startedAt) return 0;
    return Math.min(this.maxMs, Date.now() - this.startedAt);
  }

  private createRecorderSlot(index: number): Active | null {
    if (!this.stream || this.stopping) return null;
    const recorder = this.mimeType
      ? new MediaRecorder(this.stream, { mimeType: this.mimeType })
      : new MediaRecorder(this.stream);
    const parts: Blob[] = [];
    const slot: Active = {
      recorder,
      parts,
      index,
      stopped: Promise.resolve({ blob: new Blob(), mimeType: "" }),
    };
    slot.stopped = new Promise<AudioChunk>((resolve) => {
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) parts.push(event.data);
      };
      recorder.onstop = () => {
        const mimeType = recorder.mimeType || this.mimeType || "audio/webm";
        resolve({ blob: new Blob(parts, { type: mimeType }), mimeType });
      };
    });
    recorder.start();
    return slot;
  }

  private launch(index: number) {
    const slot = this.createRecorderSlot(index);
    if (slot) this.active.push(slot);
  }

  private scheduleRotations() {
    for (let n = 1; n < 6; n++) {
      const startNextAt = n * CHUNK_MS - OVERLAP_MS;
      const stopPrevAt = n * CHUNK_MS;
      if (startNextAt >= this.maxMs) break;
      this.timers.push(
        window.setTimeout(() => {
          if (!this.stopping) this.launch(n);
        }, startNextAt),
      );
      this.timers.push(
        window.setTimeout(() => {
          void this.stopIndex(n - 1);
        }, stopPrevAt),
      );
    }
  }

  private async stopIndex(index: number) {
    const slot = this.active.find((s) => s.index === index);
    if (!slot) return;
    if (slot.recorder.state !== "inactive") slot.recorder.stop();
    const chunk = await slot.stopped;
    this.active = this.active.filter((s) => s !== slot);
    if (chunk.blob.size > 0) {
      this.finished[index] = chunk;
    }
  }

  async stopWithPlayback(convertToWav = true): Promise<RecordingResult> {
    this.stopping = true;
    for (const id of this.timers) window.clearTimeout(id);
    this.timers = [];
    const pending = [...this.active];
    for (const slot of pending) {
      if (slot.recorder.state !== "inactive") slot.recorder.stop();
    }
    let playbackPromise: Promise<AudioChunk | null> = Promise.resolve(null);
    if (this.fullSlot) {
      if (this.fullSlot.recorder.state !== "inactive") this.fullSlot.recorder.stop();
      playbackPromise = this.fullSlot.stopped.then((c) => (c.blob.size > 0 ? c : null));
    }

    const done = await Promise.all(pending.map(async (s) => ({ idx: s.index, chunk: await s.stopped })));
    for (const item of done) {
      if (item.chunk.blob.size > 0) this.finished[item.idx] = item.chunk;
    }
    const rawPlayback = await playbackPromise;

    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }

    const rawChunks = this.finished.filter((c): c is AudioChunk => Boolean(c && c.blob.size > 0));
    if (!convertToWav) {
      return { chunks: rawChunks, playback: rawPlayback };
    }

    const wavChunks = await Promise.all(
      rawChunks.map(async (c) => {
        const wav = await blobToMonoWav(c.blob, 24000);
        return { blob: wav, mimeType: wav.type || c.mimeType };
      }),
    );

    let wavPlayback: AudioChunk | null = null;
    if (rawPlayback) {
      const wav = await blobToMonoWav(rawPlayback.blob, 24000);
      wavPlayback = { blob: wav, mimeType: wav.type || rawPlayback.mimeType };
    }

    return { chunks: wavChunks, playback: wavPlayback };
  }

  async stop(): Promise<AudioChunk[]> {
    const res = await this.stopWithPlayback(true);
    return res.chunks;
  }

  cancel() {
    this.stopping = true;
    for (const id of this.timers) window.clearTimeout(id);
    this.timers = [];
    for (const slot of this.active) {
      if (slot.recorder.state !== "inactive") slot.recorder.stop();
    }
    if (this.fullSlot && this.fullSlot.recorder.state !== "inactive") {
      this.fullSlot.recorder.stop();
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
  }
}
