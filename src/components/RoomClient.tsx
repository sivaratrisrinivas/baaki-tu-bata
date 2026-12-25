"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChunkedRecorder } from "@/lib/chunked-recorder";
import type { RoomClientState } from "@/lib/room-view";
import { Logo } from "./Logo";

const ROMAN = ["I", "II", "III", "IV", "V", "VI"];

function romanPart(n: number): string {
  return ROMAN[n - 1] ?? String(n);
}

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function verdictStampLabel(verdict: string | null): string {
  if (verdict === "honest_film") return "THE FILM CHANGED IT";
  if (verdict === "honest_book") return "HONEST · IN THE BOOK";
  if (verdict === "caught") return "CAUGHT · NOT IN THE BOOK";
  return "YOU TWO DECIDE";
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

  return (
    <div className="lp-desk">
      <div className="lp-page">
        <header className="lp-runhead">
          <Link href="/" style={{ textDecoration: "none" }}>
            <Logo />
          </Link>
          <span className="lp-folio-num tabular">
            Part {romanPart(state.currentPart)} · Page {state.currentPart}
          </span>
        </header>

        <main
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            gap: 24,
            padding: "24px 0 22px",
          }}
        >
          {/* ACTIVE CHALLENGE FOR TELLER */}
          {state.activeChallenge && state.activeChallenge.teller === state.me && (
            <section className="lp-proof-leaf" style={{ borderTop: "none", paddingTop: 0 }}>
              <span className="lp-verdict-stamp vermilion">
                అబద్ధం! · {state.friendName} called you out
              </span>
              <h1 className="lp-heading">Prove it from your page.</h1>
              <p className="lp-italic-note">
                {state.friendName} said: &ldquo;{state.activeChallenge.accusationText}&rdquo;
              </p>

              {state.activeChallenge.proofLineForTeller && (
                <blockquote
                  className={
                    state.me === "B" &&
                    !readInEnglish &&
                    state.activeChallenge.proofLineForTeller.te
                      ? "lp-proof-quote telugu"
                      : "lp-proof-quote"
                  }
                  style={{ fontStyle: "normal" }}
                >
                  &ldquo;
                  {state.me === "B" &&
                  !readInEnglish &&
                  state.activeChallenge.proofLineForTeller.te
                    ? state.activeChallenge.proofLineForTeller.te
                    : state.activeChallenge.proofLineForTeller.en}
                  &rdquo;
                </blockquote>
              )}

              <button
                type="button"
                className="lp-btn-vermilion"
                onClick={() => void toggleProofRecord()}
                disabled={proofBusy}
              >
                {proofBusy
                  ? "Checking your proof…"
                  : recordingProof
                    ? `Recording proof… ${elapsedSec}s — tap to send`
                    : "Read this line aloud to prove it"}
              </button>
            </section>
          )}

          {/* LATEST RESOLVED VERDICT */}
          {state.latestResolvedChallenge && !state.activeChallenge && (
            <section className="lp-proof-leaf" style={{ borderTop: "none", paddingTop: 0 }}>
              <span
                className={`lp-verdict-stamp ${
                  state.latestResolvedChallenge.verdict === "honest_film" ||
                  state.latestResolvedChallenge.verdict === "caught"
                    ? "vermilion"
                    : ""
                }`}
              >
                {verdictStampLabel(state.latestResolvedChallenge.verdict)}
              </span>
              <h2 className="lp-heading">{state.latestResolvedChallenge.verdictText}</h2>
              {state.latestResolvedChallenge.proofCaption && (
                <blockquote className="lp-proof-quote">
                  &ldquo;{state.latestResolvedChallenge.proofCaption}&rdquo;
                </blockquote>
              )}
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                {state.latestResolvedChallenge.hasProofBridgedAudio && (
                  <button
                    type="button"
                    className="lp-link"
                    onClick={() =>
                      playUrl(
                        `/api/rooms/${state.id}/audio/${state.latestResolvedChallenge!.tellingId}?k=${encodeURIComponent(token)}&challengeId=${state.latestResolvedChallenge!.id}&variant=proofBridged`,
                      )
                    }
                  >
                    Hear proof (English voice)
                  </button>
                )}
                {state.latestResolvedChallenge.hasProofAudio && (
                  <button
                    type="button"
                    className="lp-link"
                    onClick={() =>
                      playUrl(
                        `/api/rooms/${state.id}/audio/${state.latestResolvedChallenge!.tellingId}?k=${encodeURIComponent(token)}&challengeId=${state.latestResolvedChallenge!.id}&variant=proof`,
                      )
                    }
                  >
                    Hear original proof
                  </button>
                )}
              </div>
              <hr className="lp-rule" />
            </section>
          )}

          {/* FINISHED */}
          {state.phase === "finished" && (
            <section
              className="lp-enter"
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: 18,
              }}
            >
              <p className="lp-italic-note">Finis · Parts I–VI</p>
              <h1 className="lp-cover-title">You finished The Odyssey together.</h1>
              <p className="lp-italic-note">
                All recordings and saved voices from this room have been deleted.
              </p>
              <Link href="/" className="lp-btn-vermilion" style={{ marginTop: 8 }}>
                Back to the cover
              </Link>
            </section>
          )}

          {/* READING PHASE */}
          {state.phase === "reading" && state.isMyTurn && state.part && (
            <section className="lp-enter" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "baseline",
                  gap: 12,
                }}
              >
                <h1 className="lp-heading">{state.part.title}</h1>
                {state.me === "B" && state.part.paragraphsTe && (
                  <button
                    type="button"
                    className="lp-link"
                    style={{ whiteSpace: "nowrap", fontSize: "0.84rem" }}
                    onClick={() => setReadInEnglish((v) => !v)}
                  >
                    {readInEnglish ? "Read in Telugu" : "Read in English"}
                  </button>
                )}
              </div>

              <article
                className={
                  state.me === "B" && !readInEnglish && state.part.paragraphsTe
                    ? "lp-prose telugu"
                    : "lp-prose"
                }
              >
                {(state.me === "B" && !readInEnglish && state.part.paragraphsTe
                  ? state.part.paragraphsTe
                  : state.part.paragraphs
                ).map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </article>

              <hr className="lp-rule" />

              <button
                type="button"
                className="lp-btn-vermilion"
                onClick={() => void advancePhase()}
              >
                I&apos;ve read it — tell {state.friendName}
              </button>
            </section>
          )}

          {/* VOICE CONSENT LEAF */}
          {needsConsentBeforeTell && (
            <section
              className="lp-enter"
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: 18,
              }}
            >
              <h1 className="lp-heading">
                Speak in Telugu. {state.friendName} hears you in English.
              </h1>
              <p className="lp-prose" style={{ margin: 0 }}>
                Your friend will hear you in English, in an AI copy of your voice. Recordings go to Sarvam and are deleted when you finish the book—or anytime you tap delete.
              </p>
              <button
                type="button"
                className="lp-btn-vermilion"
                onClick={() => void grantVoiceConsent()}
                disabled={consentSaving}
              >
                {consentSaving ? "Saving…" : "OK, use my voice"}
              </button>
            </section>
          )}

          {/* TELLING PHASE */}
          {state.phase === "telling" && state.isMyTurn && !needsConsentBeforeTell && (
            <section
              className="lp-enter"
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 20,
                textAlign: "center",
              }}
            >
              <h1 className="lp-heading">
                Tell {state.friendName} Part {romanPart(state.currentPart)}
                {state.me === "B" ? " in Telugu" : ""}.
              </h1>

              <p className="lp-italic-note" style={{ maxWidth: "42ch" }}>
                {state.me === "B"
                  ? "Speak naturally like you're talking over chai. We'll bridge it to English in your own voice."
                  : "Tell the story in your own words. Once the key events land, Part " +
                    romanPart(state.currentPart + 1) +
                    " unlocks."}
              </p>

              <button
                type="button"
                className={`lp-rec-circle ${recording ? "recording" : ""}`}
                onClick={() => void toggleTellRecord()}
                disabled={submitting}
                aria-label={recording ? "Stop recording" : "Start telling"}
              >
                {recording ? (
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

              <p className="lp-italic-note tabular">
                {submitting
                  ? "Checking your telling & bridging voice…"
                  : recording
                    ? `Recording… ${elapsedSec}s — tap to send`
                    : "Tap to speak (chunks every 25s automatically)"}
              </p>

              {nudge && (
                <div
                  style={{
                    width: "100%",
                    borderTop: "1px solid var(--rule-strong)",
                    paddingTop: 14,
                    textAlign: "left",
                  }}
                >
                  <p className="lp-prose" style={{ margin: 0, fontWeight: 500 }}>
                    {nudge}
                  </p>
                  <p className="lp-italic-note" style={{ marginTop: 6 }}>
                    Tap the button and add just that part — we kept what you already told.
                  </p>
                </div>
              )}
            </section>
          )}

          {/* LISTENING PHASE — LIVING INK + WET RED STAMP */}
          {state.phase === "listening" && state.isMyTurn && state.incomingTelling && (
            <section
              className="lp-enter"
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 24,
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <p className="lp-italic-note">
                  {state.friendName} tells Part {romanPart(state.incomingTelling.partNumber)}:
                </p>

                {state.incomingTelling.bridgeFallback && state.incomingTelling.fallbackReason && (
                  <p className="lp-italic-note" style={{ color: "var(--vermilion-deep)" }}>
                    {state.incomingTelling.fallbackReason}
                  </p>
                )}

                {state.incomingTelling.englishCaption && (
                  <p className="lp-prose" style={{ margin: 0, fontSize: "1.2rem" }}>
                    {state.incomingTelling.englishCaption}
                  </p>
                )}

                <div className="lp-ink-track" aria-hidden="true">
                  <div
                    className="lp-ink-fill"
                    style={{ transform: `scaleX(${playProgress})` }}
                  />
                </div>

                <div className="lp-play-row">
                  <button
                    type="button"
                    className="lp-play-trigger"
                    onClick={() => {
                      if (playingAudio) {
                        stopAudio();
                        return;
                      }
                      const variant =
                        state.incomingTelling!.hasBridgedAudio && audioVariant === "bridged"
                          ? "bridged"
                          : "original";
                      playUrl(
                        `/api/rooms/${state.id}/audio/${state.incomingTelling!.id}?k=${encodeURIComponent(token)}&variant=${variant}`,
                        true,
                      );
                    }}
                  >
                    <span className="lp-play-dot" aria-hidden="true">
                      {playingAudio ? (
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
                      {playingAudio
                        ? "Pause"
                        : state.incomingTelling.hasBridgedAudio && audioVariant === "bridged"
                          ? `Listen in English (${state.friendName}'s voice)`
                          : `Listen to ${state.friendName}`}
                    </span>
                  </button>

                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    {state.incomingTelling.hasBridgedAudio && (
                      <button
                        type="button"
                        className="lp-link"
                        style={{ fontSize: "0.84rem" }}
                        onClick={() => {
                          const next = audioVariant === "bridged" ? "original" : "bridged";
                          setAudioVariant(next);
                          playUrl(
                            `/api/rooms/${state.id}/audio/${state.incomingTelling!.id}?k=${encodeURIComponent(token)}&variant=${next}`,
                            true,
                          );
                        }}
                      >
                        {audioVariant === "bridged" ? "Hear the original" : "English voice"}
                      </button>
                    )}
                    <span className="lp-colophon tabular" style={{ fontSize: "0.78rem" }}>
                      {fmtTime(playTime)}
                      {playDuration > 0 ? ` / ${fmtTime(playDuration)}` : ""}
                    </span>
                  </div>
                </div>

                <p className="lp-colophon">
                  {state.incomingTelling.wasBridged && audioVariant === "bridged"
                    ? `AI voice, made from ${state.friendName}'s recording`
                    : state.incomingTelling.bridgeFallback
                      ? "Original voice + English captions"
                      : `${state.friendName}'s voice recording`}
                </p>
              </div>

              <div
                style={{
                  borderTop: "1px solid var(--rule)",
                  paddingTop: 20,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 14,
                }}
              >
                <div className="lp-stamp-wrap" style={{ width: "100%" }}>
                  <button
                    type="button"
                    className={`lp-stamp-btn ${recordingChallenge ? "recording" : ""}`}
                    onClick={() => void toggleChallengeRecord()}
                    disabled={challengeBusy}
                  >
                    <span className="lp-stamp-te tabular">
                      {recordingChallenge ? `Listening… ${elapsedSec}s` : "అబద్ధం!"}
                    </span>
                    <span className="lp-stamp-sub">
                      {challengeBusy
                        ? "Checking with Prism…"
                        : recordingChallenge
                          ? "Tap to send challenge"
                          : "Stamp to call it out · Lie!"}
                    </span>
                  </button>
                </div>

                {challengeMsg && (
                  <p className="lp-italic-note" style={{ color: "var(--ink)" }}>
                    {challengeMsg}
                  </p>
                )}

                <button
                  type="button"
                  className="lp-link"
                  onClick={() => void advancePhase()}
                >
                  Unlock &amp; read Part {romanPart(state.currentPart)} →
                </button>
              </div>
            </section>
          )}

          {/* WAITING ON FRIEND */}
          {state.phase !== "finished" &&
            !state.isMyTurn &&
            !(state.activeChallenge && state.activeChallenge.teller === state.me) && (
              <section
                className="lp-enter"
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center",
                  gap: 18,
                }}
              >
                <h1 className="lp-heading">Waiting on {state.friendName}.</h1>
                <p className="lp-italic-note">
                  It&apos;s {state.friendName}&apos;s turn on Part {romanPart(state.currentPart)}. This page updates automatically.
                </p>

                {state.canAcceptFriendTelling && state.latestFriendTelling && (
                  <button
                    type="button"
                    className="lp-btn-vermilion"
                    onClick={() => void acceptFriendTelling()}
                  >
                    Accept {state.friendName}&apos;s telling anyway
                  </button>
                )}

                <Link href={`/dharna/${state.id}`} className="lp-btn-ink">
                  Send the Odyssey Dharna →
                </Link>
              </section>
            )}

          {error && (
            <p style={{ margin: 0, color: "var(--vermilion-deep)", fontSize: "0.88rem" }}>
              {error}
            </p>
          )}
        </main>

        <footer
          style={{
            paddingTop: 14,
            borderTop: "1px solid var(--rule)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <span className="lp-colophon">Recordings go to Sarvam.</span>
          {state.hasAnyAudio && (
            <button
              type="button"
              className="lp-link"
              style={{ fontSize: "0.78rem", minHeight: 28, padding: 0 }}
              onClick={() => void deleteVoiceAndAudio()}
              disabled={deletingAudio}
            >
              {deletingAudio ? "Deleting…" : "Delete voice & audio"}
            </button>
          )}
          {deleteNotice && <span className="lp-colophon">{deleteNotice}</span>}
        </footer>
      </div>
    </div>
  );
}
