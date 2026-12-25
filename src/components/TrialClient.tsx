"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChunkedRecorder } from "@/lib/chunked-recorder";
import { Ambient, BackChevron, RoomCreatorInline } from "./HomeLanding";
import { playClick, playStampThud, playVerdict, prefersReducedMotion, SN_TUNING } from "@/lib/second-nature";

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

function verdictStampLabel(verdict: ChallengeResponse["verdict"]): string {
  if (verdict === "honest_film") return "The film changed it";
  if (verdict === "honest_book") return "Honest · In the book";
  if (verdict === "caught") return "Caught";
  return "You two decide";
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
  const [recoiling, setRecoiling] = useState(false);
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
    playStampThud();
    setChallengeError("");
    if (SN_TUNING.hitstopEnabled && !prefersReducedMotion()) {
      if (SN_TUNING.recoilEnabled) setRecoiling(true);
      window.setTimeout(() => {
        setRecoiling(false);
        setStamped(true);
      }, SN_TUNING.hitstopMs);
    } else {
      setStamped(true);
    }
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
      playVerdict(data.verdict === "caught" || data.verdict === "honest_film" ? "caught" : data.verdict === "honest_book" ? "honest" : "neutral");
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
      playVerdict(data.verdict === "caught" || data.verdict === "honest_film" ? "caught" : data.verdict === "honest_book" ? "honest" : "neutral");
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

  const sheetOpen = stamped || showTryLeaf;

  function togglePlayPause() {
    playClick();
    if (playing) {
      stopAudio();
      return;
    }
    if (audioMode === "te" && progress > 0 && !enDissolvedAll && currentTime > 0) {
      playTrack("/audio/trial/part6-te.mp3", true, false);
      return;
    }
    setAudioMode("en");
    playTrack("/audio/trial/part6-en-cloned.wav", true, true);
  }

  function chooseLanguage(mode: "te" | "en") {
    if (mode === audioMode && playing) return;
    playClick();
    if (mode === "te") handlePlayOriginalTelugu();
    else {
      setAudioMode("en");
      playTrack("/audio/trial/part6-en-cloned.wav", true, true);
    }
  }

  const closeSheet = () => {
    stopAudio();
    recorderRef.current?.cancel();
    setRecordingChallenge(false);
    setStamped(false);
    setShowTryLeaf(false);
    setShowCreateRoom(false);
  };

  return (
    <div className="lg-canvas">
      <Ambient />
      <div className="lg-col" style={sheetOpen ? { visibility: "hidden" } : undefined} aria-hidden={sheetOpen || undefined}>
        <header className="lg-top">
          <BackChevron href="/" />
        </header>

        <main className="lg-stage-wrap">
          <section className={recoiling ? "lg-stage lg-glass lg-recoil" : "lg-stage lg-glass"} aria-label="Part 6 telling">
            <div className="lp-living-prose">
              {PHRASES.map((phrase, i) => {
                const showEnglish =
                  audioMode === "en" && (enDissolvedAll || progress >= phrase.threshold);
                return (
                  <span key={i} className="lp-phrase">
                    <span
                      className={`lp-phrase-layer lp-phrase-te ${showEnglish ? "dissolved" : "active"}`}
                      aria-hidden={showEnglish}
                      lang="te"
                    >
                      {phrase.te}
                    </span>
                    <span
                      className={`lp-phrase-layer lp-phrase-en ${showEnglish ? "active" : "dissolved"}`}
                      aria-hidden={!showEnglish}
                    >
                      {phrase.en}
                    </span>
                  </span>
                );
              })}
            </div>

            <div className="lg-bar">
              <button
                type="button"
                className="lg-play"
                onClick={togglePlayPause}
                aria-label={playing ? "Pause" : "Play"}
              >
                {playing ? (
                  <svg width="16" height="18" viewBox="0 0 16 18" fill="currentColor" aria-hidden="true">
                    <rect x="2" y="1" width="4.5" height="16" rx="1.4" />
                    <rect x="9.5" y="1" width="4.5" height="16" rx="1.4" />
                  </svg>
                ) : (
                  <svg width="16" height="18" viewBox="0 0 16 18" fill="currentColor" aria-hidden="true">
                    <path d="M3.5 1.8v14.4c0 .8.9 1.3 1.6.9l11-7.2c.6-.4.6-1.4 0-1.8l-11-7.2c-.7-.4-1.6.1-1.6.9z" />
                  </svg>
                )}
              </button>

              <div className="lg-seg" role="group" aria-label="Language">
                <button
                  type="button"
                  className="telugu"
                  aria-pressed={audioMode === "te"}
                  onClick={() => chooseLanguage("te")}
                  lang="te"
                >
                  తెలుగు
                </button>
                <button
                  type="button"
                  aria-pressed={audioMode === "en"}
                  onClick={() => chooseLanguage("en")}
                >
                  English
                </button>
              </div>
            </div>

            {progress > 0 && (
              <div className="lg-progress" aria-hidden="true">
                <span style={{ transform: `scaleX(${progress})` }} />
              </div>
            )}
          </section>

          <p className="lg-fine">AI voice · made from Srinivas&apos;s recording</p>
        </main>

        <div className="lg-dock">
          <button type="button" className="lg-abaddham" onClick={handleStampPress} lang="te">
            <span className="te">అబద్ధం!</span>
            <span className="en">· Lie</span>
          </button>
        </div>
      </div>

      {sheetOpen && (
        <div
          className="lg-scrim"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeSheet();
          }}
        >
          <div className="lg-sheet">
            <div className="lg-grabber" aria-hidden="true" />

            {/* Speak the challenge */}
            {stamped && !challengeResult && !showTryLeaf && (
              <>
                <h2 className="lg-title">Say what sounds wrong.</h2>
                <div className="lg-center" style={{ flex: "none", padding: "6px 0" }}>
                  <button
                    type="button"
                    className={`lg-mic ${recordingChallenge ? "rec" : ""}`}
                    onClick={() => void toggleChallengeRecord()}
                    disabled={challengeLoading}
                    aria-label={recordingChallenge ? "Stop and send" : "Speak your challenge"}
                  >
                    {recordingChallenge ? (
                      <span style={{ width: 24, height: 24, borderRadius: 6, background: "#fff" }} />
                    ) : (
                      <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                        <rect x="9" y="2" width="6" height="12" rx="3" />
                        <path d="M5 10a7 7 0 0 0 14 0" />
                        <line x1="12" y1="17" x2="12" y2="21" />
                      </svg>
                    )}
                  </button>
                  {(recordingChallenge || challengeLoading) && (
                    <p className="lg-body tabular">
                      {challengeLoading ? "Checking the book…" : `Listening… ${elapsedSec}s · tap to send`}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  className="lg-glass-btn"
                  onClick={() => void runSampleChallenge()}
                  disabled={challengeLoading || recordingChallenge}
                >
                  Use a sample challenge
                </button>
                {challengeError && <p className="lg-error">{challengeError}</p>}
              </>
            )}

            {/* Verdict + proof */}
            {challengeResult && !showTryLeaf && (
              <>
                <span
                  className={`lg-verdict lg-stagger-1 ${
                    challengeResult.verdict === "honest_film" || challengeResult.verdict === "caught" ? "red" : ""
                  }`}
                >
                  {verdictStampLabel(challengeResult.verdict)}
                </span>
                <p className="lg-said lg-stagger-2">&ldquo;{challengeResult.accusationText}&rdquo;</p>
                {challengeResult.proofCaption && (
                  <blockquote className="lg-proof lg-stagger-3">
                    <p>&ldquo;{challengeResult.proofCaption}&rdquo;</p>
                    <cite>Homer, The Odyssey · Book XXIV</cite>
                  </blockquote>
                )}
                {challengeResult.proofAudioUrl && (
                  <button
                    type="button"
                    className="lg-text"
                    onClick={() => playTrack(challengeResult.proofAudioUrl!, false, false)}
                  >
                    Hear the proof line
                  </button>
                )}
                <button
                  type="button"
                  className="lg-cta wide"
                  onClick={() => {
                    stopAudio();
                    setShowTryLeaf(true);
                  }}
                >
                  Try your own voice
                </button>
              </>
            )}

            {/* Now you try: live voice bridge */}
            {showTryLeaf && !showCreateRoom && (
              <>
                {!consentGiven ? (
                  <>
                    <h2 className="lg-title">Now you try.</h2>
                    <p className="lg-body">
                      Your recording goes to Sarvam to bridge your voice, then gets deleted immediately. Nothing is saved.
                    </p>
                    <button type="button" className="lg-cta wide" onClick={() => setConsentGiven(true)}>
                      OK, use my voice
                    </button>
                  </>
                ) : (
                  <>
                    {!tryResult && <h2 className="lg-title">Speak in Telugu or English.</h2>}
                    <div className="lg-center" style={{ flex: "none", padding: "4px 0" }}>
                      {!tryResult && (
                        <button
                          type="button"
                          className={`lg-mic ${recordingTry ? "rec" : ""}`}
                          onClick={() => void toggleTryBridgeRecord()}
                          disabled={tryLoading}
                          aria-label={recordingTry ? "Stop recording" : "Start recording"}
                        >
                          {recordingTry ? (
                            <span style={{ width: 24, height: 24, borderRadius: 6, background: "#fff" }} />
                          ) : (
                            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                              <rect x="9" y="2" width="6" height="12" rx="3" />
                              <path d="M5 10a7 7 0 0 0 14 0" />
                              <line x1="12" y1="17" x2="12" y2="21" />
                            </svg>
                          )}
                        </button>
                      )}
                      {(recordingTry || tryLoading) && (
                        <p className="lg-body tabular">
                          {tryLoading ? "Bridging your voice…" : `Recording… ${elapsedSec}s · tap to stop`}
                        </p>
                      )}
                    </div>
                    {tryError && <p className="lg-error">{tryError}</p>}
                    {tryResult && (
                      <>
                        <div className="lg-proof">
                          <p className={tryResult.targetLanguage === "te-IN" ? "telugu" : ""}>
                            {tryResult.translatedText}
                          </p>
                          <cite>AI voice, made from your recording · Deleted right after</cite>
                        </div>
                        {tryAudioUrl ? (
                          <button
                            type="button"
                            className="lg-glass-btn"
                            onClick={() => playTrack(tryAudioUrl, false, false)}
                          >
                            Play again
                          </button>
                        ) : (
                          tryResult.fallbackReason && <p className="lg-body">{tryResult.fallbackReason}</p>
                        )}
                      </>
                    )}
                  </>
                )}
                <button type="button" className="lg-text" onClick={() => setShowCreateRoom(true)}>
                  Read half with a friend
                </button>
              </>
            )}

            {showTryLeaf && showCreateRoom && (
              <RoomCreatorInline onClose={() => setShowCreateRoom(false)} />
            )}

            <button type="button" className="lg-text" onClick={closeSheet}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
