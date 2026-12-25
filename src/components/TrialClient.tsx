"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChunkedRecorder, extensionForMime, type AudioChunk } from "@/lib/chunked-recorder";
import { DharnaScene } from "./DharnaScene";
import { FreshLine } from "./FreshLine";
import { Logo } from "./Logo";
import { KintsugiSeam, KintsugiStepBar, ShojiDivider, ShojiPresence } from "./Shoji";
import type { DharnaNote } from "./DharnaClient";

type Step = 1 | 2 | 3 | 4;
type Stage = 1 | 2 | 3;

type BeatScore = { id: string; probability: number; passed: boolean };

type CheckResult = {
  unlocked: boolean;
  passed: number;
  transcript: string;
  beats: BeatScore[];
  nudge: string | null;
  empty?: boolean;
  error?: string;
};

function formatTime(ms: number) {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m + ":" + s.toString().padStart(2, "0");
}

export function TrialClient({
  partTitle,
  excerpt,
  notes,
  placards,
}: {
  partTitle: string;
  excerpt: string[];
  notes: DharnaNote[];
  placards: string[];
}) {
  const [step, setStep] = useState<Step>(1);

  const [recording, setRecording] = useState(false);
  const [checking, setChecking] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [filled, setFilled] = useState<boolean[]>([false, false, false, false, false]);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [message, setMessage] = useState("");
  const [checkError, setCheckError] = useState("");
  const [micBlocked, setMicBlocked] = useState(false);
  const [adding, setAdding] = useState(false);
  const [sampleMode, setSampleMode] = useState<"pass" | "bluff" | null>(null);

  const recorderRef = useRef<ChunkedRecorder | null>(null);
  const tickRef = useRef<number | null>(null);
  const transcriptRef = useRef("");

  const [raviPlaying, setRaviPlaying] = useState(false);
  const [raviProgress, setRaviProgress] = useState(0);
  const [raviError, setRaviError] = useState("");
  const raviAudioRef = useRef<HTMLAudioElement | null>(null);

  const [stage, setStage] = useState<Stage>(1);
  const [showLockScreen, setShowLockScreen] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [dharnaProgress, setDharnaProgress] = useState<Record<string, number>>({});
  const [dharnaError, setDharnaError] = useState("");
  const dharnaAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (tickRef.current) window.clearInterval(tickRef.current);
      void recorderRef.current?.stop();
      raviAudioRef.current?.pause();
      dharnaAudioRef.current?.pause();
    };
  }, []);

  function stopAllAudio() {
    if (raviAudioRef.current) {
      raviAudioRef.current.pause();
      raviAudioRef.current = null;
    }
    setRaviPlaying(false);
    if (dharnaAudioRef.current) {
      dharnaAudioRef.current.pause();
      dharnaAudioRef.current = null;
    }
    setPlayingId(null);
  }

  function goToStep(next: Step) {
    stopAllAudio();
    setStep(next);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  async function sendChunks(chunks: AudioChunk[], previousTranscript: string) {
    setChecking(true);
    setCheckError("");
    setMessage("");

    const form = new FormData();
    chunks.forEach((chunk, i) => {
      const ext = extensionForMime(chunk.mimeType || chunk.blob.type);
      form.append("chunks", chunk.blob, "chunk-" + String(i).padStart(2, "0") + "." + ext);
    });
    form.append("partNumber", "1");
    if (previousTranscript) form.append("previousTranscript", previousTranscript);

    try {
      const res = await fetch("/api/check-telling", { method: "POST", body: form });
      const data = (await res.json()) as CheckResult & { error?: string };
      if (!res.ok || data.error) {
        setCheckError(data.error || "Check failed. Try again.");
        return;
      }

      if (data.empty) {
        setMessage("No voice caught. Try speaking closer.");
        return;
      }

      transcriptRef.current = data.transcript || previousTranscript;
      setResult(data);
      const scores = data.beats ?? [];
      setFilled([false, false, false, false, false]);
      scores.forEach((beat, i) => {
        window.setTimeout(() => {
          if (beat.passed && typeof navigator !== "undefined" && "vibrate" in navigator) {
            navigator.vibrate?.(10);
          }
          setFilled((prev) => {
            const copy = [...prev];
            copy[i] = Boolean(beat.passed);
            return copy;
          });
        }, 140 * (i + 1));
      });

      if (data.unlocked) {
        setAdding(false);
        setMessage("Part 2 unlocked for Ravi.");
      } else {
        setAdding(true);
        setMessage(data.nudge || "Tell a little more of what happened.");
      }
    } catch {
      setCheckError("No connection. Try again.");
    } finally {
      setChecking(false);
    }
  }

  async function startRecording(asAddition: boolean) {
    if (recording || checking) return;
    setCheckError("");
    setMessage("");
    setSampleMode(null);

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
      setMessage("Mic unavailable. Use a sample below.");
      return;
    }

    try {
      const recorder = new ChunkedRecorder();
      recorder.onAutoStop = () => void finishRecording(asAddition);
      await recorder.start();
      recorderRef.current = recorder;
      setMicBlocked(false);
      setRecording(true);
      setElapsed(0);
      tickRef.current = window.setInterval(() => {
        setElapsed(recorder.elapsedMs());
      }, 200);
    } catch {
      recorderRef.current = null;
      setMicBlocked(true);
      setMessage("Mic blocked. Tap a sample below.");
    }
  }

  async function finishRecording(asAddition = adding && Boolean(transcriptRef.current)) {
    const recorder = recorderRef.current;
    if (!recorder) return;
    const durationMs = recorder.elapsedMs();
    recorderRef.current = null;
    if (tickRef.current) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
    setRecording(false);
    const chunks = await recorder.stop();
    if (durationMs < 1500 || chunks.length === 0) {
      setMessage("Speak for at least 2 seconds.");
      return;
    }
    await sendChunks(chunks, asAddition ? transcriptRef.current : "");
  }

  async function runSample(mode: "pass" | "bluff") {
    if (recording || checking) return;
    setSampleMode(mode);
    setCheckError("");
    setMessage("");
    setChecking(true);
    try {
      const url = mode === "pass" ? "/samples/part1-telling.mp3" : "/samples/part1-bluff.mp3";
      const res = await fetch(url);
      if (!res.ok) throw new Error("sample missing");
      const blob = await res.blob();
      transcriptRef.current = "";
      setResult(null);
      setFilled([false, false, false, false, false]);
      await sendChunks([{ blob, mimeType: blob.type || "audio/mpeg" }], "");
    } catch {
      setChecking(false);
      setCheckError("Could not load sample. Try again.");
    }
  }

  function toggleRaviVoice() {
    setRaviError("");
    if (raviPlaying && raviAudioRef.current) {
      raviAudioRef.current.pause();
      setRaviPlaying(false);
      return;
    }
    if (!raviAudioRef.current) {
      const audio = new Audio("/audio/trial/friend-part2.mp3");
      audio.ontimeupdate = () => {
        if (!audio.duration || !Number.isFinite(audio.duration)) return;
        setRaviProgress(audio.currentTime / audio.duration);
      };
      audio.onended = () => {
        setRaviProgress(1);
        setRaviPlaying(false);
      };
      audio.onerror = () => {
        setRaviError("Could not play. Tap again.");
        setRaviPlaying(false);
      };
      raviAudioRef.current = audio;
    }
    setRaviPlaying(true);
    void raviAudioRef.current.play().catch(() => {
      setRaviError("Tap play again.");
      setRaviPlaying(false);
    });
  }

  function toggleDharnaNote(note: DharnaNote) {
    setDharnaError("");
    if (playingId === note.id && dharnaAudioRef.current) {
      dharnaAudioRef.current.pause();
      dharnaAudioRef.current = null;
      setPlayingId(null);
      return;
    }
    if (dharnaAudioRef.current) {
      dharnaAudioRef.current.pause();
      dharnaAudioRef.current = null;
    }
    setPlayingId(note.id);
    const audio = new Audio("/audio/dharna/" + note.id + ".mp3");
    dharnaAudioRef.current = audio;
    audio.ontimeupdate = () => {
      if (!audio.duration || !Number.isFinite(audio.duration)) return;
      setDharnaProgress((prev) => ({ ...prev, [note.id]: audio.currentTime / audio.duration }));
    };
    audio.onended = () => {
      setDharnaProgress((prev) => ({ ...prev, [note.id]: 1 }));
      setPlayingId(null);
      dharnaAudioRef.current = null;
    };
    audio.onerror = () => {
      setDharnaError("Could not play. Tap again.");
      setPlayingId(null);
    };
    void audio.play().catch(() => {
      setDharnaError("Tap play again.");
      setPlayingId(null);
    });
  }

  // STEP 1: Read your half
  if (step === 1) {
    return (
      <main className="reader">
        <header className="reader-top">
          <Logo />
          <KintsugiStepBar step={1} />
        </header>

        <article className="story">
          <p className="eyebrow">Part 1 · Your half</p>
          <h1 className="story-title">{partTitle}</h1>
          {excerpt.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          <ShojiDivider label="Part 2 · Behind Ravi's screen" />
        </article>

        <div className="dock">
          <button className="primary" type="button" onClick={() => goToStep(2)}>
            Tell Ravi
          </button>
        </div>
      </main>
    );
  }

  // STEP 2: Tell aloud
  if (step === 2) {
    const unlocked = Boolean(result?.unlocked);
    return (
      <main className={recording ? "shoji-shell lantern-lit" : "shoji-shell"}>
        <header className="mast compact">
          <Logo />
          <KintsugiStepBar step={2} />
        </header>

        <section className="shoji-stage centered">
          <h1 className="stage-heading">
            {unlocked ? "Part 2 unlocked for Ravi." : "Tell Ravi Part 1"}
          </h1>

          <KintsugiSeam filled={filled} />

          {unlocked ? (
            <div className="action-stack">
              <button className="primary full" type="button" onClick={() => goToStep(3)}>
                Hear Ravi&apos;s half
              </button>
            </div>
          ) : (
            <>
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
                    sampleMode === "bluff"
                      ? "Checking bluff…"
                      : sampleMode === "pass"
                        ? "Checking sample…"
                        : "Checking…"
                  ) : adding ? (
                    "Add the missing bit"
                  ) : (
                    "Tap to tell"
                  )}
                </p>
              </div>

              {message ? <p className="whisper">{message}</p> : null}

              {checkError ? (
                <div className="error-banner" role="alert">
                  <p className="notice">{checkError}</p>
                  <button
                    className="text-btn"
                    type="button"
                    onClick={() => {
                      setCheckError("");
                      if (sampleMode) void runSample(sampleMode);
                    }}
                  >
                    Try again
                  </button>
                </div>
              ) : null}

              <div className="quiet-row">
                <button
                  className={micBlocked ? "secondary" : "text-btn"}
                  type="button"
                  disabled={recording || checking}
                  onClick={() => void runSample("pass")}
                >
                  Use sample telling
                </button>
                <button
                  className="text-btn quiet"
                  type="button"
                  disabled={recording || checking}
                  onClick={() => void runSample("bluff")}
                >
                  Test a bluff
                </button>
              </div>
            </>
          )}
        </section>
      </main>
    );
  }

  // STEP 3: Hear Ravi behind the shoji screen
  if (step === 3) {
    const pct = Math.round(raviProgress * 100);
    return (
      <main className="shoji-shell">
        <header className="mast compact">
          <Logo />
          <KintsugiStepBar step={3} />
        </header>

        <section className="shoji-stage centered">
          <h1 className="stage-heading">Ravi told Part 2.</h1>

          <ShojiPresence playing={raviPlaying}>
            <button
              type="button"
              className={raviPlaying ? "note-play on" : "note-play"}
              aria-label={raviPlaying ? "Pause Ravi's voice note" : "Play Ravi's voice note"}
              onClick={toggleRaviVoice}
            >
              {raviPlaying ? "❚❚" : "▶"}
            </button>
            <div className="note-body">
              <p className="note-speaker">Ravi · Part 2 · 21s</p>
              <div className="note-bar" aria-hidden="true">
                <span style={{ width: pct + "%" }} />
              </div>
            </div>
          </ShojiPresence>

          {raviError ? <p className="notice">{raviError}</p> : null}

          <div className="action-stack">
            <button className="primary full" type="button" onClick={() => goToStep(4)}>
              What if you stall?
            </button>
          </div>
        </section>
      </main>
    );
  }

  // STEP 4: Shadow-Puppet Shoji Dharna
  const visibleNotes = notes.filter((n) => n.stage === stage);
  return (
    <main className="dharna-shell">
      <header className="dharna-mast">
        <KintsugiStepBar step={4} />
        <h1 className="dharna-title">Part 3 aagipoyindi. Dharna shuru.</h1>
      </header>

      <DharnaScene stage={stage} placards={placards} />

      <div className="stage-switch" role="group" aria-label="Dharna hour">
        {([1, 2, 3] as Stage[]).map((value) => (
          <button
            key={value}
            type="button"
            className={stage === value ? "stage-chip on" : "stage-chip"}
            aria-pressed={stage === value}
            onClick={() => {
              stopAllAudio();
              setStage(value);
            }}
          >
            {value * 24}h
          </button>
        ))}
      </div>

      {showLockScreen ? (
        <aside className="lockscreen-peek" aria-label="Lock Screen preview">
          <div className="lock-top">
            <span>9:41</span>
            <span>Day {stage}</span>
          </div>
          <div className="lock-pill">
            <div className="lock-avatar" aria-hidden="true">{stage === 3 ? "!" : "S"}</div>
            <div className="lock-copy">
              <p className="lock-title">
                {stage === 3 ? "Roylott joined Holmes outside your phone" : "Holmes is on dharna · Part 3"}
              </p>
              <p className="lock-sub">Ravi is waiting · {stage * 24}h</p>
            </div>
          </div>
        </aside>
      ) : null}

      <section className="note-list" aria-label="Dharna voice notes">
        {visibleNotes.map((note) => {
          const playing = playingId === note.id;
          const pct = Math.round((dharnaProgress[note.id] ?? 0) * 100);
          return (
            <article key={note.id} className="voice-note">
              <button
                type="button"
                className={playing ? "note-play on" : "note-play"}
                aria-label={playing ? "Pause " + note.speaker : "Play " + note.speaker}
                onClick={() => toggleDharnaNote(note)}
              >
                {playing ? "❚❚" : "▶"}
              </button>
              <div className="note-body">
                <p className="note-speaker">{note.speaker}</p>
                <p className="note-caption" lang="te">{note.text}</p>
                <div className="note-bar" aria-hidden="true">
                  <span style={{ width: pct + "%" }} />
                </div>
              </div>
            </article>
          );
        })}
      </section>

      <FreshLine
        stage={stage}
        name="You"
        part={3}
        friend="Ravi"
        onStart={() => {
          if (dharnaAudioRef.current) {
            dharnaAudioRef.current.pause();
            dharnaAudioRef.current = null;
          }
          setPlayingId(null);
        }}
      />

      <button
        type="button"
        className="text-btn quiet"
        aria-expanded={showLockScreen}
        onClick={() => setShowLockScreen((prev) => !prev)}
      >
        {showLockScreen ? "Hide lock screen" : "Lock Screen"}
      </button>

      {dharnaError ? <p className="notice">{dharnaError}</p> : null}

      <div className="action-stack" style={{ width: "min(100%, 24.5rem)" }}>
        <Link className="primary full" href="/">
          Read with a friend
        </Link>
      </div>
    </main>
  );
}
