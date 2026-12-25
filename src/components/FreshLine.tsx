"use client";

import { useEffect, useRef, useState } from "react";

type Stage = 1 | 2 | 3;

type FreshResponse = {
  text?: string;
  source?: "generated" | "fallback";
  speaker?: string;
  fallbackLineId?: string;
};

export function FreshLine({
  stage,
  roomId,
  name,
  part,
  friend,
  onStart,
}: {
  stage: Stage;
  roomId?: string;
  name?: string;
  part?: number | string;
  friend?: string;
  onStart?: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [line, setLine] = useState<{ text: string; speaker: string; fallbackLineId: string } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const requestRef = useRef(0);

  function stop() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlaying(false);
  }

  const [shownStage, setShownStage] = useState<Stage>(stage);
  if (shownStage !== stage) {
    // Stage changed: drop the fresh line from the previous stage.
    setShownStage(stage);
    setLine(null);
    setError("");
    setLoading(false);
    setPlaying(false);
  }

  useEffect(() => {
    requestRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
  }, [stage]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  async function play(fresh: FreshResponse) {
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
      audio = new Audio(`/audio/dharna/${encodeURIComponent(fresh.fallbackLineId ?? "1")}.mp3`);
    }
    audioRef.current = audio;
    setPlaying(true);
    audio.onended = () => {
      setPlaying(false);
      audioRef.current = null;
    };
    audio.onerror = () => {
      setError("Voice note did not play. Tap Fresh line again.");
      setPlaying(false);
    };
    void audio.play().catch(() => {
      setPlaying(false);
    });
  }

  async function requestFresh() {
    if (loading) return;
    onStart?.();
    stop();
    setError("");
    setLoading(true);
    const ticket = ++requestRef.current;
    try {
      const res = await fetch("/api/dharna/fresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId, stage, name, part, friend }),
      });
      if (!res.ok) throw new Error("fresh");
      const data = (await res.json()) as FreshResponse;
      if (ticket !== requestRef.current) return;
      if (!data.text || !data.speaker) throw new Error("empty");
      setLine({ text: data.text, speaker: data.speaker, fallbackLineId: data.fallbackLineId ?? "1" });
      setLoading(false);
      await play(data);
    } catch {
      if (ticket !== requestRef.current) return;
      setError("Could not get a fresh line. Try again.");
      setLoading(false);
    }
  }

  return (
    <div className="fresh-line">
      <button
        type="button"
        className="text-btn quiet fresh-line-btn"
        onClick={() => void requestFresh()}
        disabled={loading}
        aria-busy={loading}
      >
        {loading ? "Writing a fresh line…" : "Fresh line"}
      </button>
      {line ? (
        <article className="voice-note fresh-note" aria-live="polite">
          <button
            type="button"
            className={playing ? "note-play on" : "note-play"}
            aria-label={playing ? `Pause ${line.speaker}` : `Play ${line.speaker}`}
            onClick={() => {
              if (playing) {
                stop();
                return;
              }
              onStart?.();
              void play(line);
            }}
          >
            {playing ? "❚❚" : "▶"}
          </button>
          <div className="note-body">
            <p className="note-speaker">{line.speaker}</p>
            <p className="note-caption" lang="te">
              {line.text}
            </p>
          </div>
        </article>
      ) : null}
      {error ? <p className="notice">{error}</p> : null}
    </div>
  );
}
