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

const TELUGU_LINE =
  "అరేయ్ విను! ఇరవై ఏళ్ళ తర్వాత ఇంటికొచ్చాడు. ఇంటి నిండా పెళ్ళికొడుకులే! అందర్నీ లేపేసి, మళ్ళీ రాజయ్యి కూర్చున్నాడు!";

const ENGLISH_LINE =
  "Dude listen, he comes back after 20 years. House is full of guys trying to marry his wife. He wiped them all out and sat right back down as king.";

export function TrialClient() {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [audioMode, setAudioMode] = useState<"te" | "en">("te");
  const [playing, setPlaying] = useState(false);

  // Step 2: Abaddham! challenge
  const [recordingChallenge, setRecordingChallenge] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [challengeLoading, setChallengeLoading] = useState(false);
  const [challengeError, setChallengeError] = useState("");
  const [challengeResult, setChallengeResult] = useState<ChallengeResponse | null>(null);

  // Step 4: Now you try (live voice bridge)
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

  function playSrc(src: string) {
    stopAudio();
    const audio = new Audio(src);
    audioRef.current = audio;
    setPlaying(true);
    audio.onended = () => {
      setPlaying(false);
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

  function switchBridgeMode(mode: "te" | "en") {
    setAudioMode(mode);
    playSrc(mode === "en" ? "/audio/trial/part6-en-cloned.wav" : "/audio/trial/part6-te.mp3");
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
      setChallengeError("Microphone permission denied — or tap Sample challenge below.");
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
        setChallengeError("Nothing recorded — try again or tap Sample challenge.");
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
      setStep(3);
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
      setStep(3);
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
        const bin = Uint8Array.from(atob(data.audioBase64), (c) => c.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bin], { type: data.audioMime || "audio/wav" }));
        if (tryAudioUrl) URL.revokeObjectURL(tryAudioUrl);
        setTryAudioUrl(url);
        playSrc(url);
      }
    } catch {
      setTryError("Network error while bridging. Try again.");
    } finally {
      setTryLoading(false);
    }
  }

  return (
    <div className="btb-shell">
      <header className="btb-topbar">
        <Link href="/" style={{ textDecoration: "none" }}>
          <Logo compact />
        </Link>
        <div className="btb-steps" aria-label={`Step ${step} of 4`}>
          {[1, 2, 3, 4].map((n) => (
            <span
              key={n}
              className={`btb-step-dot ${step === n ? "active" : step > n ? "done" : ""}`}
            />
          ))}
        </div>
      </header>

      <main
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 22,
          padding: "24px 0",
        }}
      >
        {/* STEP 1: Hear Srinivas's Telugu telling -> one tap into English in his cloned voice */}
        {step === 1 && (
          <section className="btb-enter" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <h1 className="btb-heading">Srinivas just finished Part 6 in Telugu.</h1>

            <div className="btb-surface" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                <span className="btb-badge">Saved recording</span>
                {audioMode === "en" && (
                  <span className="btb-badge ai">AI voice, made from Srinivas&apos;s recording</span>
                )}
              </div>

              <p
                className={audioMode === "te" ? "btb-prose telugu" : "btb-prose"}
                style={{ margin: 0, fontSize: "1.06rem" }}
              >
                {audioMode === "te" ? TELUGU_LINE : ENGLISH_LINE}
              </p>

              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  className={audioMode === "en" ? "btb-btn-primary" : "btb-btn-secondary"}
                  style={{ flex: 1 }}
                  onClick={() => switchBridgeMode("en")}
                >
                  {playing && audioMode === "en" ? "Playing in English…" : "Hear in English (his voice)"}
                </button>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <button
                  type="button"
                  className="btb-link-btn"
                  onClick={() => switchBridgeMode("te")}
                >
                  {playing && audioMode === "te" ? "Playing Telugu…" : "Hear the original Telugu"}
                </button>
                {playing && (
                  <button type="button" className="btb-link-btn" onClick={stopAudio}>
                    Stop
                  </button>
                )}
              </div>
            </div>

            <button
              type="button"
              className="btb-btn-primary"
              onClick={() => {
                stopAudio();
                setStep(2);
              }}
            >
              Wait—something sounds wrong →
            </button>
          </section>
        )}

        {/* STEP 2: Big red Abaddham! button */}
        {step === 2 && (
          <section className="btb-enter" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <h1 className="btb-heading">In the film, he gives up the throne. Call it out!</h1>

            <p className="btb-muted" style={{ margin: 0 }}>
              Tap the button and say what&apos;s wrong (up to 15s). Real Sarvam speech + Prism matching runs live.
            </p>

            <button
              type="button"
              className={`abaddham-btn ${recordingChallenge ? "recording" : ""}`}
              onClick={() => void toggleChallengeRecord()}
              disabled={challengeLoading}
            >
              <span className="abaddham-te">
                {recordingChallenge ? `Listening… ${elapsedSec}s` : "అబద్ధం!"}
              </span>
              <span className="abaddham-sub">
                {recordingChallenge ? "Tap to stop and check" : "Lie! — tap to speak"}
              </span>
            </button>

            <div style={{ textAlign: "center" }}>
              <button
                type="button"
                className="btb-btn-secondary"
                onClick={() => void runSampleChallenge()}
                disabled={challengeLoading || recordingChallenge}
              >
                {challengeLoading ? "Checking against Book 24…" : "Use sample challenge (labelled sample)"}
              </button>
            </div>

            {challengeError && (
              <p style={{ margin: 0, color: "var(--vermilion-deep)", fontSize: "0.92rem", fontWeight: 500 }}>
                {challengeError}
              </p>
            )}
          </section>
        )}

        {/* STEP 3: Moment replays + Proof plays + Verdict card */}
        {step === 3 && challengeResult && (
          <section className="btb-enter" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div
              className={`btb-verdict-card ${
                challengeResult.verdict === "honest_film" || challengeResult.verdict === "honest_book"
                  ? "honest"
                  : challengeResult.verdict === "caught"
                    ? "caught"
                    : ""
              }`}
              style={{ display: "flex", flexDirection: "column", gap: 10 }}
            >
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <span className="btb-badge">The Odyssey · Book 24</span>
                {challengeResult.isSample && <span className="btb-badge">Sample challenge</span>}
              </div>

              <h1 className="btb-heading">{challengeResult.verdictText}</h1>

              <p className="btb-muted" style={{ margin: 0 }}>
                You said: &ldquo;{challengeResult.accusationText}&rdquo;
              </p>
            </div>

            {challengeResult.proofCaption && (
              <div className="btb-surface" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <span className="btb-badge">Saved recording</span>
                  <span className="btb-badge ai">AI voice, made from Srinivas&apos;s recording</span>
                </div>
                <p className="btb-prose" style={{ margin: 0, fontSize: "1rem" }}>
                  &ldquo;{challengeResult.proofCaption}&rdquo;
                </p>
                <div style={{ display: "flex", gap: 10 }}>
                  <button
                    type="button"
                    className="btb-btn-secondary"
                    onClick={() => playSrc(challengeResult.proofAudioUrl || "/audio/trial/part6-proof-en.wav")}
                  >
                    Play Srinivas&apos;s proof
                  </button>
                  <button
                    type="button"
                    className="btb-btn-secondary"
                    onClick={() => playSrc("/audio/trial/part6-en-cloned.wav")}
                  >
                    Replay moment
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              className="btb-btn-primary"
              onClick={() => {
                stopAudio();
                setStep(4);
              }}
            >
              Now you try (15s live bridge) →
            </button>
          </section>
        )}

        {/* STEP 4: Now you try — live voice bridge + Start with a friend */}
        {step === 4 && (
          <section className="btb-enter" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <h1 className="btb-heading">Now hear yourself across languages.</h1>

            {!consentGiven ? (
              <div className="btb-surface" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <p className="btb-muted" style={{ margin: 0 }}>
                  Speak for ~15 seconds in any Indian language to hear yourself in English—or speak English to hear yourself in Telugu. Recordings go to Sarvam and are deleted straight afterwards.
                </p>
                <button
                  type="button"
                  className="btb-btn-primary"
                  onClick={() => setConsentGiven(true)}
                >
                  OK, use my voice
                </button>
              </div>
            ) : (
              <div className="btb-surface" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
                <button
                  type="button"
                  className={`btb-rec-key ${recordingTry ? "recording" : ""}`}
                  onClick={() => void toggleTryBridgeRecord()}
                  disabled={tryLoading}
                  aria-label={recordingTry ? "Stop recording" : "Start 15 second recording"}
                >
                  {recordingTry ? (
                    <span style={{ width: 24, height: 24, borderRadius: 6, background: "#fff8f2" }} />
                  ) : (
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="9" y="2" width="6" height="12" rx="3" />
                      <path d="M5 10a7 7 0 0 0 14 0" />
                      <line x1="12" y1="17" x2="12" y2="21" />
                    </svg>
                  )}
                </button>

                <p className="btb-muted tabular" style={{ margin: 0, textAlign: "center" }}>
                  {tryLoading
                    ? "Cloning your voice live on Sarvam…"
                    : recordingTry
                      ? `Recording… ${elapsedSec}s / 15s — tap to stop`
                      : "Tap to speak (Telugu, Hindi, Tamil, Kannada, or English)"}
                </p>

                {tryError && (
                  <p style={{ margin: 0, color: "var(--vermilion-deep)", fontSize: "0.9rem", textAlign: "center" }}>
                    {tryError}
                  </p>
                )}

                {tryResult && (
                  <div style={{ width: "100%", borderTop: "1px solid var(--rule)", paddingTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <span className="btb-badge ai">AI voice, made from your recording</span>
                      <span className="btb-badge">Deleted right after</span>
                    </div>
                    <p
                      className={tryResult.targetLanguage === "te-IN" ? "btb-prose telugu" : "btb-prose"}
                      style={{ margin: 0 }}
                    >
                      {tryResult.translatedText}
                    </p>
                    {tryAudioUrl ? (
                      <button
                        type="button"
                        className="btb-btn-secondary"
                        onClick={() => playSrc(tryAudioUrl)}
                      >
                        Play your bridged voice again
                      </button>
                    ) : (
                      <p className="btb-muted" style={{ margin: 0 }}>
                        {tryResult.fallbackReason}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {!showCreateRoom ? (
              <button
                type="button"
                className="btb-btn-primary"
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
  );
}
