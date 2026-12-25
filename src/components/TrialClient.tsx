"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChunkedRecorder, extensionForMime } from "@/lib/chunked-recorder";
import { OpenBook } from "./OpenBook";
import { VoiceDial, formatDialTime } from "./VoiceDial";
import { DharnaBroadsheet, type BroadsheetNote } from "./DharnaBroadsheet";

type Step = "read" | "tell" | "listen" | "dharna";

type BeatResult = { id: string; probability: number; passed: boolean };

type CheckResponse = {
  unlocked: boolean;
  passed: number;
  transcript: string;
  beats: BeatResult[];
  nudge: string | null;
  empty?: boolean;
  error?: string;
};

export function TrialClient({
  partTitle,
  excerpt,
  notes,
  placards,
}: {
  partTitle: string;
  excerpt: string[];
  notes: BroadsheetNote[];
  placards: string[];
}) {
  const [step, setStep] = useState<Step>("read");

  // Tell step state
  const [recording, setRecording] = useState(false);
  const [checking, setChecking] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [liveStream, setLiveStream] = useState<MediaStream | null>(null);
  const [beats, setBeats] = useState<boolean[] | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState("");

  const recorderRef = useRef<ChunkedRecorder | null>(null);
  const transcriptRef = useRef("");
  const tickRef = useRef<number | null>(null);

  // Listen step state (friend's Part 2 voice note)
  const [playingFriend, setPlayingFriend] = useState(false);
  const [friendTimeMs, setFriendTimeMs] = useState(0);
  const [friendDurationMs, setFriendDurationMs] = useState(21_000);
  const [friendEnded, setFriendEnded] = useState(false);
  const [listenError, setListenError] = useState("");
  const friendAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (tickRef.current) window.clearInterval(tickRef.current);
      if (recorderRef.current) void recorderRef.current.stop();
      if (friendAudioRef.current) {
        friendAudioRef.current.pause();
        friendAudioRef.current = null;
      }
    };
  }, []);

  function stopFriendAudio() {
    if (friendAudioRef.current) {
      friendAudioRef.current.pause();
    }
    setPlayingFriend(false);
  }

  async function submitCheck(
    blobs: { blob: Blob; mimeType: string; name?: string }[],
    append: boolean,
  ) {
    setChecking(true);
    setNote("");
    const form = new FormData();
    form.append("partNumber", "1");
    if (append && transcriptRef.current) {
      form.append("previousTranscript", transcriptRef.current);
    }
    blobs.forEach((chunk, i) => {
      const ext = extensionForMime(chunk.mimeType);
      form.append("chunks", chunk.blob, chunk.name ?? "chunk-" + i + "." + ext);
    });

    try {
      const res = await fetch("/api/check-telling", { method: "POST", body: form });
      const data = (await res.json()) as CheckResponse;
      if (!res.ok) {
        setNote(data.error || "Check failed. Try again.");
        return;
      }
      transcriptRef.current = data.transcript || transcriptRef.current;
      const scores = Array.isArray(data.beats) ? data.beats.slice(0, 5) : [];
      if (scores.length > 0) {
        setBeats(scores.map((b) => Boolean(b.passed)));
      }
      if (data.unlocked) {
        setUnlocked(true);
        setAdding(false);
        setNote("Part 2 unlocked for Ravi.");
      } else {
        setUnlocked(false);
        setAdding(!data.empty);
        setNote(data.nudge || "Tell a little more of what happened.");
      }
    } catch {
      setNote("No connection. Try again.");
    } finally {
      setChecking(false);
    }
  }

  async function startRecording(asAddition: boolean) {
    if (recording || checking) return;
    setNote("");
    if (!asAddition) {
      transcriptRef.current = "";
      setBeats(null);
      setUnlocked(false);
    }
    setAdding(asAddition);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setNote("Mic unavailable. Use Play sample below.");
      return;
    }

    const recorder = new ChunkedRecorder();
    recorder.onAutoStop = () => void finishRecording(asAddition);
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
      setNote("Mic blocked. Use Play sample below.");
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
    setLiveStream(null);
    const { chunks } = await recorder.stopWithPlayback();
    if (durationMs < 1500 || chunks.length === 0) {
      setNote("Speak for at least 2 seconds.");
      return;
    }
    await submitCheck(chunks, asAddition);
  }

  async function runSample(kind: "pass" | "bluff") {
    if (recording || checking) return;
    setChecking(true);
    setNote("");
    setBeats(null);
    setUnlocked(false);
    setAdding(false);
    transcriptRef.current = "";
    const url = kind === "pass" ? "/samples/part1-telling.mp3" : "/samples/part1-bluff.mp3";
    const name = kind === "pass" ? "part1-telling.mp3" : "part1-bluff.mp3";
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error("missing");
      const blob = await res.blob();
      await submitCheck([{ blob, mimeType: "audio/mpeg", name }], false);
    } catch {
      setChecking(false);
      setNote("Sample unavailable.");
    }
  }

  function toggleFriendAudio() {
    setListenError("");
    if (!friendAudioRef.current) {
      const audio = new Audio("/audio/trial/friend-part2.mp3");
      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setFriendDurationMs(Math.round(audio.duration * 1000));
        }
      };
      audio.ontimeupdate = () => {
        setFriendTimeMs(Math.round(audio.currentTime * 1000));
      };
      audio.onended = () => {
        setPlayingFriend(false);
        setFriendEnded(true);
        setFriendTimeMs(Math.round((audio.duration || 21) * 1000));
      };
      audio.onerror = () => {
        setPlayingFriend(false);
        setListenError("Voice note unavailable.");
      };
      friendAudioRef.current = audio;
    }

    const audio = friendAudioRef.current;
    if (playingFriend) {
      audio.pause();
      setPlayingFriend(false);
    } else {
      if (friendEnded) {
        audio.currentTime = 0;
        setFriendEnded(false);
      }
      setPlayingFriend(true);
      void audio.play().catch(() => {
        setPlayingFriend(false);
        setListenError("Tap Play again to listen.");
      });
    }
  }

  // 1. READ STEP
  if (step === "read") {
    return (
      <OpenBook
        bookTitle="The Speckled Band"
        partNumber={1}
        title={partTitle}
        paragraphs={excerpt}
        actionLabel="Tell your half"
        onAction={() => {
          setStep("tell");
          setNote("");
        }}
        folio={
          <>
            <span>1</span>
            <span className="folio-dot" aria-hidden="true">·</span>
            <Link className="folio-link" href="/">
              Read with a friend
            </Link>
          </>
        }
      />
    );
  }

  // 2. TELL STEP (NAGRA/LEICA DIAL)
  if (step === "tell") {
    const keyGlyph = unlocked ? "arrow" : recording ? "stop" : "mic";
    const keyLabel = unlocked
      ? "Hear Ravi's Part 2"
      : checking
        ? "Checking your telling…"
        : recording
          ? "Done telling"
          : adding
            ? "Add what you missed"
            : "Tap to tell";

    return (
      <VoiceDial
        eyebrow="Part 1 · Your half"
        heading="For Ravi"
        timeText={formatDialTime(elapsed)}
        recording={recording}
        checking={checking}
        progress={recording ? Math.min(1, elapsed / 60_000) : unlocked ? 1 : 0}
        liveStream={liveStream}
        beats={beats}
        keyGlyph={keyGlyph}
        keyVariant="dial"
        keyLabel={keyLabel}
        keyDisabled={checking}
        onKeyPress={() => {
          if (unlocked) {
            setStep("listen");
          } else if (recording) {
            void finishRecording();
          } else {
            void startRecording(adding);
          }
        }}
        note={note}
        footer={
          <>
            <button
              type="button"
              className="dial-link"
              disabled={recording || checking}
              onClick={() => void runSample("pass")}
            >
              Play sample
            </button>
            <span className="folio-dot" aria-hidden="true">·</span>
            <button
              type="button"
              className="dial-link"
              disabled={recording || checking}
              onClick={() => void runSample("bluff")}
            >
              Test a bluff
            </button>
            <span className="folio-dot" aria-hidden="true">·</span>
            <button
              type="button"
              className="dial-link"
              onClick={() => {
                if (recording) void finishRecording();
                setStep("read");
              }}
            >
              Back to page
            </button>
          </>
        }
      />
    );
  }

  // 3. LISTEN STEP (NAGRA/LEICA DIAL IN PLAYBACK MODE — ZERO TEXT SUMMARY)
  if (step === "listen") {
    const progress =
      friendDurationMs > 0 ? Math.min(1, friendTimeMs / friendDurationMs) : 0;

    return (
      <VoiceDial
        eyebrow="Part 2 · Ravi's half"
        heading="Listen to Ravi"
        timeText={formatDialTime(friendTimeMs > 0 ? friendTimeMs : friendDurationMs)}
        progress={progress}
        keyGlyph={friendEnded ? "arrow" : playingFriend ? "pause" : "play"}
        keyVariant={friendEnded ? "dial" : "machined"}
        keyLabel={
          friendEnded
            ? "If Ravi stalls 72h"
            : playingFriend
              ? "Pause"
              : "Play Ravi's voice"
        }
        onKeyPress={() => {
          if (friendEnded) {
            stopFriendAudio();
            setStep("dharna");
          } else {
            toggleFriendAudio();
          }
        }}
        note={listenError}
        footer={
          <>
            <button
              type="button"
              className="dial-link bright"
              onClick={() => {
                stopFriendAudio();
                setStep("dharna");
              }}
            >
              If you stall 72h →
            </button>
            <span className="folio-dot" aria-hidden="true">·</span>
            <button
              type="button"
              className="dial-link"
              onClick={() => {
                stopFriendAudio();
                setStep("tell");
              }}
            >
              Back
            </button>
          </>
        }
      />
    );
  }

  // 4. DHARNA BROADSHEET STEP
  return (
    <DharnaBroadsheet
      stalledName="You"
      waitingName="Ravi"
      part={3}
      initialStage={3}
      notes={notes}
      placards={placards}
      ctaLabel="Read with a friend"
      ctaHref="/"
      showWhatsApp={false}
      footerLink={{ label: "Open Part 1", href: "/" }}
    />
  );
}
