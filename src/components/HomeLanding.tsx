"use client";

import Link from "next/link";
import { useState } from "react";
import { playClick } from "@/lib/second-nature";
import { SplashScreen } from "./SplashScreen";

type CreatedRoom = {
  id: string;
  readerAName: string;
  readerBName: string;
  linkA: string;
  linkB: string;
};

export function Ambient({ aegean = false }: { aegean?: boolean }) {
  return (
    <div className={`lg-ambient${aegean ? " aegean" : ""}`} aria-hidden="true">
      <img src="/images/odyssey-ambient.webp" alt="" width={720} height={1280} className="lg-ambient-img" />
      <i className="o1" />
      <i className="o2" />
      <i className="o3" />
    </div>
  );
}

export function BackChevron({ href = "/", onClick }: { href?: string; onClick?: () => void }) {
  const icon = (
    <svg width="13" height="21" viewBox="0 0 13 21" fill="none" aria-hidden="true">
      <path d="M11 2L2.5 10.5L11 19" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
  if (onClick) {
    return (
      <button type="button" className="lg-back" onClick={onClick} aria-label="Back">
        {icon}
      </button>
    );
  }
  return (
    <Link href={href} className="lg-back" aria-label="Back">
      {icon}
    </Link>
  );
}

export function RoomCreatorInline({ onClose }: { onClose?: () => void }) {
  const [nameA, setNameA] = useState("");
  const [nameB, setNameB] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [room, setRoom] = useState<CreatedRoom | null>(null);
  const [copied, setCopied] = useState<"A" | "B" | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!nameA.trim() || !nameB.trim()) {
      setError("Enter both names.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ readerAName: nameA.trim(), readerBName: nameB.trim() }),
      });
      const data = (await res.json()) as CreatedRoom & { error?: string };
      if (!res.ok) setError(data.error || "Could not create room.");
      else setRoom(data);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setLoading(false);
    }
  }

  async function copyLink(which: "A" | "B", path: string) {
    const full = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(full);
      setCopied(which);
      window.setTimeout(() => setCopied(null), 1800);
    } catch {
      // ignore
    }
  }

  if (room) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="lg-row" style={{ gap: 8 }}>
          <Link className="lg-cta" href={room.linkA} style={{ flex: 1 }}>
            Open {room.readerAName}&apos;s half
          </Link>
          <button type="button" className="lg-glass-btn" onClick={() => void copyLink("A", room.linkA)}>
            {copied === "A" ? "Copied" : "Copy"}
          </button>
        </div>
        <div className="lg-row" style={{ gap: 8 }}>
          <Link className="lg-glass-btn" href={room.linkB} style={{ flex: 1 }}>
            Open {room.readerBName}&apos;s half
          </Link>
          <button type="button" className="lg-glass-btn" onClick={() => void copyLink("B", room.linkB)}>
            {copied === "B" ? "Copied" : "Copy"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleCreate} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <label className="lg-field">
        <span>You · English half</span>
        <input
          className="lg-input"
          type="text"
          value={nameA}
          onChange={(e) => setNameA(e.target.value)}
          placeholder="Your name"
          maxLength={24}
          autoComplete="given-name"
        />
      </label>
      <label className="lg-field">
        <span>Friend · తెలుగు half</span>
        <input
          className="lg-input"
          type="text"
          value={nameB}
          onChange={(e) => setNameB(e.target.value)}
          placeholder="Friend's name"
          maxLength={24}
          autoComplete="off"
        />
      </label>
      {error && <p className="lg-error">{error}</p>}
      <button type="submit" className="lg-cta wide" disabled={loading}>
        {loading ? "Creating…" : "Create our links"}
      </button>
      {onClose && (
        <button type="button" className="lg-text" onClick={onClose}>
          Cancel
        </button>
      )}
    </form>
  );
}

export function HomeLanding() {
  const [showCreate, setShowCreate] = useState(false);

  return (
    <div className="lg-canvas">
      <SplashScreen />
      <Ambient />
      <div className="lg-col" style={showCreate ? { visibility: "hidden" } : undefined} aria-hidden={showCreate || undefined}>
        <p className="lg-brand"><img src="/images/logo-mark.webp" alt="" width={24} height={24} className="lg-brand-logo" /><span>Baaki Tu Bata</span></p>

        <main className="lg-hero">
          <h1>You&apos;ve seen the film. Your friend read the book. One of you is wrong.</h1>
        </main>

        <div className="lg-dock">
          <Link href="/trial" className="lg-cta" style={{ minWidth: 240 }} onClick={() => playClick()}>
            Hear them argue
          </Link>
          <button type="button" className="lg-text" onClick={() => { playClick(); setShowCreate(true); }}>
            Start with a friend
          </button>
          <p className="lg-legal">Not connected to the film or its makers.</p>
        </div>
      </div>

      {showCreate && (
        <div
          className="lg-scrim"
          role="dialog"
          aria-modal="true"
          aria-label="Start with a friend"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCreate(false);
          }}
        >
          <div className="lg-sheet">
            <div className="lg-grabber" aria-hidden="true" />
            <RoomCreatorInline onClose={() => setShowCreate(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
