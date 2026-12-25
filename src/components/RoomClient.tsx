"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChunkedRecorder } from "@/lib/chunked-recorder";
import type { RoomClientState } from "@/lib/room-view";
import { Ambient, BackChevron } from "./HomeLanding";

const ROMAN = ["I", "II", "III", "IV", "V", "VI"];

function romanPart(n: number): string {
  return ROMAN[n - 1] ?? String(n);
}

function verdictStampLabel(verdict: string | null): string {
  if (verdict === "honest_film") return "The film changed it";
  if (verdict === "honest_book") return "Honest · In the book";
  if (verdict === "caught") return "Caught";
  return "You two decide";
}

export function RoomClient({
  initialState,
  token,
}: {
  initialState: RoomClientState;
  token: string;
}) {
  const [state, setState] = useState<RoomClientState>(initialState);
  const [readInEnglish, setReadInEnglish] = useState(false);

  // Voice consent & telling recorder
  const [consentSaving, setConsentSaving] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [previousTranscript, setPreviousTranscript] = useState("");
  const [nudge, setNudge] = useState<string | null>(null);
  const [error, setError] = useState("");

  // Listening & audio playback
  const [audioVariant, setAudioVariant] = useState<"bridged" | "original">("bridged");
  const [playingAudio, setPlayingAudio] = useState(false);
  const [playProgress, setPlayProgress] = useState(0);
  const [playTime, setPlayTime] = useState(0);
  const [playDuration, setPlayDuration] = useState(0);

  // Abaddham! challenge recorder (listener) & proof recorder (teller)
  const [recordingChallenge, setRecordingChallenge] = useState(false);
  const [challengeBusy, setChallengeBusy] = useState(false);
  const [challengeMsg, setChallengeMsg] = useState("");
  const [recordingProof, setRecordingProof] = useState(false);
  const [proofBusy, setProofBusy] = useState(false);

  // Cleanup / delete voice & audio
  const [deletingAudio, setDeletingAudio] = useState(false);
  const [deleteNotice, setDeleteNotice] = useState("");

  const recorderRef = useRef<ChunkedRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const refreshState = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(state.id)}?k=${encodeURIComponent(token)}`,
        { cache: "no-store" },
      );
      if (res.ok) {
        const next = (await res.json()) as RoomClientState;
        setState(next);
      }
    } catch {
      // ignore transient poll errors
    }
  }, [state.id, token]);

  useEffect(() => {
    if (state.phase === "finished") return;
    if (!state.isMyTurn || state.activeChallenge) {
      const id = window.setInterval(() => void refreshState(), 6000);
      return () => window.clearInterval(id);
    }
  }, [state.isMyTurn, state.phase, state.activeChallenge, refreshState]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      recorderRef.current?.cancel();
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  function stopAudio() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlayingAudio(false);
  }

  function playUrl(url: string, trackProgress = false) {
    stopAudio();
    const audio = new Audio(url);
    audioRef.current = audio;
    setPlayingAudio(true);

    if (trackProgress) {
      setPlayProgress(0);
      setPlayTime(0);
      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration)) setPlayDuration(audio.duration);
      };
      audio.ontimeupdate = () => {
        const d = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 1;
        setPlayDuration(d);
        setPlayTime(audio.currentTime);
        setPlayProgress(Math.min(1, audio.currentTime / d));
      };
    }

    audio.onended = () => {
      setPlayingAudio(false);
      if (trackProgress) setPlayProgress(1);
      audioRef.current = null;
    };
    audio.onerror = () => {
      setPlayingAudio(false);
      audioRef.current = null;
    };
    void audio.play().catch(() => setPlayingAudio(false));
  }

  async function advancePhase() {
    setError("");
    stopAudio();
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(state.id)}/advance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error || "Could not advance.");
        return;
      }
      await refreshState();
    } catch {
      setError("Network error. Try again.");
    }
  }

  async function grantVoiceConsent() {
    setConsentSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(state.id)}/voice`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, consent: true }),
      });
      if (!res.ok) {
        setError("Could not save voice consent.");
        return;
      }
      setState((prev) => ({ ...prev, voiceConsentB: true }));
    } catch {
      setError("Network error.");
    } finally {
      setConsentSaving(false);
    }
  }

  async function toggleTellRecord() {
    if (submitting) return;
    if (recording) {
      await finishTellRecord();
      return;
    }
    setError("");
    setNudge(null);
    try {
      const rec = new ChunkedRecorder();
      recorderRef.current = rec;
      rec.onAutoStop = () => void finishTellRecord();
      await rec.start(120_000);
      setRecording(true);
      setElapsedSec(0);
      timerRef.current = window.setInterval(() => {
        setElapsedSec(Math.ceil((rec.elapsedMs() || 0) / 1000));
      }, 250);
    } catch {
      setError("Allow microphone access to tell your part.");
    }
  }

  async function finishTellRecord() {
    const rec = recorderRef.current;
    if (!rec) return;
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    setRecording(false);
    setSubmitting(true);
    setError("");

    try {
      const { chunks, playback } = await rec.stopWithPlayback(true);
      if (chunks.length === 0) {
        setError("No recording captured. Try again.");
        return;
      }
      const form = new FormData();
      form.append("token", token);
      form.append("voiceConsent", String(state.voiceConsentB));
      if (previousTranscript) form.append("previousTranscript", previousTranscript);
      chunks.forEach((c, i) => form.append("chunks", c.blob, `chunk-${i}.wav`));
      if (playback) form.append("playback", playback.blob, "telling.wav");

      const res = await fetch(`/api/rooms/${encodeURIComponent(state.id)}/tell`, {
        method: "POST",
        body: form,
      });
      const data = (await res.json()) as {
        unlocked?: boolean;
        nudge?: string | null;
        transcript?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || "Could not check your telling.");
        return;
      }
      if (data.unlocked) {
        setPreviousTranscript("");
        setNudge(null);
        await refreshState();
      } else {
        if (data.transcript) setPreviousTranscript(data.transcript);
        setNudge(data.nudge || "Tell a little more of what happened.");
        await refreshState();
      }
    } catch {
      setError("Network error while checking your telling.");
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleChallengeRecord() {
    if (challengeBusy || !state.incomingTelling) return;
    if (recordingChallenge) {
      await finishChallengeRecord();
      return;
    }
    stopAudio();
    setError("");
    setChallengeMsg("");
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
      setError("Allow microphone access to call Abaddham!");
    }
  }

  async function finishChallengeRecord() {
    const rec = recorderRef.current;
    if (!rec || !state.incomingTelling) return;
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    setRecordingChallenge(false);
    setChallengeBusy(true);
    setError("");

    try {
      const { playback, chunks } = await rec.stopWithPlayback(true);
      const blob = playback?.blob ?? chunks[0]?.blob;
      if (!blob || blob.size === 0) {
        setError("Nothing recorded — try again.");
        return;
      }
      const form = new FormData();
      form.append("roomId", state.id);
      form.append("token", token);
      form.append("tellingId", state.incomingTelling.id);
      form.append("audio", blob, "challenge.wav");

      const res = await fetch("/api/challenge", { method: "POST", body: form });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setError(data.error || "Could not send challenge.");
        return;
      }
      setChallengeMsg(data.message || "Challenge sent.");
      await refreshState();
    } catch {
      setError("Network error while sending challenge.");
    } finally {
      setChallengeBusy(false);
    }
  }

  async function toggleProofRecord() {
    if (proofBusy || !state.activeChallenge) return;
    if (recordingProof) {
      await finishProofRecord();
      return;
    }
    stopAudio();
    setError("");
    try {
      const rec = new ChunkedRecorder();
      recorderRef.current = rec;
      rec.onAutoStop = () => void finishProofRecord();
      await rec.start(20_000);
      setRecordingProof(true);
      setElapsedSec(0);
      timerRef.current = window.setInterval(() => {
        setElapsedSec(Math.ceil((rec.elapsedMs() || 0) / 1000));
      }, 200);
    } catch {
      setError("Allow microphone access to read the proof line.");
    }
  }

  async function finishProofRecord() {
    const rec = recorderRef.current;
    if (!rec || !state.activeChallenge) return;
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    setRecordingProof(false);
    setProofBusy(true);
    setError("");

    try {
      const { playback, chunks } = await rec.stopWithPlayback(true);
      const blob = playback?.blob ?? chunks[0]?.blob;
      if (!blob || blob.size === 0) {
        setError("Nothing recorded — read the line aloud and tap stop.");
        return;
      }
      const form = new FormData();
      form.append("roomId", state.id);
      form.append("token", token);
      form.append("challengeId", state.activeChallenge.id);
      form.append("audio", blob, "proof.wav");

      const res = await fetch("/api/challenge/prove", { method: "POST", body: form });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not verify proof.");
        return;
      }
      await refreshState();
    } catch {
      setError("Network error while checking proof.");
    } finally {
      setProofBusy(false);
    }
  }

  async function acceptFriendTelling() {
    if (!state.latestFriendTelling) return;
    setError("");
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(state.id)}/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, tellingId: state.latestFriendTelling.id }),
      });
      if (res.ok) await refreshState();
    } catch {
      setError("Could not accept telling right now.");
    }
  }

  async function deleteVoiceAndAudio() {
    setDeletingAudio(true);
    setDeleteNotice("");
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(state.id)}/voice?k=${encodeURIComponent(token)}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        setDeleteNotice("Voice clone and recordings deleted.");
        await refreshState();
      }
    } finally {
      setDeletingAudio(false);
    }
  }

  const needsConsentBeforeTell =
    state.isMyTurn && state.phase === "telling" && state.me === "B" && !state.voiceConsentB;

  const tellerFacingChallenge = Boolean(
    state.activeChallenge && state.activeChallenge.teller === state.me,
  );
  const listening =
    state.phase === "listening" && state.isMyTurn && Boolean(state.incomingTelling) && !tellerFacingChallenge;
  const reading = state.phase === "reading" && state.isMyTurn && Boolean(state.part) && !tellerFacingChallenge;

  const playIncoming = (variant: "bridged" | "original") => {
    const t = state.incomingTelling;
    if (!t) return;
    const v = t.hasBridgedAudio && variant === "bridged" ? "bridged" : "original";
    playUrl(
      `/api/rooms/${state.id}/audio/${t.id}?k=${encodeURIComponent(token)}&variant=${v}`,
      true,
    );
  };

  return (
    <div className="lg-canvas">
      <Ambient />
      <div className="lg-col">
        <header className="lg-top">
          <BackChevron href="/" />
        </header>

        <main
          className="lg-stage-wrap"
          style={reading ? { justifyContent: "flex-start", overflowY: "auto" } : undefined}
        >
          {/* TELLER: PROVE IT */}
          {tellerFacingChallenge && state.activeChallenge && (
            <section className="lg-panel lg-glass">
              <span className="lg-verdict red">
                <span className="telugu" lang="te">అబద్ధం!</span>&nbsp;· {state.friendName} called you out
              </span>
              <p className="lg-said">
                {state.friendName} said: &ldquo;{state.activeChallenge.accusationText}&rdquo;
              </p>
              {state.activeChallenge.proofLineForTeller && (
                <blockquote
                  className="lg-proof"
                  lang={
                    state.me === "B" && !readInEnglish && state.activeChallenge.proofLineForTeller.te
                      ? "te"
                      : "en"
                  }
                >
                  <p
                    className={
                      state.me === "B" && !readInEnglish && state.activeChallenge.proofLineForTeller.te
                        ? "telugu"
                        : ""
                    }
                  >
                    &ldquo;
                    {state.me === "B" && !readInEnglish && state.activeChallenge.proofLineForTeller.te
                      ? state.activeChallenge.proofLineForTeller.te
                      : state.activeChallenge.proofLineForTeller.en}
                    &rdquo;
                  </p>
                </blockquote>
              )}
            </section>
          )}

          {/* RESOLVED VERDICT */}
          {state.latestResolvedChallenge && !state.activeChallenge && (
            <section className="lg-panel lg-glass">
              <span
                className={`lg-verdict ${
                  state.latestResolvedChallenge.verdict === "honest_film" ||
                  state.latestResolvedChallenge.verdict === "caught"
                    ? "red"
                    : ""
                }`}
              >
                {verdictStampLabel(state.latestResolvedChallenge.verdict)}
              </span>
              <p className="lg-body" style={{ color: "var(--lg-ink)" }}>
                {state.latestResolvedChallenge.verdictText}
              </p>
              {state.latestResolvedChallenge.proofCaption && (
                <blockquote className="lg-proof">
                  <p>&ldquo;{state.latestResolvedChallenge.proofCaption}&rdquo;</p>
                </blockquote>
              )}
              <div className="lg-row" style={{ flexWrap: "wrap" }}>
                {state.latestResolvedChallenge.hasProofBridgedAudio && (
                  <button
                    type="button"
                    className="lg-text"
                    onClick={() =>
                      playUrl(
                        `/api/rooms/${state.id}/audio/${state.latestResolvedChallenge!.tellingId}?k=${encodeURIComponent(token)}&challengeId=${state.latestResolvedChallenge!.id}&variant=proofBridged`,
                      )
                    }
                  >
                    Hear proof
                  </button>
                )}
                {state.latestResolvedChallenge.hasProofAudio && (
                  <button
                    type="button"
                    className="lg-text"
                    onClick={() =>
                      playUrl(
                        `/api/rooms/${state.id}/audio/${state.latestResolvedChallenge!.tellingId}?k=${encodeURIComponent(token)}&challengeId=${state.latestResolvedChallenge!.id}&variant=proof`,
                      )
                    }
                  >
                    Original proof
                  </button>
                )}
              </div>
            </section>
          )}

          {/* FINISHED */}
          {state.phase === "finished" && (
            <div className="lg-center">
              <h1 className="lg-hero-title" style={{ margin: 0, fontFamily: "var(--lg-ui)", fontWeight: 700, fontSize: 34, letterSpacing: "-0.03em", lineHeight: 1.08 }}>
                You finished The Odyssey together.
              </h1>
              <p className="lg-fine">All recordings and saved voices from this room have been deleted.</p>
            </div>
          )}

          {/* READING */}
          {reading && state.part && (
            <section className="lg-read lg-glass">
              <div className="lg-read-head">
                <h1>{state.part.title}</h1>
                {state.me === "B" && state.part.paragraphsTe && (
                  <div className="lg-seg" role="group" aria-label="Reading language">
                    <button type="button" className="telugu" aria-pressed={!readInEnglish} onClick={() => setReadInEnglish(false)} lang="te">
                      తెలుగు
                    </button>
                    <button type="button" aria-pressed={readInEnglish} onClick={() => setReadInEnglish(true)}>
                      English
                    </button>
                  </div>
                )}
              </div>
              <article
                className={
                  state.me === "B" && !readInEnglish && state.part.paragraphsTe ? "lp-prose telugu" : "lp-prose"
                }
              >
                {(state.me === "B" && !readInEnglish && state.part.paragraphsTe
                  ? state.part.paragraphsTe
                  : state.part.paragraphs
                ).map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </article>
            </section>
          )}

          {/* VOICE CONSENT */}
          {needsConsentBeforeTell && !tellerFacingChallenge && (
            <section className="lg-panel lg-glass">
              <h1 className="lg-title">
                Speak in Telugu. {state.friendName} hears you in English.
              </h1>
              <p className="lg-body">
                Your friend will hear you in English, in an AI copy of your voice. Recordings go to Sarvam and are deleted when you finish the book—or anytime you tap delete.
              </p>
            </section>
          )}

          {/* TELLING */}
          {state.phase === "telling" && state.isMyTurn && !needsConsentBeforeTell && !tellerFacingChallenge && (
            <div className="lg-center">
              <h1 className="lg-title" style={{ fontSize: 26 }}>
                Tell {state.friendName} Part {romanPart(state.currentPart)}
                {state.me === "B" ? " in Telugu" : ""}.
              </h1>
              <button
                type="button"
                className={`lg-mic ${recording ? "rec" : ""}`}
                onClick={() => void toggleTellRecord()}
                disabled={submitting}
                aria-label={recording ? "Stop recording" : "Start telling"}
              >
                {recording ? (
                        <span style={{ width: 24, height: 24, borderRadius: 6, background: "#fff" }} />
                      ) : (
                        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                          <rect x="9" y="2" width="6" height="12" rx="3" />
                          <path d="M5 10a7 7 0 0 0 14 0" />
                          <line x1="12" y1="17" x2="12" y2="21" />
                        </svg>
                      )}
              </button>
              {(recording || submitting) && (
                <p className="lg-body tabular">
                  {submitting ? "Checking your telling…" : `Recording… ${elapsedSec}s · tap to send`}
                </p>
              )}
              {nudge && (
                <div className="lg-proof" style={{ width: "100%" }}>
                  <p>{nudge}</p>
                  <cite>Add just that part — we kept what you already told.</cite>
                </div>
              )}
              {previousTranscript ? <span hidden>{previousTranscript}</span> : null}
            </div>
          )}

          {/* LISTENING */}
          {listening && state.incomingTelling && (
            <>
              <section className="lg-stage lg-glass">
                {state.incomingTelling.bridgeFallback && state.incomingTelling.fallbackReason && (
                  <p className="lg-error">{state.incomingTelling.fallbackReason}</p>
                )}
                {state.incomingTelling.englishCaption && (
                  <p
                    className="lp-prose"
                    style={{ margin: 0, fontSize: "1.25rem", lineHeight: 1.55, fontFamily: "var(--lg-serif)" }}
                  >
                    {state.incomingTelling.englishCaption}
                  </p>
                )}
                <div className="lg-bar">
                  <button
                    type="button"
                    className="lg-play"
                    aria-label={playingAudio ? "Pause" : "Play"}
                    onClick={() => {
                      if (playingAudio) {
                        stopAudio();
                        return;
                      }
                      playIncoming(audioVariant);
                    }}
                  >
                    {playingAudio ? (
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
                  {state.incomingTelling.hasBridgedAudio && (
                    <div className="lg-seg" role="group" aria-label="Voice">
                      <button
                        type="button"
                        aria-pressed={audioVariant === "bridged"}
                        onClick={() => {
                          if (audioVariant === "bridged") return;
                          setAudioVariant("bridged");
                          playIncoming("bridged");
                        }}
                      >
                        English
                      </button>
                      <button
                        type="button"
                        aria-pressed={audioVariant === "original"}
                        onClick={() => {
                          if (audioVariant === "original") return;
                          setAudioVariant("original");
                          playIncoming("original");
                        }}
                      >
                        Original
                      </button>
                    </div>
                  )}
                </div>
                {playProgress > 0 && (
                  <div className="lg-progress" aria-hidden="true">
                    <span style={{ transform: `scaleX(${playProgress})` }} />
                  </div>
                )}
              </section>
              <p className="lg-fine">
                {state.incomingTelling.wasBridged && audioVariant === "bridged"
                  ? `AI voice, made from ${state.friendName}'s recording`
                  : state.incomingTelling.bridgeFallback
                    ? "Original voice + English captions"
                    : `${state.friendName}'s voice recording`}
              </p>
              {challengeMsg && <p className="lg-said">{challengeMsg}</p>}
            </>
          )}

          {/* WAITING */}
          {state.phase !== "finished" && !state.isMyTurn && !tellerFacingChallenge && (
            <div className="lg-center">
              <h1 className="lg-title" style={{ fontSize: 28 }}>Waiting on {state.friendName}.</h1>
              {state.canAcceptFriendTelling && state.latestFriendTelling && (
                <button type="button" className="lg-glass-btn" onClick={() => void acceptFriendTelling()}>
                  Accept {state.friendName}&apos;s telling anyway
                </button>
              )}
            </div>
          )}

          {error && <p className="lg-error">{error}</p>}
        </main>

        <div className="lg-dock">
          {tellerFacingChallenge && (
            <button
              type="button"
              className={`lg-cta wide ${recordingProof ? "" : ""}`}
              onClick={() => void toggleProofRecord()}
              disabled={proofBusy}
            >
              {proofBusy
                ? "Checking your proof…"
                : recordingProof
                  ? `Recording… ${elapsedSec}s · tap to send`
                  : "Read this line aloud"}
            </button>
          )}

          {reading && (
            <button type="button" className="lg-cta wide" onClick={() => void advancePhase()}>
              I&apos;ve read it — tell {state.friendName}
            </button>
          )}

          {needsConsentBeforeTell && !tellerFacingChallenge && (
            <button
              type="button"
              className="lg-cta wide"
              onClick={() => void grantVoiceConsent()}
              disabled={consentSaving}
            >
              {consentSaving ? "Saving…" : "OK, use my voice"}
            </button>
          )}

          {listening && (
            <>
              <button
                type="button"
                className={`lg-abaddham ${recordingChallenge ? "rec" : ""}`}
                onClick={() => void toggleChallengeRecord()}
                disabled={challengeBusy}
              >
                <span className="te tabular" lang="te">
                  {recordingChallenge ? `${elapsedSec}s` : "అబద్ధం!"}
                </span>
                <span className="en">
                  {challengeBusy ? "Checking…" : recordingChallenge ? "· tap to send" : "· Lie"}
                </span>
              </button>
              <button type="button" className="lg-text" onClick={() => void advancePhase()}>
                Read Part {romanPart(state.currentPart)}
              </button>
            </>
          )}

          {state.phase !== "finished" && !state.isMyTurn && !tellerFacingChallenge && (
            <Link href={`/dharna/${state.id}`} className="lg-cta" style={{ minWidth: 240 }}>
              Send the Odyssey Dharna
            </Link>
          )}

          {state.phase === "finished" && (
            <Link href="/" className="lg-cta" style={{ minWidth: 200 }}>
              Back home
            </Link>
          )}

          {state.hasAnyAudio && state.phase !== "finished" && (
            <div className="lg-foot">
              <button type="button" onClick={() => void deleteVoiceAndAudio()} disabled={deletingAudio}>
                {deletingAudio ? "Deleting…" : deleteNotice || "Delete voice & audio"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
