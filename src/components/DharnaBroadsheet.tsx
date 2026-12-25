"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { DharnaStage } from "@/lib/dharna";

export type BroadsheetNote = {
  id: string;
  stage: DharnaStage;
  speaker: string;
  text: string;
};

type FreshResponse = {
  text?: string;
  source?: "generated" | "fallback";
  speaker?: string;
  fallbackLineId?: string;
};

const STAGE_DAYS: Record<DharnaStage, string> = {
  1: "on the first day",
  2: "on the second day",
  3: "on the third day",
};

export function DharnaBroadsheet({
  roomId,
  stalledName,
  waitingName,
  part,
  initialStage,
  notes,
  placards,
  ctaLabel,
  ctaHref,
  onCtaClick,
  showWhatsApp = true,
  footerLink,
}: {
  roomId?: string;
  stalledName: string;
  waitingName: string;
  part: number;
  initialStage: DharnaStage;
  notes: BroadsheetNote[];
  placards: string[];
  ctaLabel?: string;
  ctaHref?: string;
  onCtaClick?: () => void;
  showWhatsApp?: boolean;
  footerLink?: { label: string; href: string };
}) {
  const [stage, setStage] = useState<DharnaStage>(initialStage);
  const [quoteIdx, setQuoteIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [freshLine, setFreshLine] = useState<{
    text: string;
    speaker: string;
    fallbackLineId: string;
  } | null>(null);
  const [freshLoading, setFreshLoading] = useState(false);
  const [audioError, setAudioError] = useState("");

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const requestRef = useRef(0);

  const stageNotes = useMemo(
    () => notes.filter((n) => n.stage === stage),
    [notes, stage],
  );

  // Pick Holmes's iconic line first at stage 3 (id "11") or first note of stage
  const orderedStageNotes = useMemo(() => {
    if (stage === 3) {
      const holmes = stageNotes.find((n) => n.id === "11");
      if (holmes) {
        return [holmes, ...stageNotes.filter((n) => n.id !== "11")];
      }
    }
    return stageNotes;
  }, [stage, stageNotes]);

  const activeNote = orderedStageNotes[quoteIdx % Math.max(1, orderedStageNotes.length)] ?? notes[0];
  const displaySpeaker = freshLine?.speaker ?? activeNote?.speaker ?? "Holmes";
  const displayText = freshLine?.text ?? activeNote?.text ?? "";

  function stopAudio() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlaying(false);
  }

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  function selectStage(next: DharnaStage) {
    stopAudio();
    requestRef.current += 1;
    setStage(next);
    setQuoteIdx(0);
    setFreshLine(null);
    setFreshLoading(false);
    setAudioError("");
  }

  function playUrl(url: string) {
    stopAudio();
    setAudioError("");
    const audio = new Audio(url);
    audioRef.current = audio;
    setPlaying(true);
    audio.onended = () => {
      setPlaying(false);
      audioRef.current = null;
    };
    audio.onerror = () => {
      setAudioError("Voice note unavailable.");
      setPlaying(false);
      audioRef.current = null;
    };
    void audio.play().catch(() => {
      setPlaying(false);
    });
  }

  function togglePlay() {
    if (playing) {
      stopAudio();
      return;
    }
    if (freshLine) {
      void playFreshAudio(freshLine);
      return;
    }
    if (!activeNote) return;
    playUrl(`/audio/dharna/${encodeURIComponent(activeNote.id)}.mp3`);
  }

  function nextVoice() {
    stopAudio();
    setFreshLine(null);
    setAudioError("");
    setQuoteIdx((prev) => (prev + 1) % Math.max(1, orderedStageNotes.length));
  }

  async function playFreshAudio(fresh: {
    text: string;
    speaker: string;
    fallbackLineId: string;
  }) {
    stopAudio();
    setAudioError("");
    let audio: HTMLAudioElement;
    try {
      const res = await fetch("/api/dharna/audio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: fresh.text,
          character: fresh.speaker,
          stage,
          fallbackLineId: fresh.fallbackLineId,
        }),
      });
      if (!res.ok) throw new Error("audio");
      audio = new Audio(URL.createObjectURL(await res.blob()));
    } catch {
      audio = new Audio(
        `/audio/dharna/${encodeURIComponent(fresh.fallbackLineId || "1")}.mp3`,
      );
    }
    audioRef.current = audio;
    setPlaying(true);
    audio.onended = () => {
      setPlaying(false);
      audioRef.current = null;
    };
    audio.onerror = () => {
      setAudioError("Voice note did not play.");
      setPlaying(false);
    };
    void audio.play().catch(() => {
      setPlaying(false);
    });
  }

  async function requestFresh() {
    if (freshLoading) return;
    stopAudio();
    setAudioError("");
    setFreshLoading(true);
    const ticket = ++requestRef.current;
    try {
      const res = await fetch("/api/dharna/fresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId,
          stage,
          name: stalledName,
          part,
          friend: waitingName,
        }),
      });
      if (!res.ok) throw new Error("fresh");
      const data = (await res.json()) as FreshResponse;
      if (ticket !== requestRef.current) return;
      if (!data.text || !data.speaker) throw new Error("empty");
      const next = {
        text: data.text,
        speaker: data.speaker,
        fallbackLineId: data.fallbackLineId ?? activeNote?.id ?? "1",
      };
      setFreshLine(next);
      setFreshLoading(false);
      await playFreshAudio(next);
    } catch {
      if (ticket !== requestRef.current) return;
      setAudioError("Could not write a fresh line.");
      setFreshLoading(false);
    }
  }

  // Placard headline per stage (woodblock uppercase)
  const placard =
    stage === 1
      ? placards[0] ?? `Part ${part} open jeyi!`
      : stage === 2
        ? placards[1] ?? "Bookmark kaadu, nyaayam kaavale!"
        : placards[0] ?? `Part ${part} open jeyi!`;

  const hours = stage * 24;
  const shareUrl = roomId
    ? `https://baaki-tu-bata.vercel.app/dharna/${roomId}`
    : "https://baaki-tu-bata.vercel.app/trial";
  const waText = `${stalledName}, ${waitingName} is waiting on Part ${part}. Holmes is on dharna outside your phone: ${shareUrl}`;
  const waHref = "https://wa.me/?text=" + encodeURIComponent(waText);

  const primaryLabel = ctaLabel ?? `Open Part ${part}`;

  return (
    <div className="stage-frame">
      <main className="stage-surface broadsheet-paper broadsheet-surface">
        <header className="bs-mast">
          <span>Baaki Tu Bata</span>
          <span>The Speckled Band</span>
        </header>
        <div className="bs-ml1" />
        <div className="bs-ml2" />

        <div className="bs-kicker-row">
          <p className="bs-kicker">{stalledName}, your half is still shut.</p>
          <nav className="bs-stage-tabs" aria-label="Hours stalled">
            {([1, 2, 3] as DharnaStage[]).map((s) => (
              <button
                key={s}
                type="button"
                className={stage === s ? "bs-stage-tab active" : "bs-stage-tab"}
                onClick={() => selectStage(s)}
              >
                {s * 24}h
              </button>
            ))}
          </nav>
        </div>

        <div className="bs-big" aria-label={`${hours} hours stalled`}>
          {hours}
          <span>h</span>
        </div>

        <h1 className="bs-sub">{placard}</h1>
        <p className="bs-te" lang="te">
          బాకీ ఎప్పుడు చెప్తావ్?
        </p>

        <section className="bs-quote" aria-label="Character voice">
          <p className="bs-quote-text" lang="te">
            {displayText}
          </p>
          <div className="bs-quote-bar">
            <div className="bs-quote-left">
              <button
                type="button"
                className={playing ? "bs-play-btn playing" : "bs-play-btn"}
                aria-label={playing ? `Pause ${displaySpeaker}` : `Play ${displaySpeaker}`}
                onClick={togglePlay}
              >
                {playing ? (
                  <svg width="11" height="12" viewBox="0 0 11 12" fill="none" aria-hidden="true">
                    <rect x="1" y="1" width="3" height="10" rx="0.8" fill="currentColor" />
                    <rect x="7" y="1" width="3" height="10" rx="0.8" fill="currentColor" />
                  </svg>
                ) : (
                  <svg width="11" height="12" viewBox="0 0 11 12" fill="none" aria-hidden="true">
                    <path d="M2 1.2L10 6L2 10.8V1.2Z" fill="currentColor" />
                  </svg>
                )}
              </button>
              <p className="bs-by">
                — {displaySpeaker}, {STAGE_DAYS[stage]}
              </p>
            </div>

            <div className="bs-quote-actions">
              <button type="button" className="folio-link" onClick={nextVoice}>
                Next voice
              </button>
              <button
                type="button"
                className="folio-link"
                disabled={freshLoading}
                onClick={() => void requestFresh()}
              >
                {freshLoading ? "Writing…" : "Fresh line"}
              </button>
            </div>
          </div>
          {audioError ? <p className="inline-error" style={{ marginTop: 8 }}>{audioError}</p> : null}
        </section>

        <div className="bs-spacer" />

        <div className="bs-cast">
          <span>Holmes · Watson · Helen Stoner · Roylott</span>
        </div>

        <footer className="bs-cta-wrap">
          {onCtaClick ? (
            <button type="button" className="bs-cta" onClick={onCtaClick}>
              {primaryLabel}
            </button>
          ) : (
            <Link className="bs-cta" href={ctaHref ?? "/"}>
              {primaryLabel}
            </Link>
          )}

          <div className="book-folio-row" style={{ paddingTop: 0 }}>
            {showWhatsApp ? (
              <a
                className="folio-link"
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
              >
                Send on WhatsApp
              </a>
            ) : null}
            {footerLink ? (
              <>
                {showWhatsApp ? <span className="folio-dot">·</span> : null}
                <Link className="folio-link" href={footerLink.href}>
                  {footerLink.label}
                </Link>
              </>
            ) : null}
          </div>
        </footer>
      </main>
    </div>
  );
}
