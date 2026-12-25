"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChunkedRecorder, extensionForMime } from "@/lib/chunked-recorder";
import { OpenBook } from "./OpenBook";
import { VoiceDial, formatDialTime } from "./VoiceDial";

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

type CreatedRoom = {
  id: string;
  readerAName: string;
  readerBName: string;
  linkA: string;
  linkB: string;
};

export function HomeBookClient({
  partTitle,
  paragraphs,
}: {
  partTitle: string;
  paragraphs: string[];
}) {
  const [view, setView] = useState<"book" | "dial" | "room">("book");

  // Voice dial state (Part 1 live Sarvam check)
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

  // Minimal 1-focus room creation state
  const [readerAName, setReaderAName] = useState("");
  const [readerBName, setReaderBName] = useState("");
  const [creating, setCreating] = useState(false);
  const [roomError, setRoomError] = useState("");
  const [created, setCreated] = useState<CreatedRoom | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return () => {
      if (tickRef.current) window.clearInterval(tickRef.current);
      if (recorderRef.current) void recorderRef.current.stop();
    };
  }, []);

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
        setNote("Part 2 unlocked. Invite a friend to read the other half.");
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
      setNote("Mic unavailable here. Try the sample below.");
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
      setNote("Allow mic access, or try the sample below.");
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

  async function playSample() {
    if (recording || checking) return;
    setChecking(true);
    setNote("");
    setBeats(null);
    setUnlocked(false);
    try {
      const res = await fetch("/samples/part1-telling.mp3");
      if (!res.ok) throw new Error("missing");
      const blob = await res.blob();
      await submitCheck([{ blob, mimeType: "audio/mpeg", name: "part1-telling.mp3" }], false);
    } catch {
      setChecking(false);
      setNote("Sample unavailable.");
    }
  }

  function openDial() {
    setView("dial");
    setNote("");
    void startRecording(false);
  }

  async function createRoom(event: React.FormEvent) {
    event.preventDefault();
    const a = readerAName.trim();
    const b = readerBName.trim();
    if (!a || !b) {
      setRoomError("Both names, please.");
      return;
    }
    setCreating(true);
    setRoomError("");
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ readerAName: a, readerBName: b }),
      });
      const data = (await res.json()) as CreatedRoom & { error?: string };
      if (!res.ok) {
        setRoomError(data.error || "Could not open room.");
        return;
      }
      setCreated(data);
    } catch {
      setRoomError("No connection. Try again.");
    } finally {
      setCreating(false);
    }
  }

  function fullUrl(path: string) {
    if (typeof window === "undefined") return path;
    return window.location.origin + path;
  }

  async function copyFriendLink() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(fullUrl(created.linkB));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setRoomError("Could not copy. Use WhatsApp.");
    }
  }

  // 1. VOICE DIAL VIEW
  if (view === "dial") {
    const keyGlyph = unlocked ? "arrow" : recording ? "stop" : "mic";
    const keyLabel = unlocked
      ? "Read with a friend"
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
        heading="Tell the story"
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
            setView("room");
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
              onClick={() => {
                if (recording) void finishRecording();
                setView("book");
              }}
            >
              Back to page
            </button>
            <span className="folio-dot" aria-hidden="true">·</span>
            <button
              type="button"
              className="dial-link"
              disabled={recording || checking}
              onClick={() => void playSample()}
            >
              Play sample
            </button>
            <span className="folio-dot" aria-hidden="true">·</span>
            <Link className="dial-link" href="/trial">
              90s solo demo
            </Link>
          </>
        }
      />
    );
  }

  // 2. MINIMAL 1-FOCUS ROOM CREATION SHEET
  if (view === "room") {
    const waHref = created
      ? "https://wa.me/?text=" +
        encodeURIComponent(
          `${created.readerAName} split a Sherlock story with you. Baaki tu bata: ${fullUrl(created.linkB)}`,
        )
      : "";

    return (
      <div className="stage-frame">
        <main className="stage-surface rag-paper book-surface">
          <div className="book-spine" aria-hidden="true" />
          <div className="book-edges" aria-hidden="true" />

          <section className="book-page">
            <header className="book-runhead">
              <span>Baaki Tu Bata</span>
              <span>Two friends</span>
            </header>
            <div className="book-rule" />

            <div className="folio-center">
              {created ? (
                <>
                  <h1 className="book-title" style={{ marginTop: 0 }}>
                    {created.readerAName} &amp; {created.readerBName}
                  </h1>
                  <p className="folio-note">
                    You get odd parts. {created.readerBName} gets even parts.
                  </p>
                  <Link className="solid-vermilion-btn" href={created.linkA}>
                    Read Part 1
                  </Link>
                  <div className="book-folio-row" style={{ justifyContent: "flex-start" }}>
                    <a
                      className="folio-link"
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Send on WhatsApp
                    </a>
                    <span className="folio-dot" aria-hidden="true">·</span>
                    <button
                      type="button"
                      className="folio-link"
                      onClick={() => void copyFriendLink()}
                    >
                      {copied ? "Copied" : "Copy link"}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <h1 className="book-title" style={{ marginTop: 0 }}>
                    Split the book
                  </h1>
                  <p className="folio-note">
                    Half each. Tell your half to unlock theirs.
                  </p>
                  <form className="sheet-form" onSubmit={(e) => void createRoom(e)}>
                    <label className="sheet-field">
                      <span>You</span>
                      <input
                        type="text"
                        name="readerAName"
                        value={readerAName}
                        onChange={(e) => setReaderAName(e.target.value)}
                        placeholder="Asha"
                        maxLength={24}
                        autoComplete="given-name"
                        required
                      />
                    </label>
                    <label className="sheet-field">
                      <span>Your friend</span>
                      <input
                        type="text"
                        name="readerBName"
                        value={readerBName}
                        onChange={(e) => setReaderBName(e.target.value)}
                        placeholder="Ravi"
                        maxLength={24}
                        autoComplete="off"
                        required
                      />
                    </label>
                    {roomError ? <p className="inline-error">{roomError}</p> : null}
                    <button type="submit" className="solid-vermilion-btn" disabled={creating}>
                      {creating ? "Opening…" : "Open room"}
                    </button>
                  </form>
                </>
              )}
            </div>
          </section>

          <footer className="book-dock" style={{ paddingTop: 0 }}>
            <div className="book-folio-row">
              <button
                type="button"
                className="folio-link"
                onClick={() => {
                  setCreated(null);
                  setRoomError("");
                  setView("book");
                }}
              >
                Back to Part 1
              </button>
            </div>
          </footer>
        </main>
      </div>
    );
  }

  // 3. DEFAULT LANDING (< 5 SECONDS, ZERO FORM GATE): OPEN CLOTH-SPINE BOOK ON PART 1
  return (
    <OpenBook
      bookTitle="The Speckled Band"
      partNumber={1}
      title={partTitle}
      paragraphs={paragraphs}
      actionLabel="Tell your half"
      onAction={openDial}
      folio={
        <>
          <button
            type="button"
            className="folio-link"
            onClick={() => setView("room")}
          >
            Read with a friend
          </button>
          <span className="folio-dot" aria-hidden="true">·</span>
          <span>1</span>
          <span className="folio-dot" aria-hidden="true">·</span>
          <Link className="folio-link" href="/trial">
            90s solo demo
          </Link>
        </>
      }
    />
  );
}
