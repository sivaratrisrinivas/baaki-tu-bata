"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChunkedRecorder, extensionForMime } from "@/lib/chunked-recorder";
import type { RoomClientState } from "@/lib/room-view";
import { Logo } from "./Logo";
import { KintsugiSeam, ShojiDivider, ShojiPresence } from "./Shoji";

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
  return m + ":" + String(s % 60).padStart(2, "0");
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
  const [listening, setListening] = useState(false);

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
        "/api/rooms/" + encodeURIComponent(state.id) + "?k=" + encodeURIComponent(token),
        { cache: "no-store" },
      );
      const data = (await res.json()) as RoomClientState & { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not refresh.");
        return;
      }
      setState(data);
    } catch {
      setError("No connection.");
    } finally {
      setBusy(false);
    }
  }

  async function advance(action: "start_telling" | "start_reading") {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/rooms/" + encodeURIComponent(state.id) + "/advance", {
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
      setError("No connection.");
    } finally {
      setBusy(false);
    }
  }

  async function acceptFriendTelling() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/rooms/" + encodeURIComponent(state.id) + "/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = (await res.json()) as RoomClientState & { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not accept.");
        return;
      }
      setState(data);
      window.scrollTo({ top: 0, behavior: "instant" });
    } catch {
      setError("No connection.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteAudio() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(
        "/api/rooms/" + encodeURIComponent(state.id) + "/audio?k=" + encodeURIComponent(token),
        { method: "DELETE" },
      );
      if (!res.ok) {
        setError("Could not delete audio.");
        return;
      }
      setAudioDeletedNote("Audio deleted.");
      await refreshState();
    } catch {
      setError("No connection.");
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
      form.append("chunks", chunk.blob, chunk.name ?? "chunk-" + i + "." + ext);
    });
    if (playback) {
      const ext = extensionForMime(playback.mimeType);
      form.append("playback", playback.blob, playback.name ?? "telling." + ext);
    }

    try {
      const res = await fetch("/api/rooms/" + encodeURIComponent(state.id) + "/tell", {
        method: "POST",
        body: form,
      });
      const data = (await res.json()) as TellResponse;
      if (!res.ok) {
        setTellMessage(data.error || "Check failed. Try again.");
        return;
      }

      setTellResult(data);
      transcriptRef.current = data.transcript || transcriptRef.current;

      if (data.unlocked) {
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          navigator.vibrate?.(18);
        }
        setAdding(false);
        setTellMessage(
          data.finished
            ? "Book finished. Audio deleted."
            : "Part " + data.nextPart + " unlocked for " + state.friendName + ".",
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
      setTellMessage("No connection. Try again.");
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
      setTellMessage("Mic unavailable here.");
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
      setTellMessage("Allow mic access and try again.");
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
      setTellMessage("Speak for at least 2 seconds.");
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
      setTellMessage("Sample unavailable.");
    }
  }

  const footer = state.hasAnyAudio || audioDeletedNote ? (
    <footer className="room-foot">
      {audioDeletedNote ? <p className="privacy-ok">{audioDeletedNote}</p> : null}
      {state.hasAnyAudio ? (
        <button className="text-btn quiet" type="button" disabled={busy} onClick={() => void deleteAudio()}>
          Delete audio
        </button>
      ) : null}
    </footer>
  ) : null;

  // 1. FINISHED
  if (state.phase === "finished") {
    return (
      <main className="shoji-shell">
        <header className="mast compact">
          <Logo />
        </header>
        <section className="shoji-stage centered">
          <KintsugiSeam filled={[true, true, true, true, true]} />
          <h1 className="stage-heading">Book finished.</h1>
          <p className="stage-copy">
            {state.myName} &amp; {state.friendName} · all 6 parts done. Audio deleted.
          </p>
          <div className="action-stack">
            <Link className="primary full" href="/">
              Read another
            </Link>
          </div>
        </section>
      </main>
    );
  }

  // 2. YOUR TURN — READING
  if (state.isMyTurn && state.phase === "reading" && state.part) {
    return (
      <main className="reader">
        <header className="reader-top">
          <Logo />
        </header>
        <article className="story">
          <p className="eyebrow">Part {state.part.number} of {state.totalParts} · {state.myName}</p>
          <h1 className="story-title">{state.part.title}</h1>
          {state.part.paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          {state.part.number < state.totalParts ? (
            <ShojiDivider label={"Part " + (state.part.number + 1) + " · Behind " + state.friendName + "'s screen"} />
          ) : null}
        </article>
        {error ? <p className="notice">{error}</p> : null}
        <div className="dock">
          <button
            className="primary"
            type="button"
            disabled={busy}
            onClick={() => void advance("start_telling")}
          >
            {busy ? "Opening…" : "Tell " + state.friendName}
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
        ? "/api/rooms/" + encodeURIComponent(state.id) + "/audio/" + encodeURIComponent(state.incomingTelling.id) + "?k=" + encodeURIComponent(token)
        : null;

    return (
      <main className="shoji-shell">
        <header className="mast compact">
          <Logo />
        </header>
        <section className="shoji-stage centered">
          <h1 className="stage-heading">
            {state.friendName} told Part {state.currentPart - 1}.
          </h1>

          {audioSrc ? (
            <ShojiPresence playing={listening}>
              <audio
                className="audio-player"
                controls
                playsInline
                preload="metadata"
                src={audioSrc}
                onPlay={() => setListening(true)}
                onPause={() => setListening(false)}
                onEnded={() => setListening(false)}
              />
            </ShojiPresence>
          ) : (
            <p className="soft-note">Audio deleted. Go straight to Part {state.currentPart}.</p>
          )}

          {error ? <p className="notice">{error}</p> : null}

          <div className="action-stack">
            <button
              className="primary full"
              type="button"
              disabled={busy}
              onClick={() => void advance("start_reading")}
            >
              {busy ? "Opening…" : "Open Part " + state.currentPart}
            </button>
          </div>
        </section>
        {footer}
      </main>
    );
  }

  // 4. YOUR TURN — TELLING
  if (state.isMyTurn && state.phase === "telling") {
    const filledCount = tellResult ? tellResult.beats.filter((b) => b.passed).length : 0;
    const unlocked = Boolean(tellResult?.unlocked);
    const waTurnText = tellResult?.finished
      ? "We finished " + state.bookTitle + " on Baaki Tu Bata!"
      : "Part " + (tellResult?.nextPart ?? state.currentPart + 1) + " is unlocked for you on Baaki Tu Bata!";
    const waTurnHref = "https://wa.me/?text=" + encodeURIComponent(waTurnText);

    return (
      <main className={recording ? "shoji-shell lantern-lit" : "shoji-shell"}>
        <header className="mast compact">
          <Logo />
        </header>

        <section className="shoji-stage centered">
          <h1 className="stage-heading">
            {unlocked
              ? tellResult?.finished
                ? "Book finished."
                : "Part " + tellResult?.nextPart + " unlocked for " + state.friendName + "."
              : "Tell " + state.friendName + " Part " + state.currentPart}
          </h1>

          <KintsugiSeam filled={[0, 1, 2, 3, 4].map((i) => i < filledCount)} />

          {!unlocked ? (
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
                    "Checking…"
                  ) : adding ? (
                    "Add the missing bit"
                  ) : (
                    "Tap to tell"
                  )}
                </p>
              </div>

              {tellMessage ? <p className="whisper">{tellMessage}</p> : null}
              {error ? <p className="notice">{error}</p> : null}

              {state.myAttemptCount >= 3 ? (
                <p className="soft-note">
                  3 tries done. {state.friendName} can accept your telling now.
                </p>
              ) : null}

              {state.currentPart === 1 && (micBlocked || !tellResult) ? (
                <button
                  className={micBlocked ? "text-btn" : "text-btn quiet"}
                  type="button"
                  disabled={checking || recording}
                  onClick={() => void usePart1Sample()}
                >
                  Play sample telling
                </button>
              ) : null}
            </>
          ) : (
            <div className="action-stack">
              <a className="primary full" href={waTurnHref} target="_blank" rel="noopener noreferrer">
                Tell {state.friendName} on WhatsApp
              </a>
              <button className="text-btn quiet" type="button" disabled={busy} onClick={() => void refreshState()}>
                {tellResult?.finished ? "Finish" : "Waiting screen"}
              </button>
            </div>
          )}
        </section>

        {footer}
      </main>
    );
  }

  // 5. FRIEND'S TURN — WAITING
  const waNudgeText = "Hey " + state.friendName + ", waiting on Part " + state.currentPart + ". Baaki tu bata!";
  const waNudgeHref = "https://wa.me/?text=" + encodeURIComponent(waNudgeText);
  const friendAudioSrc =
    state.canAcceptFriendTelling && state.latestFriendTelling?.hasAudio
      ? "/api/rooms/" + encodeURIComponent(state.id) + "/audio/" + encodeURIComponent(state.latestFriendTelling.id) + "?k=" + encodeURIComponent(token)
      : null;

  return (
    <main className="shoji-shell">
      <header className="mast compact">
        <Logo />
      </header>

      <section className="shoji-stage centered">
        <h1 className="stage-heading">Waiting on {state.friendName}</h1>

        <ShojiDivider label={"Part " + state.currentPart + " · Behind " + state.friendName + "'s screen"} />

        {state.canAcceptFriendTelling ? (
          <div className="escape-card">
            <p className="soft-note">{state.friendName} tried 3 times.</p>
            {friendAudioSrc ? (
              <audio className="audio-player" controls playsInline preload="metadata" src={friendAudioSrc} />
            ) : null}
            <button className="primary full" type="button" disabled={busy} onClick={() => void acceptFriendTelling()}>
              {busy ? "Accepting…" : "Accept " + state.friendName + "'s telling"}
            </button>
          </div>
        ) : null}

        {error ? <p className="notice">{error}</p> : null}

        <div className="action-stack">
          <button className="primary full" type="button" disabled={busy} onClick={() => void refreshState()}>
            {busy ? "Checking…" : "Check again"}
          </button>
          <div className="quiet-row">
            <Link className="text-btn" href={"/dharna/" + encodeURIComponent(state.id)}>
              Start a dharna
            </Link>
            <a className="text-btn quiet" href={waNudgeHref} target="_blank" rel="noopener noreferrer">
              Nudge on WhatsApp
            </a>
          </div>
        </div>
      </section>

      {footer}
    </main>
  );
}
