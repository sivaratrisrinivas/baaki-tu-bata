"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { DharnaStage } from "@/lib/dharna";
import { ATTIC_CAST, DharnaScene, type AtticCharacter } from "./DharnaScene";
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

const ROMAN = ["I", "II", "III", "IV", "V", "VI"];

export function DharnaBroadsheet({
  roomId,
  stalledName,
  waitingName,
  part,
  initialStage,
  notes,
  availableCast,
  footerLink,
}: {
  roomId?: string;
  stalledName: string;
  waitingName: string;
  part: number;
  initialStage: DharnaStage;
  notes: BroadsheetNote[];
  placards?: string[];
  availableCast?: string[];
  ctaLabel?: string;
  ctaHref?: string;
  onCtaClick?: () => void;
  showWhatsApp?: boolean;
  footerLink?: { label: string; href: string };
}) {
  const unlockedCast = useMemo(() => {
    const allowed = new Set(availableCast ?? ATTIC_CAST);
    const list = ATTIC_CAST.filter((c) => allowed.has(c));
    return list.length > 0 ? list : (["Cyclops"] as AtticCharacter[]);
  }, [availableCast]);

  // Default to Circe if unlocked on Part 4, otherwise first unlocked cast member
  const defaultChar: AtticCharacter = unlockedCast.includes("Circe")
    ? "Circe"
    : unlockedCast[0];

  const [selectedChar, setSelectedChar] = useState<AtticCharacter>(defaultChar);
  const [playing, setPlaying] = useState(false);
  const [freshLine, setFreshLine] = useState<{
    text: string;
    speaker: string;
    fallbackLineId: string;
  } | null>(null);
  const [freshLoading, setFreshLoading] = useState(false);
  const [audioError, setAudioError] = useState("");

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const activeNote = useMemo(() => {
    const bySpeaker = notes.filter((n) => n.speaker === selectedChar);
    const stageMatch = bySpeaker.find((n) => n.stage === initialStage);
    return stageMatch ?? bySpeaker[0] ?? notes[0];
  }, [notes, selectedChar, initialStage]);

  const displaySpeaker = freshLine?.speaker ?? activeNote?.speaker ?? selectedChar;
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
        stage: String(initialStage),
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
          stage: initialStage,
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
    <div className="lp-desk">
      <div className="lp-page lp-page-dharna">
        {/* ELEMENT 1: TUCKED-IN LETTERPRESS BOOKMARK */}
        <header className="lp-bookmark">
          <div className="lp-bookmark-head">
            <Link href="/" style={{ textDecoration: "none" }}>
              <Logo inverted />
            </Link>
            <span
              className="lp-folio-num"
              style={{ color: "var(--terracotta-light)" }}
            >
              Part {ROMAN[part - 1] ?? part} · Dharna
            </span>
          </div>

          <DharnaScene
            activeCharacter={selectedChar}
            availableCast={availableCast}
            onSelect={(character) => {
              stopAudio();
              setFreshLine(null);
              setAudioError("");
              setSelectedChar(character);
            }}
          />
        </header>

        {/* ELEMENT 2 & 3: ONE EDITORIAL PROTEST QUOTE + ONE TACTILE PLAY CONTROL */}
        <main
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: 24,
            padding: "28px 0 18px",
          }}
        >
          <section className="lp-enter" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <h1 className="lp-heading">
                {stalledName}, the cast is on dharna.
              </h1>
              <p className="lp-italic-note">
                {waitingName} is still waiting on Part {part}.
              </p>
            </div>

            <hr className="lp-rule" />

            <blockquote style={{ margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
              <p
                className={isTelugu ? "lp-prose telugu" : "lp-prose"}
                style={{ margin: 0, fontSize: "1.26rem", lineHeight: 1.62 }}
              >
                &ldquo;{displayText}&rdquo;
              </p>
              <footer className="lp-italic-note">— {displaySpeaker}</footer>
            </blockquote>
          </section>

          <section style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
            <button
              type="button"
              className="lp-btn-vermilion"
              onClick={togglePlay}
            >
              {playing ? "Stop voice note" : `Play ${displaySpeaker}'s voice note`}
            </button>

            <button
              type="button"
              className="lp-link"
              onClick={() => void requestFreshLine()}
              disabled={freshLoading}
            >
              {freshLoading ? "Writing a fresh line…" : "Fresh line"}
            </button>

            {audioError && (
              <p style={{ margin: 0, color: "var(--vermilion-deep)", fontSize: "0.86rem" }}>
                {audioError}
              </p>
            )}
          </section>
        </main>

        {footerLink && (
          <footer
            style={{
              paddingTop: 14,
              borderTop: "1px solid var(--rule)",
              textAlign: "center",
            }}
          >
            <Link href={footerLink.href} className="lp-link" style={{ fontSize: "0.84rem" }}>
              {footerLink.label}
            </Link>
          </footer>
        )}
      </div>
    </div>
  );
}
