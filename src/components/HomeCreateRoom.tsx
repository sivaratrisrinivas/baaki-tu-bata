"use client";

import Link from "next/link";
import { useState } from "react";
import { Logo } from "./Logo";
import { ShojiSplitDoor } from "./Shoji";

type CreatedRoom = {
  id: string;
  readerAName: string;
  readerBName: string;
  linkA: string;
  linkB: string;
};

export function HomeCreateRoom() {
  const [readerAName, setReaderAName] = useState("");
  const [readerBName, setReaderBName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<CreatedRoom | null>(null);
  const [doorOpen, setDoorOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const a = readerAName.trim();
    const b = readerBName.trim();
    if (!a || !b) {
      setError("Both names, please.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ readerAName: a, readerBName: b }),
      });
      const data = (await res.json()) as CreatedRoom & { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not open room. Try again.");
        return;
      }
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate?.(15);
      }
      setCreated(data);
      setDoorOpen(false);
      window.setTimeout(() => setDoorOpen(true), 120);
    } catch {
      setError("No connection. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function fullUrl(path: string) {
    if (typeof window === "undefined") return path;
    return window.location.origin + path;
  }

  async function copyFriendLink() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(fullUrl(created.linkB));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy. Use WhatsApp below.");
    }
  }

  if (created) {
    const friendUrl = fullUrl(created.linkB);
    const waText = created.readerAName + " split a Sherlock story with you. Baaki tu bata: " + friendUrl;
    const waHref = "https://wa.me/?text=" + encodeURIComponent(waText);

    return (
      <main className="shoji-shell">
        <header className="mast compact">
          <Logo />
        </header>

        <section className="shoji-stage centered">
          <h1 className="stage-heading">
            {created.readerAName} &amp; {created.readerBName}
          </h1>

          <ShojiSplitDoor
            leftName={created.readerAName}
            rightName={created.readerBName}
            open={doorOpen}
            onToggle={() => setDoorOpen((prev) => !prev)}
          />

          <div className="action-stack">
            <Link className="primary full" href={created.linkA}>
              Read Part 1
            </Link>
            <div className="quiet-row">
              <a className="text-btn" href={waHref} target="_blank" rel="noopener noreferrer">
                Send {created.readerBName}&apos;s half on WhatsApp
              </a>
              <button className="text-btn quiet" type="button" onClick={() => void copyFriendLink()}>
                {copied ? "Copied" : "Copy link"}
              </button>
            </div>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="shoji-shell">
      <header className="mast">
        <Logo />
        <p className="tagline">One book. Half each.</p>
      </header>

      <section className="shoji-stage">
        <div className="home-shoji-frame">
          <form className="room-form" onSubmit={(e) => void handleSubmit(e)}>
            <label className="field">
              <span>You</span>
              <input
                type="text"
                name="readerAName"
                autoComplete="given-name"
                placeholder="Asha"
                maxLength={40}
                value={readerAName}
                onChange={(e) => setReaderAName(e.target.value)}
                required
              />
            </label>

            <label className="field">
              <span>Friend</span>
              <input
                type="text"
                name="readerBName"
                placeholder="Ravi"
                maxLength={40}
                value={readerBName}
                onChange={(e) => setReaderBName(e.target.value)}
                required
              />
            </label>

            {error ? <p className="notice">{error}</p> : null}

            <button className="primary full" type="submit" disabled={busy}>
              {busy ? "Opening…" : "Slide open a room"}
            </button>
          </form>
        </div>

        <div className="action-stack">
          <Link className="text-btn quiet" href="/trial">
            Try solo in 90s
          </Link>
        </div>
      </section>
    </main>
  );
}
