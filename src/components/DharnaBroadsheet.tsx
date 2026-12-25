"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { DharnaStage } from "@/lib/dharna";
import { ATTIC_CAST, DharnaScene, type AtticCharacter } from "./DharnaScene";
import { Ambient, BackChevron } from "./HomeLanding";
import { playClick, playFreshFlip } from "@/lib/second-nature";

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
    playClick();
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
    playFreshFlip();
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
    <div className="lg-canvas aegean">
      <Ambient aegean />
      <div className="lg-col">
        <header className="lg-top">
          <BackChevron href="/" />
        </header>

        <div className="lg-cast lg-smoked" role="tablist" aria-label="Odyssey cast on dharna">
          <DharnaScene
            activeCharacter={selectedChar}
            availableCast={availableCast}
            playing={playing}
            onSelect={(character) => {
              playClick();
              stopAudio();
              setFreshLine(null);
              setAudioError("");
              setSelectedChar(character);
            }}
          />
        </div>

        <main className="lg-stage-wrap">
          <blockquote
            key={`${displaySpeaker}-${displayText}`}
            className="lg-quote lg-glass swap"
            style={{ margin: 0 }}
          >
            <p className={isTelugu ? "telugu" : ""} lang={isTelugu ? "te" : "en"}>
              &ldquo;{displayText}&rdquo;
            </p>
            <footer>— {displaySpeaker}</footer>
          </blockquote>
          {audioError && <p className="lg-error">{audioError}</p>}
        </main>

        <div className="lg-dock">
          <div className="lg-row">
            <button
              type="button"
              className="lg-playcap"
              onClick={togglePlay}
              aria-label={playing ? `Pause ${displaySpeaker}` : `Play ${displaySpeaker}`}
            >
              {playing ? (
                <span className="lg-wave" aria-hidden="true">
                  <i /><i /><i /><i />
                </span>
              ) : (
                <svg width="15" height="17" viewBox="0 0 16 18" fill="currentColor" aria-hidden="true">
                  <path d="M3.5 1.8v14.4c0 .8.9 1.3 1.6.9l11-7.2c.6-.4.6-1.4 0-1.8l-11-7.2c-.7-.4-1.6.1-1.6.9z" />
                </svg>
              )}
              <span>{playing ? "Playing" : "Play"}</span>
            </button>
            <button
              type="button"
              className="lg-round"
              onClick={() => void requestFreshLine()}
              disabled={freshLoading}
              aria-label="Fresh line"
            >
              <svg
                className={freshLoading ? "lg-spin" : ""}
                width="22" height="22" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
              >
                <path d="M20 11a8 8 0 1 0-2.3 6.3" />
                <path d="M20 4v7h-7" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
