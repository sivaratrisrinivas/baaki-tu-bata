"use client";

import { useEffect, useRef, useState } from "react";
import { DharnaScene } from "./DharnaScene";
import { FreshLine } from "./FreshLine";

type Stage = 1 | 2 | 3;

export type DharnaNote = {
  id: string;
  stage: Stage;
  speaker: string;
  text: string;
};

export function DharnaClient({
  roomId,
  stalledName,
  waitingName,
  part,
  initialStage,
  stalledHours,
  finished,
  notes,
  placards,
}: {
  roomId: string;
  stalledName: string;
  waitingName: string;
  part: number;
  initialStage: Stage;
  stalledHours: number;
  finished: boolean;
  notes: DharnaNote[];
  placards: string[];
}) {
  const [stage, setStage] = useState<Stage>(initialStage);
  const [showLockScreen, setShowLockScreen] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [audioError, setAudioError] = useState("");
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  const visible = notes.filter((note) => note.stage === stage);

  function stopCurrent() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlayingId(null);
  }

  async function toggle(note: DharnaNote) {
    setAudioError("");
    if (playingId === note.id && audioRef.current) {
      stopCurrent();
      return;
    }
    stopCurrent();
    setPlayingId(note.id);
    let audio: HTMLAudioElement;
    try {
      const res = await fetch(
        `/api/dharna/audio?lineId=${encodeURIComponent(note.id)}&roomId=${encodeURIComponent(roomId)}`,
      );
      if (!res.ok) throw new Error("audio");
      const blob = await res.blob();
      audio = new Audio(URL.createObjectURL(blob));
    } catch {
      audio = new Audio(`/audio/dharna/${encodeURIComponent(note.id)}.mp3`);
    }
    audioRef.current = audio;
    audio.ontimeupdate = () => {
      if (!audio.duration || !Number.isFinite(audio.duration)) return;
      setProgress((prev) => ({ ...prev, [note.id]: audio.currentTime / audio.duration }));
    };
    audio.onended = () => {
      setProgress((prev) => ({ ...prev, [note.id]: 1 }));
      setPlayingId(null);
      audioRef.current = null;
    };
    audio.onerror = () => {
      setAudioError("Voice note did not play. Tap again.");
      setPlayingId(null);
    };
    void audio.play().catch(() => {
      setAudioError("Tap play again to hear the voice note.");
      setPlayingId(null);
    });
  }

  const shareText = `${stalledName}, characters dharna ki kurchunnaru. Part ${part} open jeyi! Baaki eppudu cheptav?`;
  const shareUrl =
    typeof window === "undefined"
      ? `/dharna/${roomId}`
      : `${window.location.origin}/dharna/${roomId}`;
  const waHref = `https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`;

  return (
    <main className="dharna-shell">
      <header className="dharna-mast">
        <p className="dharna-kicker">Living Margin · Dharna Day {stage}</p>
        <h1 className="dharna-title">
          {finished ? "The book is finished." : `${stalledName}, Part ${part} aagipoyindi.`}
        </h1>
      </header>

      <DharnaScene stage={stage} placards={placards} />

      <div className="stage-switch" role="group" aria-label="Fast-forward stage">
        <span className="stage-switch-label">Fast-forward</span>
        {([1, 2, 3] as Stage[]).map((value) => (
          <button
            key={value}
            type="button"
            className={stage === value ? "stage-chip on" : "stage-chip"}
            aria-pressed={stage === value}
            onClick={() => {
              stopCurrent();
              setStage(value);
            }}
          >
            {value * 24}h
          </button>
        ))}
      </div>

      <div className="dharna-meta-row">
        <p className="dharna-time">
          {stalledHours < 1 ? "Just now" : `Waiting ${Math.floor(stalledHours)}h`}
          {stage !== initialStage ? " · preview" : ""}
        </p>
        <button
          type="button"
          className="text-btn quiet lock-toggle"
          aria-expanded={showLockScreen}
          onClick={() => setShowLockScreen((prev) => !prev)}
        >
          {showLockScreen ? "Hide lock screen" : "Lock Screen preview"}
        </button>
      </div>

      {showLockScreen ? (
        <aside className="lockscreen-peek" aria-label="Lock Screen Live Activity preview">
          <div className="lock-top">
            <span className="lock-time">9:41</span>
            <span className="lock-badge">Live Activity · Day {stage}</span>
          </div>
          <div className="lock-pill">
            <div className="lock-avatar" aria-hidden="true">
              {stage === 3 ? "!" : "S"}
            </div>
            <div className="lock-copy">
              <p className="lock-title">
                {stage === 3
                  ? `Dr. Roylott joined Holmes outside ${stalledName}'s phone`
                  : `Holmes is on dharna · Part ${part} stalled`}
              </p>
              <p className="lock-sub">
                {waitingName} is waiting on the other half · {stage * 24}h
              </p>
            </div>
            <span className="lock-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </div>
        </aside>
      ) : null}

      <section className="note-list" aria-label="Voice notes">
        {visible.map((note) => {
          const playing = playingId === note.id;
          const pct = Math.round((progress[note.id] ?? 0) * 100);
          return (
            <article key={note.id} className="voice-note">
              <button
                type="button"
                className={playing ? "note-play on" : "note-play"}
                aria-label={playing ? `Pause ${note.speaker}` : `Play ${note.speaker}`}
                onClick={() => void toggle(note)}
              >
                {playing ? "❚❚" : "▶"}
              </button>
              <div className="note-body">
                <p className="note-speaker">{note.speaker}</p>
                <p className="note-caption" lang="te">{note.text}</p>
                <div className="note-bar" aria-hidden="true">
                  <span style={{ width: `${pct}%` }} />
                </div>
              </div>
            </article>
          );
        })}
      </section>

      <FreshLine
        stage={stage}
        roomId={roomId}
        onStart={stopCurrent}
      />

      {audioError ? <p className="notice">{audioError}</p> : null}

      <div className="action-stack dharna-actions">
        <a className="primary action-link" href={waHref} target="_blank" rel="noopener noreferrer">
          Send on WhatsApp
        </a>
        <p className="return-note">
          Theek hai, padhta hoon — {stalledName}, open your private link and read Part {part}.
        </p>
        <p className="soft-note">{waitingName} is waiting on the other half.</p>
      </div>
    </main>
  );
}
