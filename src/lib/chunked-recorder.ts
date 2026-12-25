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
  if (m.includes("mp4") || m.includes("aac") || m.includes("m4a")) return "m4a";
  if (m.includes("ogg") || m.includes("opus")) return "ogg";
  if (m.includes("wav")) return "wav";
  return "webm";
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
  private nextIndex = 0;
  private stopping = false;
  onAutoStop: (() => void) | null = null;

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    this.mimeType = pickMimeType() ?? "";
    this.startedAt = Date.now();
    this.stopping = false;
    this.finished = [];
    this.active = [];
    this.fullSlot = null;
    this.nextIndex = 0;
    this.fullSlot = this.createRecorderSlot(-1);
    this.launch(0);
    this.scheduleRotations();
    this.timers.push(
      window.setTimeout(() => {
        this.onAutoStop?.();
      }, MAX_MS),
    );
  }

  getStream(): MediaStream | null {
    return this.stream;
  }

  elapsedMs() {
    if (!this.startedAt) return 0;
    return Math.min(MAX_MS, Date.now() - this.startedAt);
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
      if (startNextAt >= MAX_MS) break;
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
    if (index + 1 > this.nextIndex) this.nextIndex = index + 1;
    this.nextIndex = Math.max(this.nextIndex, index);
  }

  async stopWithPlayback(): Promise<RecordingResult> {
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
    const [chunks, playback] = await Promise.all([
      Promise.all(pending.map((s) => s.stopped.then((c) => ({ ...c, index: s.index })))),
      playbackPromise,
    ]);
    for (const chunk of chunks) {
      if (chunk.blob.size > 0) {
        this.finished[chunk.index] = { blob: chunk.blob, mimeType: chunk.mimeType };
      }
    }
    this.active = [];
    this.fullSlot = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    const finalChunks = this.finished.filter(Boolean);
    return {
      chunks: finalChunks,
      playback: playback ?? finalChunks[0] ?? null,
    };
  }

  async stop(): Promise<AudioChunk[]> {
    const { chunks } = await this.stopWithPlayback();
    return chunks;
  }
}
