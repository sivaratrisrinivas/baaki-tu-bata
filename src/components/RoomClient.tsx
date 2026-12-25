"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChunkedRecorder, extensionForMime } from "@/lib/chunked-recorder";
import type { RoomClientState } from "@/lib/room-view";
import { Logo } from "./Logo";
import { InkWaveform, MarginMarks, TornStub } from "./TornPaper";

type BeatResult = { id: string; probability: number; passed: boolean };

type TellResponse = {
  unlocked: boolean;
  finished: boolean;
  nextPart: number | null;
  passed: number;
  transcript: string;
  beats: BeatResult[];
  nudge: string | null;
  attemptNumber: number;
  empty?: boolean;
  error?: string;
};

function formatTime(ms: number) {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

export function RoomClient({
  initialState,
  token,
}: {
  initialState: RoomClientState;
  token: string;
}) {
  const [state, setState] = useState<RoomClientState>(initialState);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [audioDeletedNote, setAudioDeletedNote] = useState("");

  // Telling sub-state
  const [recording, setRecording] = useState(false);
  const [checking, setChecking] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [micBlocked, setMicBlocked] = useState(false);
  const [tellResult, setTellResult] = useState<TellResponse | null>(null);
  const [tellMessage, setTellMessage] = useState("");
  const [adding, setAdding] = useState(false);

  const recorderRef = useRef<ChunkedRecorder | null>(null);
  const transcriptRef = useRef("");
  const tickRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (tickRef.current) window.clearInterval(tickRef.current);
      if (recorderRef.current) void recorderRef.current.stop();
    };
  }, []);

  async function refreshState() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(state.id)}?k=${encodeURIComponent(token)}`,
        { cache: "no-store" },
      );
      const data = (await res.json()) as RoomClientState & { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not refresh.");
        return;
      }
      setState(data);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  async function advance(action: "start_telling" | "start_reading") {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(state.id)}/advance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, action }),
      });
      const data = (await res.json()) as RoomClientState & { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not continue.");
        return;
      }
      setTellResult(null);
      setTellMessage("");
      transcriptRef.current = "";
      setAdding(false);
      setState(data);
      window.scrollTo({ top: 0, behavior: "instant" });
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  async function acceptFriendTelling() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(state.id)}/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = (await res.json()) as RoomClientState & { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not accept telling.");
        return;
      }
      setState(data);
      window.scrollTo({ top: 0, behavior: "instant" });
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteAudio() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(state.id)}/audio?k=${encodeURIComponent(token)}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        setError("Could not delete audio right now.");
        return;
      }
      setAudioDeletedNote("All recordings for this room have been deleted.");
      await refreshState();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  async function submitTelling(
    blobs: { blob: Blob; mimeType: string; name?: string }[],
    playback: { blob: Blob; mimeType: string; name?: string } | null,
    append: boolean,
  ) {
    setChecking(true);
    setTellMessage("");
    setError("");

    const form = new FormData();
    form.append("token", token);
    if (append && transcriptRef.current) {
      form.append("previousTranscript", transcriptRef.current);
    }
    blobs.forEach((chunk, i) => {
      const ext = extensionForMime(chunk.mimeType);
      form.append("chunks", chunk.blob, chunk.name ?? `chunk-${i}.${ext}`);
    });
    if (playback) {
      const ext = extensionForMime(playback.mimeType);
      form.append("playback", playback.blob, playback.name ?? `telling.${ext}`);
    }

    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(state.id)}/tell`, {
        method: "POST",
        body: form,
      });
      const data = (await res.json()) as TellResponse;
      if (!res.ok) {
        setTellMessage(data.error || "The check could not run. Try again.");
        return;
      }

      setTellResult(data);
      transcriptRef.current = data.transcript || transcriptRef.current;

      if (data.unlocked) {
        setAdding(false);
        setTellMessage(
          data.finished
            ? "You both finished the book. All recordings have been deleted."
            : `Part ${data.nextPart} unlocked for ${state.friendName}.`,
        );
      } else {
        setAdding(!data.empty);
        setTellMessage(data.nudge || "Tell a little more of what happened.");
        setState((prev) => ({
          ...prev,
          myAttemptCount: Math.max(prev.myAttemptCount, data.attemptNumber),
          hasAnyAudio: true,
        }));
      }
    } catch {
      setTellMessage("Could not reach the server. Check your connection and try again.");
    } finally {
      setChecking(false);
    }
  }

  async function startRecording(append: boolean) {
    if (recording || checking) return;
    setTellMessage("");
    setError("");
    if (!append) {
      transcriptRef.current = "";
      setTellResult(null);
      setAdding(false);
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setMicBlocked(true);
      setTellMessage("This browser cannot record audio here.");
      return;
    }

    const recorder = new ChunkedRecorder();
    recorder.onAutoStop = () => void finishRecording(append);
    recorderRef.current = recorder;

    try {
      await recorder.start();
      setMicBlocked(false);
      setRecording(true);
      setElapsed(0);
      tickRef.current = window.setInterval(() => {
        setElapsed(recorder.elapsedMs());
      }, 250);
    } catch {
      recorderRef.current = null;
      setMicBlocked(true);
      setTellMessage("Microphone access was denied. Allow mic access in browser settings and try again.");
    }
  }

  async function finishRecording(append = adding && Boolean(transcriptRef.current)) {
    const recorder = recorderRef.current;
    if (!recorder) return;
    const durationMs = recorder.elapsedMs();
    recorderRef.current = null;
    if (tickRef.current) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
    setRecording(false);
    const { chunks, playback } = await recorder.stopWithPlayback();
    if (durationMs < 1500 || chunks.length === 0) {
      setTellMessage("Didn't catch any voice — try speaking a bit closer for at least 2 seconds.");
      return;
    }
    await submitTelling(chunks, playback, append);
  }

  async function usePart1Sample() {
    if (recording || checking) return;
    setChecking(true);
    setTellMessage("");
    try {
      const res = await fetch("/samples/part1-telling.mp3");
      if (!res.ok) throw new Error("Sample missing");
      const blob = await res.blob();
      const item = { blob, mimeType: "audio/mpeg", name: "part1-telling.mp3" };
      await submitTelling([item], item, false);
    } catch {
      setChecking(false);
      setTellMessage("Could not load the sample telling.");
    }
  }

  const footer = (
    <footer className="room-foot">
      <p className="privacy">
        Recordings are sent to Sarvam for transcription. Audio is deleted when you finish, or anytime below.
      </p>
      {audioDeletedNote ? <p className="privacy-ok">{audioDeletedNote}</p> : null}
      {state.hasAnyAudio ? (
        <button
          className="text-btn quiet"
          type="button"
          disabled={busy}
          onClick={() => void deleteAudio()}
        >
          Delete audio
        </button>
      ) : null}
    </footer>
  );

  // 1. FINISHED
  if (state.phase === "finished") {
    return (
      <main className="home-shell">
        <header className="mast compact">
          <Logo />
        </header>
        <section className="card-stage">
          <p className="part-label">All 6 parts complete</p>
          <h1 className="stage-heading">You both finished the book.</h1>
          <p className="stage-copy">
            {state.myName} and {state.friendName} made it through {state.bookTitle} half each. Every recording from this room has been deleted.
          </p>
          <div className="action-stack">
            <Link className="primary action-link" href="/">
              Start another reading
            </Link>
          </div>
        </section>
        {footer}
      </main>
    );
  }

  // 2. YOUR TURN — READING
  if (state.isMyTurn && state.phase === "reading" && state.part) {
    return (
      <main className="reader">
        <header className="mast">
          <Logo />
          <p className="tagline">
            {state.myName} &amp; {state.friendName}
          </p>
        </header>
        <article className="story">
          <p className="part-label">
            Part {state.part.number} of {state.totalParts} · {state.myName}&apos;s half
          </p>
          <h1 className="story-title">{state.part.title}</h1>
          {state.part.paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          {state.part.number < state.totalParts ? (
            <TornStub
              label={`Part ${state.part.number + 1} · Torn out for ${state.friendName}`}
              sublabel={`Only ${state.friendName} has these pages. Tell Part ${state.part.number} to unlock them.`}
            />
          ) : null}
        </article>
        {error ? <p className="notice center-notice">{error}</p> : null}
        <div className="dock">
          <button
            className="primary"
            type="button"
            disabled={busy}
            onClick={() => void advance("start_telling")}
          >
            {busy ? "Opening…" : "I've finished"}
          </button>
        </div>
        {footer}
      </main>
    );
  }

  // 3. YOUR TURN — LISTENING
  if (state.isMyTurn && state.phase === "listening") {
    const audioSrc =
      state.incomingTelling && state.incomingTelling.hasAudio
        ? `/api/rooms/${encodeURIComponent(state.id)}/audio/${encodeURIComponent(state.incomingTelling.id)}?k=${encodeURIComponent(token)}`
        : null;

    return (
      <main className="home-shell">
        <header className="mast compact">
          <Logo />
        </header>
        <section className="card-stage">
          <p className="part-label">
            Part {state.currentPart - 1} told · Part {state.currentPart} ready
          </p>
          <h1 className="stage-heading">
            {state.friendName} ne bata diya. Ab teri baari.
          </h1>
          <p className="stage-copy">
            Listen to {state.friendName}&apos;s telling of Part {state.currentPart - 1}, then open your next half.
          </p>

          {audioSrc ? (
            <div className="audio-card">
              <InkWaveform playing={false} progress={0.45} />
              <audio className="audio-player" controls playsInline preload="metadata" src={audioSrc} />
            </div>
          ) : (
            <p className="notice">
              {state.friendName}&apos;s audio was already deleted, so you can go straight to Part {state.currentPart}.
            </p>
          )}

          {error ? <p className="notice">{error}</p> : null}

          <div className="action-stack">
            <button
              className="primary full"
              type="button"
              disabled={busy}
              onClick={() => void advance("start_reading")}
            >
              {busy ? "Opening…" : `I've listened — open Part ${state.currentPart}`}
            </button>
          </div>
        </section>
        {footer}
      </main>
    );
  }

  // 4. YOUR TURN — TELLING
  if (state.isMyTurn && state.phase === "telling") {
    const filled = tellResult ? tellResult.beats.filter((b) => b.passed).length : 0;
    const unlocked = Boolean(tellResult?.unlocked);
    const waTurnText = tellResult?.finished
      ? `We just finished ${state.bookTitle} on Baaki Tu Bata!`
      : `I told my half of ${state.bookTitle}. Part ${tellResult?.nextPart ?? state.currentPart + 1} is unlocked for you on Baaki Tu Bata!`;
    const waTurnHref = `https://wa.me/?text=${encodeURIComponent(waTurnText)}`;

    return (
      <main className="teller">
        <header className="mast compact">
          <Logo />
        </header>

        <p className="part-label teller-part">
          Tell {state.friendName} Part {state.currentPart}
        </p>

        <MarginMarks filled={[0, 1, 2, 3, 4].map((i) => i < filled)} />

        <section className="stage">
          {!unlocked ? (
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
                ) : adding ? (
                  "Tap to add the missing bit"
                ) : (
                  "Tap to tell"
                )}
              </p>
            </div>
          ) : (
            <div className="action-stack">
              <p className="stage-heading compact-heading">
                {tellResult?.finished
                  ? "Finished!"
                  : `Part ${tellResult?.nextPart} unlocked for ${state.friendName}`}
              </p>
              <a
                className="primary action-link"
                href={waTurnHref}
                target="_blank"
                rel="noopener noreferrer"
              >
                Tell {state.friendName} on WhatsApp
              </a>
              <button
                className="text-btn"
                type="button"
                disabled={busy}
                onClick={() => void refreshState()}
              >
                {tellResult?.finished ? "See final screen" : "Go to waiting screen"}
              </button>
            </div>
          )}

          {tellMessage && !unlocked ? <p className="notice">{tellMessage}</p> : null}
          {error ? <p className="notice">{error}</p> : null}

          {!unlocked && state.myAttemptCount >= 3 ? (
            <p className="soft-note">
              3 tries done. {state.friendName} can now accept your telling from their link if they&apos;ve got the gist.
            </p>
          ) : null}

          {!unlocked && state.currentPart === 1 && (micBlocked || !tellResult) ? (
            <button
              className={micBlocked ? "text-btn" : "text-btn quiet"}
              type="button"
              disabled={checking || recording}
              onClick={() => void usePart1Sample()}
            >
              Play sample telling
            </button>
          ) : null}
        </section>

        {tellResult ? (
          <details className="debug">
            <summary>Check details</summary>
            <p className="debug-transcript">{tellResult.transcript || "(empty)"}</p>
            <ul>
              {tellResult.beats.map((beat) => (
                <li key={beat.id}>
                  <span>{beat.id}</span>
                  <span>{beat.probability.toFixed(4)}</span>
                  <span>{beat.passed ? "pass" : "miss"}</span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}

        {footer}
      </main>
    );
  }

  // 5. FRIEND'S TURN — WAITING
  const waNudgeText = `Hey ${state.friendName}, I'm waiting on your half of ${state.bookTitle} (Part ${state.currentPart}). Baaki tu bata!`;
  const waNudgeHref = `https://wa.me/?text=${encodeURIComponent(waNudgeText)}`;
  const friendAudioSrc =
    state.canAcceptFriendTelling && state.latestFriendTelling?.hasAudio
      ? `/api/rooms/${encodeURIComponent(state.id)}/audio/${encodeURIComponent(state.latestFriendTelling.id)}?k=${encodeURIComponent(token)}`
      : null;

  return (
    <main className="home-shell">
      <header className="mast compact">
        <Logo />
      </header>

      <section className="card-stage">
        <p className="part-label">
          Part {state.currentPart} of {state.totalParts}
        </p>
        <h1 className="stage-heading">Waiting on {state.friendName}</h1>
        <p className="stage-copy">
          {state.friendName} is {state.phase === "listening" ? "listening to your telling" : state.phase === "telling" ? `telling Part ${state.currentPart}` : `reading Part ${state.currentPart}`}. Your next half opens as soon as they finish.
        </p>

        {state.canAcceptFriendTelling ? (
          <div className="escape-card">
            <p className="escape-title">
              {state.friendName} has tried {state.latestFriendTelling?.attemptNumber ?? 3} times
            </p>
            <p className="soft-note">
              Listen to their latest recording and accept it anyway if you&apos;ve got the gist.
            </p>
            {friendAudioSrc ? (
              <audio className="audio-player" controls playsInline preload="metadata" src={friendAudioSrc} />
            ) : null}
            <button
              className="primary full"
              type="button"
              disabled={busy}
              onClick={() => void acceptFriendTelling()}
            >
              {busy ? "Accepting…" : `Accept ${state.friendName}'s telling anyway`}
            </button>
          </div>
        ) : null}

        <TornStub
          label={`Part ${state.currentPart} · With ${state.friendName}`}
          sublabel="Your next pages stay torn out until their voice note arrives."
        />

        <Link className="secondary action-link" href={`/dharna/${encodeURIComponent(state.id)}`}>
          Dharna bitha do
        </Link>

        {error ? <p className="notice">{error}</p> : null}

        <div className="action-stack">
          <button
            className="primary full"
            type="button"
            disabled={busy}
            onClick={() => void refreshState()}
          >
            {busy ? "Checking…" : "Check again"}
          </button>

          <a
            className="secondary action-link"
            href={waNudgeHref}
            target="_blank"
            rel="noopener noreferrer"
          >
            Nudge {state.friendName} on WhatsApp
          </a>
        </div>
      </section>

      {footer}
    </main>
  );
}
