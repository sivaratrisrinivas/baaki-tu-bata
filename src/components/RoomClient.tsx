"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChunkedRecorder } from "@/lib/chunked-recorder";
import type { RoomClientState } from "@/lib/room-view";
import { Logo } from "./Logo";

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
      const res = await fetch(`/api/rooms/${encodeURIComponent(state.id)}?k=${encodeURIComponent(token)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const next = (await res.json()) as RoomClientState;
        setState(next);
      }
    } catch {
      // ignore transient poll errors
    }
  }, [state.id, token]);

  // Poll gently while waiting on friend or awaiting proof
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

  function playUrl(url: string) {
    stopAudio();
    const audio = new Audio(url);
    audioRef.current = audio;
    setPlayingAudio(true);
    audio.onended = () => {
      setPlayingAudio(false);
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
    <div className="btb-shell">
      <header className="btb-topbar">
        <Link href="/" style={{ textDecoration: "none" }}>
          <Logo compact />
        </Link>
        <span className="btb-badge tabular">
          Part {state.currentPart} / {state.totalParts}
        </span>
      </header>

      <main style={{ flex: 1, display: "flex", flexDirection: "column", gap: 20, padding: "22px 0" }}>
        {/* ACTIVE CHALLENGE FOR TELLER (must prove from their own part!) */}
        {state.activeChallenge && state.activeChallenge.teller === state.me && (
          <section className="btb-verdict-card caught btb-enter" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <span className="btb-badge ai">అబద్ధం! Challenge from {state.friendName}</span>
            <h1 className="btb-heading">Prove it from your page.</h1>
            <p className="btb-muted" style={{ margin: 0 }}>
              {state.friendName} said: &ldquo;{state.activeChallenge.accusationText}&rdquo;
            </p>

            {state.activeChallenge.proofLineForTeller && (
              <div className="btb-surface" style={{ padding: 16 }}>
                <p
                  className={
                    state.me === "B" && !readInEnglish && state.activeChallenge.proofLineForTeller.te
                      ? "btb-prose telugu"
                      : "btb-prose"
                  }
                  style={{ margin: 0, fontSize: "1rem" }}
                >
                  &ldquo;
                  {state.me === "B" && !readInEnglish && state.activeChallenge.proofLineForTeller.te
                    ? state.activeChallenge.proofLineForTeller.te
                    : state.activeChallenge.proofLineForTeller.en}
                  &rdquo;
                </p>
              </div>
            )}

            <button
              type="button"
              className="btb-btn-primary"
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

        {/* LATEST RESOLVED VERDICT CARD */}
        {state.latestResolvedChallenge && !state.activeChallenge && (
          <section
            className={`btb-verdict-card btb-enter ${
              state.latestResolvedChallenge.verdict === "honest_film" ||
              state.latestResolvedChallenge.verdict === "honest_book"
                ? "honest"
                : state.latestResolvedChallenge.verdict === "caught"
                  ? "caught"
                  : ""
            }`}
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
          >
            <span className="btb-badge">Abaddham! verdict · Part {state.latestResolvedChallenge.partNumber}</span>
            <h2 className="btb-heading">{state.latestResolvedChallenge.verdictText}</h2>
            {state.latestResolvedChallenge.proofCaption && (
              <p className="btb-muted" style={{ margin: 0 }}>
                Book proof: &ldquo;{state.latestResolvedChallenge.proofCaption}&rdquo;
              </p>
            )}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {state.latestResolvedChallenge.hasProofBridgedAudio && (
                <button
                  type="button"
                  className="btb-btn-secondary"
                  style={{ width: "auto" }}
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
                  className="btb-link-btn"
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
          </section>
        )}

        {/* FINISHED */}
        {state.phase === "finished" && (
          <section className="btb-surface btb-enter" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h1 className="btb-display">You finished The Odyssey together.</h1>
            <p className="btb-muted" style={{ margin: 0 }}>
              All recordings and saved voices from this room have been deleted.
            </p>
            <Link href="/" className="btb-btn-primary">
              Back home
            </Link>
          </section>
        )}

        {/* READING PHASE */}
        {state.phase === "reading" && state.isMyTurn && state.part && (
          <section className="btb-enter" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
              <h1 className="btb-heading">
                Part {state.part.number}: {state.part.title}
              </h1>
              {state.me === "B" && state.part.paragraphsTe && (
                <button
                  type="button"
                  className="btb-link-btn"
                  style={{ whiteSpace: "nowrap" }}
                  onClick={() => setReadInEnglish((v) => !v)}
                >
                  {readInEnglish ? "Read in Telugu" : "Read in English"}
                </button>
              )}
            </div>

            <article
              className={
                state.me === "B" && !readInEnglish && state.part.paragraphsTe
                  ? "btb-prose telugu"
                  : "btb-prose"
              }
            >
              {(state.me === "B" && !readInEnglish && state.part.paragraphsTe
                ? state.part.paragraphsTe
                : state.part.paragraphs
              ).map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
            </article>

            <button type="button" className="btb-btn-primary" onClick={() => void advancePhase()}>
              I&apos;ve read it — tell {state.friendName}
            </button>
          </section>
        )}

        {/* VOICE CONSENT SCREEN (Reader B before first Telugu telling) */}
        {needsConsentBeforeTell && (
          <section className="btb-surface btb-enter" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <h1 className="btb-heading">Speak in Telugu. {state.friendName} hears you in English.</h1>
            <p className="btb-muted" style={{ margin: 0 }}>
              Your friend will hear you in English, in an AI copy of your voice. Recordings go to Sarvam and are deleted when you finish the book—or anytime you tap delete.
            </p>
            <button
              type="button"
              className="btb-btn-primary"
              onClick={() => void grantVoiceConsent()}
              disabled={consentSaving}
            >
              {consentSaving ? "Saving…" : "OK, use my voice"}
            </button>
          </section>
        )}

        {/* TELLING PHASE */}
        {state.phase === "telling" && state.isMyTurn && !needsConsentBeforeTell && (
          <section className="btb-enter" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
            <h1 className="btb-heading" style={{ textAlign: "center" }}>
              Tell {state.friendName} Part {state.currentPart}
              {state.me === "B" ? " in Telugu" : ""}.
            </h1>

            <p className="btb-muted" style={{ margin: 0, textAlign: "center", maxWidth: "42ch" }}>
              {state.me === "B"
                ? "Speak naturally like you're talking over chai. We'll bridge it to English in your own voice."
                : "Tell the story in your own words. Once the key events land, Part " + (state.currentPart + 1) + " unlocks."}
            </p>

            <button
              type="button"
              className={`btb-rec-key ${recording ? "recording" : ""}`}
              onClick={() => void toggleTellRecord()}
              disabled={submitting}
              aria-label={recording ? "Stop recording" : "Start telling"}
            >
              {recording ? (
                <span style={{ width: 24, height: 24, borderRadius: 6, background: "#fff8f2" }} />
              ) : (
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="9" y="2" width="6" height="12" rx="3" />
                  <path d="M5 10a7 7 0 0 0 14 0" />
                  <line x1="12" y1="17" x2="12" y2="21" />
                </svg>
              )}
            </button>

            <p className="btb-muted tabular" style={{ margin: 0 }}>
              {submitting
                ? "Checking your telling & bridging voice…"
                : recording
                  ? `Recording… ${elapsedSec}s — tap to send`
                  : "Tap to start speaking (chunks every 25s automatically)"}
            </p>

            {nudge && (
              <div className="btb-surface" style={{ width: "100%" }}>
                <p style={{ margin: 0, fontWeight: 600 }}>{nudge}</p>
                <p className="btb-muted" style={{ margin: "6px 0 0" }}>
                  Tap the button and add just that part—we kept what you already told.
                </p>
              </div>
            )}
          </section>
        )}

        {/* LISTENING PHASE */}
        {state.phase === "listening" && state.isMyTurn && state.incomingTelling && (
          <section className="btb-enter" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <h1 className="btb-heading">
              Hear {state.friendName}&apos;s Part {state.incomingTelling.partNumber}.
            </h1>

            <div className="btb-surface" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {state.incomingTelling.wasBridged && audioVariant === "bridged" && (
                  <span className="btb-badge ai">
                    AI voice, made from {state.friendName}&apos;s recording
                  </span>
                )}
                {state.incomingTelling.bridgeFallback && (
                  <span className="btb-badge">Original voice + English captions</span>
                )}
              </div>

              {state.incomingTelling.bridgeFallback && state.incomingTelling.fallbackReason && (
                <p className="btb-muted" style={{ margin: 0 }}>
                  {state.incomingTelling.fallbackReason}
                </p>
              )}

              {state.incomingTelling.englishCaption && (
                <p className="btb-prose" style={{ margin: 0, fontSize: "1rem" }}>
                  {state.incomingTelling.englishCaption}
                </p>
              )}

              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <button
                  type="button"
                  className="btb-btn-primary"
                  style={{ flex: 1 }}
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
                    );
                  }}
                >
                  {playingAudio
                    ? "Stop playback"
                    : state.incomingTelling.hasBridgedAudio && audioVariant === "bridged"
                      ? `Play in English (${state.friendName}'s voice)`
                      : `Play ${state.friendName}'s voice`}
                </button>
              </div>

              {state.incomingTelling.hasBridgedAudio && (
                <button
                  type="button"
                  className="btb-link-btn"
                  style={{ alignSelf: "flex-start" }}
                  onClick={() => {
                    const next = audioVariant === "bridged" ? "original" : "bridged";
                    setAudioVariant(next);
                    playUrl(
                      `/api/rooms/${state.id}/audio/${state.incomingTelling!.id}?k=${encodeURIComponent(token)}&variant=${next}`,
                    );
                  }}
                >
                  {audioVariant === "bridged" ? "Hear the original" : "Switch back to English voice"}
                </button>
              )}
            </div>

            {/* BIG RED ABADDHAM! BUTTON */}
            <button
              type="button"
              className={`abaddham-btn ${recordingChallenge ? "recording" : ""}`}
              onClick={() => void toggleChallengeRecord()}
              disabled={challengeBusy}
            >
              <span className="abaddham-te">
                {recordingChallenge ? `Listening… ${elapsedSec}s` : "అబద్ధం!"}
              </span>
              <span className="abaddham-sub">
                {challengeBusy
                  ? "Checking with Prism…"
                  : recordingChallenge
                    ? "Tap to send challenge"
                    : "Lie! — call out something that doesn't match the film"}
              </span>
            </button>

            {challengeMsg && (
              <p style={{ margin: 0, fontWeight: 600, color: "var(--ink)" }}>{challengeMsg}</p>
            )}

            <button type="button" className="btb-btn-secondary" onClick={() => void advancePhase()}>
              Unlock &amp; read Part {state.currentPart} →
            </button>
          </section>
        )}

        {/* WAITING ON FRIEND */}
        {state.phase !== "finished" && !state.isMyTurn && !(state.activeChallenge && state.activeChallenge.teller === state.me) && (
          <section className="btb-surface btb-enter" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h1 className="btb-heading">Waiting on {state.friendName}.</h1>
            <p className="btb-muted" style={{ margin: 0 }}>
              It&apos;s {state.friendName}&apos;s turn on Part {state.currentPart}. This page updates automatically.
            </p>

            {state.canAcceptFriendTelling && state.latestFriendTelling && (
              <button
                type="button"
                className="btb-btn-primary"
                onClick={() => void acceptFriendTelling()}
              >
                Accept {state.friendName}&apos;s telling anyway
              </button>
            )}

            <Link href={`/dharna/${state.id}`} className="btb-btn-secondary">
              Send the Odyssey Dharna →
            </Link>
          </section>
        )}

        {error && (
          <p style={{ margin: 0, color: "var(--vermilion-deep)", fontSize: "0.92rem", fontWeight: 500 }}>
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
          fontSize: "0.82rem",
          color: "var(--ink-faint)",
        }}
      >
        <span>Recordings go to Sarvam.</span>
        {state.hasAnyAudio && (
          <button
            type="button"
            className="btb-link-btn"
            style={{ fontSize: "0.82rem", padding: 0 }}
            onClick={() => void deleteVoiceAndAudio()}
            disabled={deletingAudio}
          >
            {deletingAudio ? "Deleting…" : "Delete voice & audio"}
          </button>
        )}
        {deleteNotice && <span>{deleteNotice}</span>}
      </footer>
    </div>
  );
}
