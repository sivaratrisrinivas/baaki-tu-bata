"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { DharnaStage } from "@/lib/dharna";
import { DharnaScene } from "./DharnaScene";
import { Logo } from "./Logo";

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

const STAGE_LABELS: Record<DharnaStage, string> = {
  1: "24h · Hurt",
  2: "48h · Placards",
  3: "72h · Full crowd",
};

export function DharnaBroadsheet({
  roomId,
  stalledName,
  waitingName,
  part,
  initialStage,
  notes,
  placards,
  availableCast,
  footerLink,
}: {
  roomId?: string;
  stalledName: string;
  waitingName: string;
  part: number;
  initialStage: DharnaStage;
  notes: BroadsheetNote[];
  placards: string[];
  availableCast?: string[];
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

  const stageNotes = useMemo(() => {
    const exact = notes.filter((n) => n.stage === stage);
    return exact.length > 0 ? exact : notes;
  }, [notes, stage]);

  const activeNote = stageNotes[quoteIdx % Math.max(1, stageNotes.length)] ?? notes[0];
  const displaySpeaker = freshLine?.speaker ?? activeNote?.speaker ?? "Cyclops";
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
    void audio.play().catch(() => setPlaying(false));
  }

  function togglePlay() {
    if (playing) {
      stopAudio();
      return;
    }
    if (freshLine) {
      const qs = new URLSearchParams({
        text: freshLine.text,
        character: freshLine.speaker,
        stage: String(stage),
        part: String(part),
        lineId: freshLine.fallbackLineId,
      });
      playUrl(`/api/dharna/audio?${qs.toString()}`);
      return;
    }
    if (!activeNote) return;
    playUrl(`/audio/dharna/${encodeURIComponent(activeNote.id)}.mp3`);
  }

  async function requestFreshLine() {
    stopAudio();
    setFreshLoading(true);
    setAudioError("");
    try {
      const res = await fetch("/api/dharna/fresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId,
          stage,
          character: displaySpeaker,
          name: stalledName,
          part,
          friend: waitingName,
        }),
      });
      const data = (await res.json()) as FreshResponse;
      if (data.text) {
        setFreshLine({
          text: data.text,
          speaker: data.speaker || displaySpeaker,
          fallbackLineId: data.fallbackLineId || activeNote?.id || "cyclops-1",
        });
      }
    } catch {
      setAudioError("Could not generate a fresh line right now.");
    } finally {
      setFreshLoading(false);
    }
  }

  const isTelugu = /[\u0C00-\u0C7F]/.test(displayText);

  return (
    <div className="broadsheet-shell">
      <header className="btb-topbar" style={{ borderBottomColor: "rgba(28,24,20,0.28)" }}>
        <Link href="/" style={{ textDecoration: "none" }}>
          <Logo compact />
        </Link>
        <span className="btb-badge">Odyssey Dharna · Part {part}</span>
      </header>

      <div className="broadsheet-rule-double" />

      <h1 className="broadsheet-masthead">
        {stalledName}, the cast is on dharna.
      </h1>

      <p className="btb-muted" style={{ textAlign: "center", margin: "6px 0 0" }}>
        {waitingName} is still waiting on Part {part}.
      </p>

      <DharnaScene stage={stage} availableCast={availableCast} />

      <div className="broadsheet-placard-row">
        {placards.slice(0, stage === 1 ? 2 : 4).map((p, i) => (
          <span key={i} className="broadsheet-placard">
            {p}
          </span>
        ))}
      </div>

      <div className="broadsheet-stage-tabs" role="tablist" aria-label="Dharna stage">
        {([1, 2, 3] as DharnaStage[]).map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={stage === s}
            className={`broadsheet-tab ${stage === s ? "active" : ""}`}
            onClick={() => {
              stopAudio();
              setStage(s);
              setQuoteIdx(0);
              setFreshLine(null);
            }}
          >
            {STAGE_LABELS[s]}
          </button>
        ))}
      </div>

      <section className="btb-surface" style={{ display: "flex", flexDirection: "column", gap: 14, background: "#fbf6ea" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <strong className="serif" style={{ fontSize: "1.05rem" }}>
            {displaySpeaker}
          </strong>
          {stageNotes.length > 1 && (
            <button
              type="button"
              className="btb-link-btn"
              style={{ padding: 0 }}
              onClick={() => {
                stopAudio();
                setFreshLine(null);
                setQuoteIdx((i) => (i + 1) % stageNotes.length);
              }}
            >
              Next character
            </button>
          )}
        </div>

        <p className={isTelugu ? "btb-prose telugu" : "btb-prose"} style={{ margin: 0 }}>
          &ldquo;{displayText}&rdquo;
        </p>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btb-btn-primary"
            style={{ flex: 1, minWidth: 160 }}
            onClick={togglePlay}
          >
            {playing ? "Stop voice note" : `Play ${displaySpeaker}'s voice note`}
          </button>
          <button
            type="button"
            className="btb-btn-secondary"
            style={{ width: "auto" }}
            onClick={() => void requestFreshLine()}
            disabled={freshLoading}
          >
            {freshLoading ? "Writing…" : "Fresh line"}
          </button>
        </div>

        {audioError && (
          <p style={{ margin: 0, color: "var(--vermilion-deep)", fontSize: "0.88rem" }}>
            {audioError}
          </p>
        )}
      </section>

      {footerLink && (
        <div style={{ marginTop: 18, textAlign: "center" }}>
          <Link href={footerLink.href} className="btb-link-btn">
            {footerLink.label}
          </Link>
        </div>
      )}
    </div>
  );
}
