"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChunkedRecorder } from "@/lib/chunked-recorder";
import { Logo } from "./Logo";
import { RoomCreatorInline } from "./HomeLanding";

type ChallengeResponse = {
  isSample?: boolean;
  accusationText: string;
  matchedBeatId: string | null;
  verdict: "honest_film" | "honest_book" | "caught" | "decide";
  verdictText: string;
  proofCaption: string | null;
  proofAudioUrl?: string;
  error?: string;
};

type TryBridgeResponse = {
  sourceLanguage: string;
  targetLanguage: "en-IN" | "te-IN";
  originalText: string;
  translatedText: string;
  audioBase64: string | null;
  audioMime?: string;
  bridgeFallback: boolean;
  fallbackReason?: string;
  error?: string;
};

const PHRASES = [
  {
    te: "అరేయ్ విను! ఇరవై ఏళ్ళ తర్వాత ఇంటికొచ్చాడు.",
    en: "Dude listen, he comes back after 20 years.",
    threshold: 0.04,
  },
  {
    te: "ఇంటి నిండా పెళ్ళికొడుకులే!",
    en: "House is full of guys trying to marry his wife.",
    threshold: 0.36,
  },
  {
    te: "అందర్నీ లేపేసి, మళ్ళీ రాజయ్యి కూర్చున్నాడు!",
    en: "He wiped them all out and sat right back down as king.",
    threshold: 0.68,
  },
];

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function verdictStampLabel(verdict: ChallengeResponse["verdict"]): string {
  if (verdict === "honest_film") return "THE FILM CHANGED IT";
  if (verdict === "honest_book") return "HONEST · IN THE BOOK";
  if (verdict === "caught") return "CAUGHT · NOT IN THE BOOK";
  return "YOU TWO DECIDE";
}

