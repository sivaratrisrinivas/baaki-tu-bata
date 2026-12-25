"use client";

import Link from "next/link";
import { useState } from "react";
import { Logo } from "./Logo";

type CreatedRoom = {
  id: string;
  readerAName: string;
  readerBName: string;
  linkA: string;
  linkB: string;
};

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
      if (!res.ok) {
        setError(data.error || "Could not create room.");
      } else {
        setRoom(data);
      }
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
      <div className="btb-surface btb-enter" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <h2 className="btb-heading">Two private links. Half each.</h2>
        <p className="btb-muted" style={{ margin: 0 }}>
          {room.readerAName} reads Parts 1, 3, 5 in English. {room.readerBName} reads Parts 2, 4, 6 in Telugu.
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", gap: 8 }}>
            <Link className="btb-btn-primary" href={room.linkA} style={{ flex: 1 }}>
              Open {room.readerAName}&apos;s half
            </Link>
            <button
              type="button"
              className="btb-btn-secondary"
              style={{ width: "auto", minWidth: 88 }}
              onClick={() => void copyLink("A", room.linkA)}
            >
              {copied === "A" ? "Copied" : "Copy"}
            </button>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <Link className="btb-btn-secondary" href={room.linkB} style={{ flex: 1 }}>
              Open {room.readerBName}&apos;s half
            </Link>
            <button
              type="button"
              className="btb-btn-secondary"
              style={{ width: "auto", minWidth: 88 }}
              onClick={() => void copyLink("B", room.linkB)}
            >
              {copied === "B" ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleCreate}
      className="btb-surface btb-enter"
      style={{ display: "flex", flexDirection: "column", gap: 14 }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2 className="btb-heading" style={{ fontSize: "1.25rem" }}>
          Split The Odyssey
        </h2>
        {onClose && (
          <button type="button" className="btb-link-btn" onClick={onClose}>
            Close
          </button>
        )}
      </div>

      <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ fontSize: "0.88rem", fontWeight: 600 }}>English half (Parts 1, 3, 5)</span>
        <input
          className="btb-input"
          placeholder="Friend's name"
          value={nameA}
          onChange={(e) => setNameA(e.target.value)}
          maxLength={32}
          autoComplete="off"
        />
      </label>

      <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ fontSize: "0.88rem", fontWeight: 600 }}>Telugu half (Parts 2, 4, 6)</span>
        <input
          className="btb-input"
          placeholder="Your name"
          value={nameB}
          onChange={(e) => setNameB(e.target.value)}
          maxLength={32}
          autoComplete="off"
        />
      </label>

      {error && (
        <p style={{ margin: 0, color: "var(--vermilion-deep)", fontSize: "0.9rem", fontWeight: 500 }}>
          {error}
        </p>
      )}

      <button type="submit" className="btb-btn-primary" disabled={loading}>
        {loading ? "Making two links…" : "Get both links"}
      </button>
    </form>
  );
}

function EditorialBookBridgeSvg() {
  return (
    <svg
      viewBox="0 0 360 190"
      role="img"
      aria-label="Two friends reading opposite halves of The Odyssey, bridged by a voice wave from Telugu to English"
      style={{ width: "100%", maxWidth: 360, height: "auto", display: "block", margin: "0 auto" }}
    >
      {/* Warm paper spread */}
      <path
        d="M28 42 C28 36 33 32 39 32 L176 32 C178.5 32 180 34 180 37 L180 154 C172 148 160 146 146 146 L39 146 C33 146 28 142 28 136 Z"
        fill="#fbf8f1"
        stroke="#1a1714"
        strokeWidth="1.6"
      />
      <path
        d="M332 42 C332 36 327 32 321 32 L184 32 C181.5 32 180 34 180 37 L180 154 C188 148 200 146 214 146 L321 146 C327 146 332 142 332 136 Z"
        fill="#fbf8f1"
        stroke="#1a1714"
        strokeWidth="1.6"
      />
      {/* Spine crease */}
      <line x1="180" y1="34" x2="180" y2="156" stroke="#1a1714" strokeWidth="1.4" />

      {/* Left page: English half */}
      <text x="48" y="64" fill="#4e473e" fontFamily="var(--font-literata), Georgia, serif" fontSize="11.5" fontWeight="600">
        Parts 1 · 3 · 5
      </text>
      <text x="48" y="88" fill="#1a1714" fontFamily="var(--font-literata), Georgia, serif" fontSize="13.5">
        “He gave up
      </text>
      <text x="48" y="108" fill="#1a1714" fontFamily="var(--font-literata), Georgia, serif" fontSize="13.5">
        the throne!”
      </text>
      <line x1="48" y1="124" x2="132" y2="124" stroke="rgba(26,23,20,0.22)" strokeWidth="1.3" />

      {/* Right page: Telugu half */}
      <text x="200" y="64" fill="#4e473e" fontFamily="var(--font-literata), Georgia, serif" fontSize="11.5" fontWeight="600">
        Parts 2 · 4 · 6
      </text>
      <text x="200" y="90" fill="#1a1714" fontFamily="var(--font-telugu), sans-serif" fontSize="14.5" fontWeight="600">
        “మళ్ళీ రాజయ్యి
      </text>
      <text x="200" y="112" fill="#1a1714" fontFamily="var(--font-telugu), sans-serif" fontSize="14.5" fontWeight="600">
        కూర్చున్నాడు!”
      </text>
      <line x1="200" y1="126" x2="294" y2="126" stroke="rgba(26,23,20,0.22)" strokeWidth="1.3" />

      {/* Vermilion voice bridge arc connecting right Telugu page to left English page */}
      <path
        d="M254 146 C230 182 130 182 106 146"
        fill="none"
        stroke="#c92a1f"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeDasharray="4 4"
      />
      <circle cx="180" cy="173" r="14" fill="#c92a1f" />
      <line x1="175" y1="170" x2="175" y2="176" stroke="#fff8f2" strokeWidth="1.8" strokeLinecap="round" />
      <line x1="180" y1="166" x2="180" y2="180" stroke="#fff8f2" strokeWidth="1.8" strokeLinecap="round" />
      <line x1="185" y1="170" x2="185" y2="176" stroke="#fff8f2" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function HomeLanding() {
  const [showCreate, setShowCreate] = useState(false);

  return (
    <div className="btb-shell">
      <header className="btb-topbar">
        <Logo />
      </header>

      <main
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 28,
          padding: "28px 0 20px",
        }}
      >
        <h1 className="btb-display">
          You&apos;ve seen the film. Your friend has read the book. One of you is wrong.
        </h1>

        <EditorialBookBridgeSvg />

        {!showCreate ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
            <Link href="/trial" className="btb-btn-primary">
              Hear them argue
            </Link>
            <button
              type="button"
              className="btb-link-btn"
              onClick={() => setShowCreate(true)}
            >
              Start with a friend
            </button>
          </div>
        ) : (
          <RoomCreatorInline onClose={() => setShowCreate(false)} />
        )}
      </main>

      <footer
        style={{
          paddingTop: 16,
          borderTop: "1px solid var(--rule)",
          fontSize: "0.8rem",
          color: "var(--ink-faint)",
          lineHeight: 1.5,
        }}
      >
        Adapted from Samuel Butler&apos;s public-domain <em>Odyssey</em>. Not connected to the film or its makers.
      </footer>
    </div>
  );
}
