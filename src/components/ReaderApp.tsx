"use client";

import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/Logo";
import { ChunkedRecorder, extensionForMime, type AudioChunk } from "@/lib/chunked-recorder";

type BeatScore = { id: string; probability: number; passed: boolean };

type CheckResult = {
  unlocked: boolean;
  passed: number;
  transcript: string;
  beats: BeatScore[];
  nudge: string | null;
  error?: string;
};

type Screen = "read" | "tell";
type Phase = "idle" | "recording" | "checking" | "unlocked" | "nudge" | "error";

function formatTime(ms: number) {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function ReaderApp({ paragraphs }: { paragraphs: string[] }) {
  const [screen, setScreen] = useState<Screen>("read");
  const [phase, setPhase] = useState<Phase>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [filled, setFilled] = useState<boolean[]>([false, false, false, false, false]);
  const [message, setMessage] = useState("");
  const [micBlocked, setMicBlocked] = useState(false);
  const [adding, setAdding] = useState(false);
  const recorderRef = useRef<ChunkedRecorder | null>(null);
  const tickRef = useRef<number | null>(null);
  const transcriptRef = useRef("");

  useEffect(() => {
    return () => {
      if (tickRef.current) window.clearInterval(tickRef.current);
      void recorderRef.current?.stop();
    };
  }, []);

  function clearTick() {
    if (tickRef.current) window.clearInterval(tickRef.current);
    tickRef.current = null;
  }

  async function sendChunks(chunks: AudioChunk[], previousTranscript: string) {
    setPhase("checking");
    setMessage("");
    const form = new FormData();
    chunks.forEach((chunk, i) => {
      const ext = extensionForMime(chunk.mimeType || chunk.blob.type);
      form.append("chunks", chunk.blob, `chunk-${String(i).padStart(2, "0")}.${ext}`);
    });
    form.append("partNumber", "1");
    if (previousTranscript) form.append("previousTranscript", previousTranscript);

    try {
      const res = await fetch("/api/check-telling", { method: "POST", body: form });
      const data = (await res.json()) as CheckResult & { error?: string };
      if (!res.ok || data.error) {
        setPhase("error");
        setMessage(data.error || "The telling could not be checked. Try again.");
        return;
      }
      transcriptRef.current = data.transcript || previousTranscript;
      setResult(data);
      const next = [false, false, false, false, false];
      setFilled(next);
      const scores = data.beats ?? [];
      scores.forEach((beat, i) => {
        window.setTimeout(() => {
          setFilled((prev) => {
            const copy = [...prev];
            copy[i] = Boolean(beat.passed);
            return copy;
          });
        }, 180 * (i + 1));
      });
      window.setTimeout(() => {
        setPhase(data.unlocked ? "unlocked" : "nudge");
        setAdding(false);
      }, 180 * (scores.length + 1));
    } catch {
      setPhase("error");
      setMessage("The telling could not be checked. Try again.");
    }
  }

  async function startRecording(asAddition: boolean) {
    setMessage("");
    setMicBlocked(false);
    if (!asAddition) {
      transcriptRef.current = "";
      setResult(null);
      setFilled([false, false, false, false, false]);
    }
    setAdding(asAddition);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setMicBlocked(true);
      setPhase("idle");
      setMessage("This browser cannot record audio here. You can still play the sample telling.");
      return;
    }
    try {
      const recorder = new ChunkedRecorder();
      recorder.onAutoStop = () => {
        void finishRecording();
      };
      await recorder.start();
      recorderRef.current = recorder;
      setElapsed(0);
      setPhase("recording");
      clearTick();
      tickRef.current = window.setInterval(() => {
        setElapsed(recorder.elapsedMs());
      }, 200);
    } catch {
      setMicBlocked(true);
      setPhase("idle");
      setMessage("The microphone is off. You can still play the sample telling.");
    }
  }

  async function finishRecording() {
    const recorder = recorderRef.current;
    if (!recorder) return;
    const durationMs = recorder.elapsedMs();
    recorderRef.current = null;
    clearTick();
    const chunks = await recorder.stop();
    if (durationMs < 1500 || chunks.length === 0) {
      setPhase(adding ? "nudge" : "idle");
      setMessage("Didn't catch any voice — try speaking a bit closer for at least 2 seconds.");
      return;
    }
    await sendChunks(chunks, adding ? transcriptRef.current : "");
  }

  async function useSample() {
    setMessage("");
    setPhase("checking");
    try {
      const res = await fetch("/samples/part1-telling.mp3");
      if (!res.ok) throw new Error("sample missing");
      const blob = await res.blob();
      transcriptRef.current = "";
      setFilled([false, false, false, false, false]);
      await sendChunks([{ blob, mimeType: blob.type || "audio/mpeg" }], "");
    } catch {
      setPhase("error");
      setMessage("The sample telling could not be loaded.");
    }
  }

  if (screen === "read") {
    return (
      <main className="reader">
        <header className="mast">
          <Logo />
          <p className="tagline">One book, two friends, half each.</p>
        </header>
        <article className="story">
          <p className="part-label">Part 1</p>
          {paragraphs.map((p, i) =>
            i === 0 ? (
              <h1 key={i} className="story-title">
                {p}
              </h1>
            ) : (
              <p key={i}>{p}</p>
            ),
          )}
        </article>
        <div className="dock">
          <button className="primary" type="button" onClick={() => setScreen("tell")}>
            I&apos;ve finished
          </button>
        </div>
      </main>
    );
  }

  const recording = phase === "recording";
  const checking = phase === "checking";

  return (
    <main className="teller">
      <header className="mast compact">
        <Logo />
      </header>

      <ol className="circles" aria-label="Five story checks">
        {filled.map((on, i) => (
          <li key={i} className={on ? "circle on" : "circle"} />
        ))}
      </ol>

      <section className="stage">
        {phase === "unlocked" && result ? (
          <div className="unlock">
            <p className="unlock-line">Part 2 unlocked for your friend</p>
          </div>
        ) : null}

        {phase === "nudge" && result ? (
          <div className="nudge">
            <p className="nudge-q">{result.nudge}</p>
            <div className="nudge-actions">
              <button className="primary" type="button" onClick={() => void startRecording(true)}>
                Add more
              </button>
              <button
                className="text-btn"
                type="button"
                onClick={() => {
                  transcriptRef.current = "";
                  setResult(null);
                  setFilled([false, false, false, false, false]);
                  setPhase("idle");
                  setAdding(false);
                }}
              >
                Try again
              </button>
            </div>
          </div>
        ) : null}

        {phase !== "unlocked" && phase !== "nudge" ? (
          <div className="record-block">
            <button
              className={recording ? "record live" : "record"}
              type="button"
              disabled={checking}
              aria-label={recording ? "Stop recording" : "Start recording"}
              onClick={() => {
                if (recording) void finishRecording();
                else void startRecording(adding && Boolean(transcriptRef.current));
              }}
            >
              <span className="record-core" />
            </button>
            <p className="timer" aria-live="polite">
              {recording ? (
                <>
                  <span className="rec-dot" />
                  {formatTime(elapsed)}
                </>
              ) : checking ? (
                "Checking…"
              ) : (
                "Tap to tell"
              )}
            </p>
          </div>
        ) : null}

        {message ? <p className="notice">{message}</p> : null}

        {(micBlocked || phase === "error" || phase === "idle") && phase !== "unlocked" ? (
          <button
            className={micBlocked || phase === "error" ? "text-btn" : "text-btn quiet"}
            type="button"
            onClick={() => void useSample()}
          >
            Play sample telling
          </button>
        ) : null}
      </section>

      {result && (phase === "unlocked" || phase === "nudge") ? (
        <details className="debug">
          <summary>Check details</summary>
          <p className="debug-transcript">{result.transcript || "(empty)"}</p>
          <ul>
            {result.beats.map((beat) => (
              <li key={beat.id}>
                <span>{beat.id}</span>
                <span>{beat.probability.toFixed(4)}</span>
                <span>{beat.passed ? "pass" : "miss"}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <p className="privacy">Recordings are sent to Sarvam for transcription and never stored.</p>
    </main>
  );
}