export function TrialClient() {
  // Living Ink playback state
  const [audioMode, setAudioMode] = useState<"te" | "en">("te");
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [enDissolvedAll, setEnDissolvedAll] = useState(false);

  // Stamp & Abaddham! challenge state
  const [stamped, setStamped] = useState(false);
  const [recordingChallenge, setRecordingChallenge] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [challengeLoading, setChallengeLoading] = useState(false);
  const [challengeError, setChallengeError] = useState("");
  const [challengeResult, setChallengeResult] = useState<ChallengeResponse | null>(null);

  // "Now you try" live voice bridge leaf
  const [showTryLeaf, setShowTryLeaf] = useState(false);
  const [consentGiven, setConsentGiven] = useState(false);
  const [recordingTry, setRecordingTry] = useState(false);
  const [tryLoading, setTryLoading] = useState(false);
  const [tryError, setTryError] = useState("");
  const [tryResult, setTryResult] = useState<TryBridgeResponse | null>(null);
  const [tryAudioUrl, setTryAudioUrl] = useState<string | null>(null);
  const [showCreateRoom, setShowCreateRoom] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recorderRef = useRef<ChunkedRecorder | null>(null);
  const timerRef = useRef<number | null>(null);

  function stopAudio() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlaying(false);
  }

  function playTrack(src: string, trackProgress = false, isEnglish = false) {
    stopAudio();
    const audio = new Audio(src);
    audioRef.current = audio;
    setPlaying(true);

    if (trackProgress) {
      setProgress(0);
      setCurrentTime(0);
      if (isEnglish) setEnDissolvedAll(false);

      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration)) setDuration(audio.duration);
      };
      audio.ontimeupdate = () => {
        const d = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 8;
        setDuration(d);
        setCurrentTime(audio.currentTime);
        setProgress(Math.min(1, audio.currentTime / d));
      };
    }

    audio.onended = () => {
      setPlaying(false);
      if (trackProgress) {
        setProgress(1);
        if (isEnglish) setEnDissolvedAll(true);
      }
      audioRef.current = null;
    };
    audio.onerror = () => {
      setPlaying(false);
      audioRef.current = null;
    };
    void audio.play().catch(() => setPlaying(false));
  }

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      recorderRef.current?.cancel();
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (tryAudioUrl) URL.revokeObjectURL(tryAudioUrl);
    };
  }, [tryAudioUrl]);

  function handlePrimaryPlay() {
    if (playing) {
      stopAudio();
      return;
    }
    setAudioMode("en");
    playTrack("/audio/trial/part6-en-cloned.wav", true, true);
  }

  function handlePlayOriginalTelugu() {
    setAudioMode("te");
    setEnDissolvedAll(false);
    playTrack("/audio/trial/part6-te.mp3", true, false);
  }

  function handleStampPress() {
    stopAudio();
    setStamped(true);
    setChallengeError("");
  }

  async function toggleChallengeRecord() {
    if (challengeLoading) return;
    if (recordingChallenge) {
      await finishChallengeRecord();
      return;
    }
    stopAudio();
    setChallengeError("");
    try {
      const rec = new ChunkedRecorder();
      recorderRef.current = rec;
      rec.onAutoStop = () => void finishChallengeRecord();
      await rec.start(15_000);
      setRecordingChallenge(true);
      setElapsedSec(0);
      timerRef.current = window.setInterval(() => {
        setElapsedSec(Math.ceil((rec.elapsedMs() || 0) / 1000));
      }, 200);
    } catch {
      setChallengeError("Microphone permission denied — or tap Use sample challenge below.");
    }
  }

  async function finishChallengeRecord() {
    const rec = recorderRef.current;
    if (!rec) return;
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    setRecordingChallenge(false);
    setChallengeLoading(true);
    setChallengeError("");

    try {
      const { playback, chunks } = await rec.stopWithPlayback(true);
      const fileBlob = playback?.blob ?? chunks[0]?.blob;
      if (!fileBlob || fileBlob.size === 0) {
        setChallengeError("Nothing recorded — try again or use the sample challenge.");
        return;
      }
      const form = new FormData();
      form.append("audio", fileBlob, "challenge.wav");
      const res = await fetch("/api/trial/challenge", { method: "POST", body: form });
      const data = (await res.json()) as ChallengeResponse;
      if (!res.ok) {
        setChallengeError(data.error || "Could not check your challenge.");
        return;
      }
      setChallengeResult(data);
    } catch {
      setChallengeError("Network error while checking challenge. Try again.");
    } finally {
      setChallengeLoading(false);
    }
  }

  async function runSampleChallenge() {
    stopAudio();
    setChallengeLoading(true);
    setChallengeError("");
    try {
      const res = await fetch("/api/trial/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sample: true }),
      });
      const data = (await res.json()) as ChallengeResponse;
      if (!res.ok) {
        setChallengeError(data.error || "Could not run sample challenge.");
        return;
      }
      setChallengeResult(data);
    } catch {
      setChallengeError("Network error. Try again.");
    } finally {
      setChallengeLoading(false);
    }
  }

  async function toggleTryBridgeRecord() {
    if (tryLoading) return;
    if (recordingTry) {
      await finishTryBridgeRecord();
      return;
    }
    stopAudio();
    setTryError("");
    try {
      const rec = new ChunkedRecorder();
      recorderRef.current = rec;
      rec.onAutoStop = () => void finishTryBridgeRecord();
      await rec.start(15_000);
      setRecordingTry(true);
      setElapsedSec(0);
      timerRef.current = window.setInterval(() => {
        setElapsedSec(Math.ceil((rec.elapsedMs() || 0) / 1000));
      }, 200);
    } catch {
      setTryError("Allow microphone access to try the live voice bridge.");
    }
  }

  async function finishTryBridgeRecord() {
    const rec = recorderRef.current;
    if (!rec) return;
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    setRecordingTry(false);
    setTryLoading(true);
    setTryError("");

    try {
      const { playback, chunks } = await rec.stopWithPlayback(true);
      const fileBlob = playback?.blob ?? chunks[0]?.blob;
      if (!fileBlob || fileBlob.size === 0) {
        setTryError("Nothing recorded — speak for 5–15 seconds and tap stop.");
        return;
      }
      const form = new FormData();
      form.append("consent", "true");
      form.append("audio", fileBlob, "try-bridge.wav");
      const res = await fetch("/api/trial/try-bridge", { method: "POST", body: form });
      const data = (await res.json()) as TryBridgeResponse;
      if (!res.ok) {
        setTryError(data.error || "Could not bridge your voice right now.");
        return;
      }
      setTryResult(data);
      if (data.audioBase64) {
        const binary = atob(data.audioBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        const blob = new Blob([bytes], { type: data.audioMime || "audio/wav" });
        const url = URL.createObjectURL(blob);
        setTryAudioUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
        playTrack(url, false, false);
      }
    } catch {
      setTryError("Network error while bridging your voice. Try again.");
    } finally {
      setTryLoading(false);
    }
  }

  return (
    <div className="lp-desk">
      <div className="lp-page">
        <header className="lp-runhead">
          <Link href="/" style={{ textDecoration: "none" }}>
            <Logo />
          </Link>
          <span className="lp-folio-num">Part VI · Page 6</span>
        </header>

        <main
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: showTryLeaf || challengeResult ? "flex-start" : "space-between",
            gap: 24,
            padding: "24px 0 18px",
          }}
        >
          {/* PAGE 6 PROSE WITH LIVING INK DISSOLVE */}
          {!showTryLeaf && (
            <>
              <section style={{ display: "flex", flexDirection: "column", gap: 18 }}>
                <p className="lp-italic-note">
                  Srinivas tells Part VI from the book:
                </p>

                <div className="lp-living-prose">
                  {stamped && (
                    <span className="lp-page-ink-mark" aria-hidden="true">
                      అబద్ధం!
                    </span>
                  )}

                  {PHRASES.map((phrase, idx) => {
                    const showEnglish =
                      audioMode === "en" && (enDissolvedAll || progress >= phrase.threshold);
                    return (
                      <span key={idx} className="lp-phrase">
                        <span
                          className={`lp-phrase-layer lp-phrase-te ${
                            showEnglish ? "dissolved" : "active"
                          }`}
                          aria-hidden={showEnglish}
                        >
                          {phrase.te}
                        </span>
                        <span
                          className={`lp-phrase-layer lp-phrase-en ${
                            showEnglish ? "active" : "dissolved"
                          }`}
                          aria-hidden={!showEnglish}
                        >
                          {phrase.en}
                        </span>
                      </span>
                    );
                  })}
                </div>

                {/* Hairline ink progress + time */}
                <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 4 }}>
                  <div className="lp-ink-track" aria-hidden="true">
                    <div
                      className="lp-ink-fill"
                      style={{ transform: `scaleX(${progress})` }}
                    />
                  </div>

                  <div className="lp-play-row">
                    <button
                      type="button"
                      className="lp-play-trigger"
                      onClick={handlePrimaryPlay}
                    >
                      <span className="lp-play-dot" aria-hidden="true">
                        {playing && audioMode === "en" ? (
                          <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor">
                            <rect x="1.5" y="1" width="2.5" height="8" />
                            <rect x="6" y="1" width="2.5" height="8" />
                          </svg>
                        ) : (
                          <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor">
                            <polygon points="2,1 9,5 2,9" />
                          </svg>
                        )}
                      </span>
                      <span>
                        {playing && audioMode === "en"
                          ? "Pause English voice"
                          : "Listen in his English voice"}
                      </span>
                    </button>

                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <button
                        type="button"
                        className="lp-link"
                        style={{ fontSize: "0.84rem" }}
                        onClick={handlePlayOriginalTelugu}
                      >
                        {playing && audioMode === "te" ? "Playing Telugu…" : "Original Telugu"}
                      </button>
                      <span className="lp-colophon tabular" style={{ fontSize: "0.78rem" }}>
                        {fmtTime(currentTime)}
                        {duration > 0 ? ` / ${fmtTime(duration)}` : ""}
                      </span>
                    </div>
                  </div>

                  <p className="lp-colophon">
                    Saved recording · AI voice, made from Srinivas&apos;s recording
                  </p>
                </div>
              </section>

              {/* WET RED-INK ABADDHAM! STAMP — IMMEDIATELY REACHABLE ON PAGE 6 */}
              {!stamped && !challengeResult && (
                <section
                  style={{
                    borderTop: "1px solid var(--rule)",
                    paddingTop: 22,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <p className="lp-italic-note" style={{ textAlign: "center" }}>
                    Wait — didn&apos;t the film end differently?
                  </p>
                  <div className="lp-stamp-wrap" style={{ width: "100%" }}>
                    <button
                      type="button"
                      className="lp-stamp-btn"
                      onClick={handleStampPress}
                    >
                      <span className="lp-stamp-te">అబద్ధం!</span>
                      <span className="lp-stamp-sub">Stamp to call it out · Lie!</span>
                    </button>
                  </div>
                </section>
              )}

              {/* STAMPED: 15s SPOKEN CHALLENGE LEAF */}
              {stamped && !challengeResult && (
                <section className="lp-proof-leaf">
                  <h2 className="lp-heading">Call out what sounds wrong.</h2>
                  <p className="lp-italic-note">
                    Speak in English or Telugu — up to 15 seconds.
                  </p>

                  <div className="lp-stamp-wrap">
                    <button
                      type="button"
                      className={`lp-stamp-btn ${recordingChallenge ? "recording" : ""}`}
                      onClick={() => void toggleChallengeRecord()}
                      disabled={challengeLoading}
                    >
                      <span className="lp-stamp-te tabular">
                        {recordingChallenge ? `Listening… ${elapsedSec}s` : "అబద్ధం!"}
                      </span>
                      <span className="lp-stamp-sub">
                        {challengeLoading
                          ? "Matching against Book XXIV…"
                          : recordingChallenge
                            ? "Tap to send challenge"
                            : "Tap to speak your challenge"}
                      </span>
                    </button>
                  </div>

                  <div style={{ display: "flex", justifyContent: "center" }}>
                    <button
                      type="button"
                      className="lp-link"
                      onClick={() => void runSampleChallenge()}
                      disabled={challengeLoading || recordingChallenge}
                    >
                      Use sample challenge
                    </button>
                  </div>

                  {challengeError && (
                    <p
                      style={{
                        margin: 0,
                        color: "var(--vermilion-deep)",
                        fontSize: "0.88rem",
                        textAlign: "center",
                      }}
                    >
                      {challengeError}
                    </p>
                  )}
                </section>
              )}

              {/* PROOF PEEL & VERDICT STAMP */}
              {challengeResult && (
                <section className="lp-proof-leaf">
                  <span
                    className={`lp-verdict-stamp ${
                      challengeResult.verdict === "honest_film" ||
                      challengeResult.verdict === "caught"
                        ? "vermilion"
                        : ""
                    }`}
                  >
                    {verdictStampLabel(challengeResult.verdict)}
                  </span>

                  <h2 className="lp-heading">{challengeResult.verdictText}</h2>

                  <p className="lp-italic-note">
                    You asked: &ldquo;{challengeResult.accusationText}&rdquo;
                  </p>

                  {challengeResult.proofCaption && (
                    <blockquote className="lp-proof-quote">
                      &ldquo;{challengeResult.proofCaption}&rdquo;
                      <footer
                        className="lp-colophon"
                        style={{ fontStyle: "normal", marginTop: 6 }}
                      >
                        Homer, The Odyssey · Book XXIV
                      </footer>
                    </blockquote>
                  )}

                  <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="lp-link"
                      onClick={() =>
                        playTrack("/audio/trial/part6-en-cloned.wav", false, false)
                      }
                    >
                      Replay the moment
                    </button>
                    {challengeResult.proofAudioUrl && (
                      <button
                        type="button"
                        className="lp-link"
                        onClick={() =>
                          playTrack(challengeResult.proofAudioUrl!, false, false)
                        }
                      >
                        Hear proof line
                      </button>
                    )}
                  </div>

                  <hr className="lp-rule" />

                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <button
                      type="button"
                      className="lp-btn-vermilion"
                      onClick={() => {
                        stopAudio();
                        setShowTryLeaf(true);
                      }}
                    >
                      Now you try — 15s voice bridge
                    </button>
                    <button
                      type="button"
                      className="lp-link"
                      onClick={() => {
                        stopAudio();
                        setShowTryLeaf(true);
                        setShowCreateRoom(true);
                      }}
                    >
                      Read half with a friend
                    </button>
                  </div>
                </section>
              )}
            </>
          )}

          {/* NOW YOU TRY: 15s LIVE VOICE BRIDGE LEAF */}
          {showTryLeaf && (
            <section
              className="lp-enter"
              style={{ display: "flex", flexDirection: "column", gap: 20 }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "baseline",
                }}
              >
                <h1 className="lp-heading">Now you try.</h1>
                <button
                  type="button"
                  className="lp-link"
                  onClick={() => {
                    stopAudio();
                    setShowTryLeaf(false);
                  }}
                >
                  Back to Page 6
                </button>
              </div>

              <p className="lp-italic-note">
                Speak for up to 15 seconds in Telugu or English. Hear yourself back in the other language, in your own voice.
              </p>

              {!consentGiven ? (
                <div
                  style={{
                    borderTop: "1px solid var(--rule-strong)",
                    paddingTop: 18,
                    display: "flex",
                    flexDirection: "column",
                    gap: 14,
                  }}
                >
                  <p className="lp-prose" style={{ margin: 0, fontSize: "1.02rem" }}>
                    Your recording goes to Sarvam to bridge your voice, then gets deleted immediately. Nothing is saved.
                  </p>
                  <button
                    type="button"
                    className="lp-btn-vermilion"
                    onClick={() => setConsentGiven(true)}
                  >
                    OK, use my voice
                  </button>
                </div>
              ) : (
                <div
                  style={{
                    borderTop: "1px solid var(--rule-strong)",
                    paddingTop: 22,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 14,
                  }}
                >
                  <button
                    type="button"
                    className={`lp-rec-circle ${recordingTry ? "recording" : ""}`}
                    onClick={() => void toggleTryBridgeRecord()}
                    disabled={tryLoading}
                    aria-label={recordingTry ? "Stop recording" : "Start recording"}
                  >
                    {recordingTry ? (
                      <span
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: 3,
                          background: "#FBF6EE",
                        }}
                      />
                    ) : (
                      <svg
                        width="26"
                        height="26"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                      >
                        <rect x="9" y="2" width="6" height="12" rx="3" />
                        <path d="M5 10a7 7 0 0 0 14 0" />
                        <line x1="12" y1="17" x2="12" y2="21" />
                      </svg>
                    )}
                  </button>

                  <p className="lp-italic-note tabular" style={{ textAlign: "center" }}>
                    {tryLoading
                      ? "Translating & bridging your voice…"
                      : recordingTry
                        ? `Recording… ${elapsedSec}s — tap to stop`
                        : "Tap to speak (Telugu or English · up to 15s)"}
                  </p>

                  {tryError && (
                    <p
                      style={{
                        margin: 0,
                        color: "var(--vermilion-deep)",
                        fontSize: "0.88rem",
                        textAlign: "center",
                      }}
                    >
                      {tryError}
                    </p>
                  )}

                  {tryResult && (
                    <div
                      className="lp-proof-leaf"
                      style={{ width: "100%", marginTop: 8 }}
                    >
                      <p
                        className={
                          tryResult.targetLanguage === "te-IN"
                            ? "lp-prose telugu"
                            : "lp-prose"
                        }
                        style={{ margin: 0 }}
                      >
                        {tryResult.translatedText}
                      </p>
                      <p className="lp-colophon">
                        AI voice, made from your recording · Deleted right after
                      </p>
                      {tryAudioUrl ? (
                        <button
                          type="button"
                          className="lp-btn-ink"
                          onClick={() => playTrack(tryAudioUrl, false, false)}
                        >
                          Play your bridged voice again
                        </button>
                      ) : (
                        tryResult.fallbackReason && (
                          <p className="lp-italic-note">{tryResult.fallbackReason}</p>
                        )
                      )}
                    </div>
                  )}
                </div>
              )}

              <hr className="lp-rule" />

              {!showCreateRoom ? (
                <button
                  type="button"
                  className="lp-btn-ink"
                  onClick={() => setShowCreateRoom(true)}
                >
                  Read half with a friend
                </button>
              ) : (
                <RoomCreatorInline onClose={() => setShowCreateRoom(false)} />
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
