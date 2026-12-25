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

export function HomeCreateRoom() {
  const [readerAName, setReaderAName] = useState("");
  const [readerBName, setReaderBName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<CreatedRoom | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const a = readerAName.trim();
    const b = readerBName.trim();
    if (!a || !b) {
      setError("Enter both names to start.");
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
        setError(data.error || "Could not start the room. Try again.");
        return;
      }
      setCreated(data);
    } catch {
      setError("Could not reach the server. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  function fullUrl(path: string) {
    if (typeof window === "undefined") return path;
    return `${window.location.origin}${path}`;
  }

  async function copyFriendLink() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(fullUrl(created.linkB));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setError("Could not copy. Use the WhatsApp button instead.");
    }
  }

  if (created) {
    const friendUrl = fullUrl(created.linkB);
    const waText = `${created.readerAName} is reading half a Sherlock Holmes story with you. Baaki tu bata: ${friendUrl}`;
    const waHref = `https://wa.me/?text=${encodeURIComponent(waText)}`;

    return (
      <main className="home-shell">
        <header className="mast">
          <Logo />
          <p className="tagline">One book, two friends, half each.</p>
        </header>

        <section className="card-stage">
          <p className="part-label">Table ready</p>
          <h1 className="stage-heading">
            {created.readerAName} &amp; {created.readerBName}
          </h1>
          <p className="stage-copy">
            Send {created.readerBName} their private link, then open Part 1. Each link only opens one half of the book.
          </p>

          <div className="action-stack">
            <Link className="primary action-link" href={created.linkA}>
              Open my half (Part 1)
            </Link>

            <a
              className="secondary action-link"
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
            >
              Send to {created.readerBName} on WhatsApp
            </a>

            <button className="text-btn" type="button" onClick={() => void copyFriendLink()}>
              {copied ? "Copied link" : `Copy ${created.readerBName}'s link`}
            </button>
          </div>
        </section>

        <footer className="home-foot">
          <p className="privacy">
            The Adventure of the Speckled Band · 6 parts · odd parts for you, even parts for {created.readerBName}.
          </p>
        </footer>
      </main>
    );
  }

  return (
    <main className="home-shell">
      <header className="mast">
        <Logo />
        <p className="tagline">One book, two friends, half each.</p>
      </header>

      <section className="card-stage">
        <p className="part-label">Arthur Conan Doyle</p>
        <h1 className="stage-heading">The Adventure of the Speckled Band</h1>
        <p className="stage-copy">
          You read the odd parts. Your friend reads the even parts. Neither can read on until the other tells their part out loud.
        </p>

        <form className="room-form" onSubmit={(e) => void handleSubmit(e)}>
          <label className="field">
            <span>Your name</span>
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
            <span>Friend&apos;s name</span>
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
            {busy ? "Setting the table…" : "Start reading together"}
          </button>

          <Link className="secondary action-link" href="/trial">
            Try solo in 90 seconds
          </Link>
        </form>
      </section>

      <footer className="home-foot">
        <Link className="text-btn quiet" href="/check">
          Quick Part 1 voice check
        </Link>
      </footer>
    </main>
  );
}
