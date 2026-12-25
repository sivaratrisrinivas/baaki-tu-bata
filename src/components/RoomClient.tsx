"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChunkedRecorder, extensionForMime } from "@/lib/chunked-recorder";
import type { RoomClientState } from "@/lib/room-view";
import { OpenBook } from "./OpenBook";
import { VoiceDial, formatDialTime } from "./VoiceDial";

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

  // Telling state
  const [recording, setRecording] = useState(false);
  const [checking, setChecking] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [liveStream, setLiveStream] = useState<MediaStream | null>(null);
  const [beats, setBeats] = useState<boolean[] | null>(null);
  const [tellUnlocked, setTellUnlocked] = useState(false);
  const [tellFinished, setTellFinished] = useState(false);
  const [tellMessage, setTellMessage] = useState("");
  const [adding, setAdding] = useState(false);

  const recorderRef = useRef<ChunkedRecorder | null>(null);
  const transcriptRef = useRef("");
  const tickRef = useRef<number | null>(null);

  // Listening state (friend's half)
  const [playingIncoming, setPlayingIncoming] = useState(false);
  const [incomingTimeMs, setIncomingTimeMs] = useState(0);
  const [incomingDurationMs, setIncomingDurationMs] = useState(0);
  const [incomingEnded, setIncomingEnded] = useState(false);
  const [listenError, setListenError] = useState("");
  const incomingAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (tickRef.current) window.clearInterval(tickRef.current);
      if (recorderRef.current) void recorderRef.current.stop();
      if (incomingAudioRef.current) {
        incomingAudioRef.current.pause();
        incomingAudioRef.current = null;
      }
    };
  }, []);

  function stopIncomingAudio() {
    if (incomingAudioRef.current) {
      incomingAudioRef.current.pause();
      incomingAudioRef.current = null;
    }
    setPlayingIncoming(false);
  }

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
      stopIncomingAudio();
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
      stopIncomingAudio();
      setBeats(null);
      setTellUnlocked(false);
      setTellFinished(false);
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

      transcriptRef.current = data.transcript || transcriptRef.current;
      const scores = Array.isArray(data.beats) ? data.beats.slice(0, 5) : [];
      if (scores.length > 0) {
        setBeats(scores.map((b) => Boolean(b.passed)));
      }

      if (data.unlocked) {
        setTellUnlocked(true);
        setTellFinished(Boolean(data.finished));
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
      setBeats(null);
      setTellUnlocked(false);
      setAdding(false);
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setTellMessage("Mic unavailable here.");
      return;
    }

    const recorder = new ChunkedRecorder();
    recorder.onAutoStop = () => void finishRecording(append);
    recorderRef.current = recorder;

    try {
      await recorder.start();
      setLiveStream(recorder.getStream());
      setRecording(true);
      setElapsed(0);
      tickRef.current = window.setInterval(() => {
        setElapsed(recorder.elapsedMs());
      }, 200);
    } catch {
      recorderRef.current = null;
      setLiveStream(null);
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
    setLiveStream(null);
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
      if (!res.ok) throw new Error("missing");
      const blob = await res.blob();
      const item = { blob, mimeType: "audio/mpeg", name: "part1-telling.mp3" };
      await submitTelling([item], item, false);
    } catch {
      setChecking(false);
      setTellMessage("Sample unavailable.");
    }
  }

  function toggleIncomingAudio(tellingId: string) {
    setListenError("");
    if (!incomingAudioRef.current) {
      const src =
        "/api/rooms/" +
        encodeURIComponent(state.id) +
        "/audio/" +
        encodeURIComponent(tellingId) +
        "?k=" +
        encodeURIComponent(token);
      const audio = new Audio(src);
      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setIncomingDurationMs(Math.round(audio.duration * 1000));
        }
      };
      audio.ontimeupdate = () => {
        setIncomingTimeMs(Math.round(audio.currentTime * 1000));
      };
      audio.onended = () => {
        setPlayingIncoming(false);
        setIncomingEnded(true);
      };
      audio.onerror = () => {
        setPlayingIncoming(false);
        setListenError("Voice note unavailable.");
      };
      incomingAudioRef.current = audio;
    }

    const audio = incomingAudioRef.current;
    if (playingIncoming) {
      audio.pause();
      setPlayingIncoming(false);
    } else {
      setPlayingIncoming(true);
      void audio.play().catch(() => {
        setPlayingIncoming(false);
        setListenError("Tap Play again to listen.");
      });
    }
  }

  // 1. FINISHED
  if (state.phase === "finished") {
    return (
      <div className="stage-frame">
        <main className="stage-surface rag-paper book-surface">
          <div className="book-spine" aria-hidden="true" />
          <div className="book-edges" aria-hidden="true" />
          <section className="book-page">
            <header className="book-runhead">
              <span>{state.bookTitle}</span>
              <span>Finished</span>
            </header>
            <div className="book-rule" />
            <div className="folio-center">
              <h1 className="book-title" style={{ marginTop: 0 }}>
                Book finished.
              </h1>
              <p className="folio-note">
                {state.myName} &amp; {state.friendName} · all {state.totalParts} parts done. Audio deleted.
              </p>
              <Link className="solid-vermilion-btn" href="/">
                Open Part 1
              </Link>
            </div>
          </section>
        </main>
      </div>
    );
  }

  // 2. MY TURN: READING -> OPEN CLOTH-SPINE BOOK
  if (state.isMyTurn && state.phase === "reading" && state.part) {
    return (
      <OpenBook
        bookTitle={state.bookTitle}
        partNumber={state.part.number}
        title={state.part.title}
        paragraphs={state.part.paragraphs}
        actionLabel="Tell your half"
        actionDisabled={busy}
        onAction={() => void advance("start_telling")}
        folio={
          <>
            <span>{state.part.number}</span>
            {state.hasAnyAudio ? (
              <>
                <span className="folio-dot" aria-hidden="true">·</span>
                <button
                  type="button"
                  className="folio-link"
                  disabled={busy}
                  onClick={() => void deleteAudio()}
                >
                  Delete audio
                </button>
              </>
            ) : null}
          </>
        }
      />
    );
  }

  // 3. MY TURN: TELLING -> NAGRA / LEICA DIAL
  if (state.isMyTurn && state.phase === "telling") {
    const keyGlyph = tellUnlocked ? "arrow" : recording ? "stop" : "mic";
    const keyLabel = tellUnlocked
      ? tellFinished
        ? "Finish book"
        : "Pass to " + state.friendName
      : checking
        ? "Checking your telling…"
        : recording
          ? "Done telling"
          : adding
            ? "Add what you missed"
            : "Tap to tell";

    return (
      <VoiceDial
        eyebrow={`Part ${state.currentPart} · Your half`}
        heading={`For ${state.friendName}`}
        timeText={formatDialTime(elapsed)}
        recording={recording}
        checking={checking}
        progress={recording ? Math.min(1, elapsed / 60_000) : tellUnlocked ? 1 : 0}
        liveStream={liveStream}
        beats={beats}
        keyGlyph={keyGlyph}
        keyVariant="dial"
        keyLabel={keyLabel}
        keyDisabled={checking || busy}
        onKeyPress={() => {
          if (tellUnlocked) {
            void refreshState();
          } else if (recording) {
            void finishRecording();
          } else {
            void startRecording(adding);
          }
        }}
        note={tellMessage || error}
        footer={
          <>
            {state.currentPart === 1 && !tellUnlocked ? (
              <button
                type="button"
                className="dial-link"
                disabled={recording || checking}
                onClick={() => void usePart1Sample()}
              >
                Play sample
              </button>
            ) : null}
            {state.hasAnyAudio ? (
              <button
                type="button"
                className="dial-link"
                disabled={busy}
                onClick={() => void deleteAudio()}
              >
                Delete audio
              </button>
            ) : null}
          </>
        }
      />
    );
  }

  // 4. MY TURN: LISTENING -> NAGRA / LEICA DIAL IN PLAYBACK MODE (ZERO TEXT SUMMARY)
  if (state.isMyTurn && state.phase === "listening") {
    const incoming = state.incomingTelling;
    const progress =
      incomingDurationMs > 0 ? Math.min(1, incomingTimeMs / incomingDurationMs) : 0;

    return (
      <VoiceDial
        eyebrow={`Part ${incoming?.partNumber ?? state.currentPart - 1} · ${state.friendName}'s half`}
        heading={`Listen to ${state.friendName}`}
        timeText={formatDialTime(incomingTimeMs > 0 ? incomingTimeMs : incomingDurationMs)}
        progress={progress}
        keyGlyph={
          !incoming?.hasAudio || incomingEnded
            ? "arrow"
            : playingIncoming
              ? "pause"
              : "play"
        }
        keyVariant={!incoming?.hasAudio || incomingEnded ? "dial" : "machined"}
        keyLabel={
          !incoming?.hasAudio || incomingEnded
            ? `Read Part ${state.currentPart}`
            : playingIncoming
              ? "Pause"
              : `Play ${state.friendName}'s voice`
        }
        keyDisabled={busy}
        onKeyPress={() => {
          if (!incoming?.hasAudio || incomingEnded) {
            void advance("start_reading");
          } else {
            toggleIncomingAudio(incoming.id);
          }
        }}
        note={listenError || error}
        footer={
          <>
            {incoming?.hasAudio && !incomingEnded ? (
              <button
                type="button"
                className="dial-link bright"
                disabled={busy}
                onClick={() => void advance("start_reading")}
              >
                Read Part {state.currentPart} →
              </button>
            ) : null}
            {state.hasAnyAudio ? (
              <button
                type="button"
                className="dial-link"
                disabled={busy}
                onClick={() => void deleteAudio()}
              >
                Delete audio
              </button>
            ) : null}
          </>
        }
      />
    );
  }

  // 5. WAITING FOR FRIEND -> CLOSED BOOK FOLIO
  return (
    <div className="stage-frame">
      <main className="stage-surface rag-paper book-surface">
        <div className="book-spine" aria-hidden="true" />
        <div className="book-edges" aria-hidden="true" />

        <section className="book-page">
          <header className="book-runhead">
            <span>{state.bookTitle}</span>
            <span>Part {state.currentPart}</span>
          </header>
          <div className="book-rule" />

          <div className="folio-center">
            <h1 className="book-title" style={{ marginTop: 0 }}>
              {state.friendName}&apos;s turn on Part {state.currentPart}.
            </h1>
            <p className="folio-note">
              Your pages unlock once {state.friendName} tells their half.
            </p>
            {error ? <p className="inline-error">{error}</p> : null}
            {audioDeletedNote ? <p className="folio-note">{audioDeletedNote}</p> : null}

            <button
              type="button"
              className="solid-vermilion-btn"
              disabled={busy}
              onClick={() => void refreshState()}
            >
              {busy ? "Checking…" : "Check again"}
            </button>

            {state.canAcceptFriendTelling ? (
              <button
                type="button"
                className="folio-link"
                disabled={busy}
                onClick={() => void acceptFriendTelling()}
              >
                Accept {state.friendName}&apos;s telling anyway
              </button>
            ) : null}

            <div className="book-folio-row" style={{ justifyContent: "flex-start" }}>
              <Link className="folio-link" href={`/dharna/${state.id}`}>
                Stage a dharna
              </Link>
              {state.hasAnyAudio ? (
                <>
                  <span className="folio-dot" aria-hidden="true">·</span>
                  <button
                    type="button"
                    className="folio-link"
                    disabled={busy}
                    onClick={() => void deleteAudio()}
                  >
                    Delete audio
                  </button>
                </>
              ) : null}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
