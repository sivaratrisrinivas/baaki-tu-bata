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
        body: JSON.stringify({
          readerAName: nameA.trim(),
          readerBName: nameB.trim(),
        }),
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
      <div
        className="lp-enter"
        style={{
          borderTop: "1px solid var(--rule-strong)",
          borderBottom: "1px solid var(--rule)",
          padding: "20px 0",
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        <p className="lp-italic-note">
          Two private links. {room.readerAName} reads Parts 1, 3, 5 in English.{" "}
          {room.readerBName} reads Parts 2, 4, 6 in Telugu.
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <Link className="lp-btn-vermilion" href={room.linkA} style={{ flex: 1 }}>
              Open {room.readerAName}&apos;s half
            </Link>
            <button
              type="button"
              className="lp-link"
              style={{ minWidth: 58 }}
              onClick={() => void copyLink("A", room.linkA)}
            >
              {copied === "A" ? "Copied" : "Copy"}
            </button>
          </div>

          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <Link className="lp-btn-ink" href={room.linkB} style={{ flex: 1 }}>
              Open {room.readerBName}&apos;s half
            </Link>
            <button
              type="button"
              className="lp-link"
              style={{ minWidth: 58 }}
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
      className="lp-enter"
      style={{
        borderTop: "1px solid var(--rule-strong)",
        borderBottom: "1px solid var(--rule)",
        padding: "20px 0",
        display: "flex",
        flexDirection: "column",
        gap: 16,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
        }}
      >
        <p className="lp-italic-note" style={{ color: "var(--ink)" }}>
          Split The Odyssey between two friends
        </p>
        {onClose && (
          <button type="button" className="lp-link" onClick={onClose}>
            Close
          </button>
        )}
      </div>

      <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{ fontSize: "0.78rem", color: "var(--ink-soft)" }}>
          English half · Parts 1, 3, 5
        </span>
        <input
          className="lp-input"
          type="text"
          value={nameA}
          onChange={(e) => setNameA(e.target.value)}
          placeholder="First reader's name"
          maxLength={24}
          autoComplete="off"
        />
      </label>

      <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{ fontSize: "0.78rem", color: "var(--ink-soft)" }}>
          Telugu half · Parts 2, 4, 6
        </span>
        <input
          className="lp-input"
          type="text"
          value={nameB}
          onChange={(e) => setNameB(e.target.value)}
          placeholder="Second reader's name"
          maxLength={24}
          autoComplete="off"
        />
      </label>

      {error && (
        <p style={{ margin: 0, color: "var(--vermilion-deep)", fontSize: "0.86rem" }}>
          {error}
        </p>
      )}

      <button type="submit" className="lp-btn-vermilion" disabled={loading}>
        {loading ? "Splitting the book…" : "Create our two links"}
      </button>
    </form>
  );
}

export function HomeLanding() {
  const [showCreate, setShowCreate] = useState(false);

  return (
    <div className="lp-desk">
      <div className="lp-page">
        <header className="lp-runhead-cover">
          <Logo />
          <span className="lp-folio-num">Odyssey · Split Edition</span>
        </header>

        <main
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: 28,
            padding: "24px 0 28px",
          }}
        >
          <p className="lp-italic-note">
            The Odyssey · <span className="telugu" style={{ fontStyle: "normal" }}>రెండు భాగాలు</span> · Split in two
          </p>

          <h1 className="lp-cover-title">
            You&apos;ve seen the film. Your friend has read the book. One of you is wrong.
          </h1>

          <div className="lp-split-ornament" aria-label="Split reading parts">
            <span>English · Parts 1, 3, 5</span>
            <span className="lp-split-ornament-line" aria-hidden="true" />
            <span className="telugu">తెలుగు · Parts 2, 4, 6</span>
          </div>

          {!showCreate ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 10,
                paddingTop: 8,
              }}
            >
              <Link href="/trial" className="lp-btn-vermilion">
                Hear them argue
              </Link>
              <button
                type="button"
                className="lp-link"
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
            paddingTop: 14,
            borderTop: "1px solid var(--rule)",
          }}
        >
          <p className="lp-colophon">
            Adapted from Samuel Butler&apos;s public-domain <em>Odyssey</em>. Not connected to the film or its makers.
          </p>
        </footer>
      </div>
    </div>
  );
}
