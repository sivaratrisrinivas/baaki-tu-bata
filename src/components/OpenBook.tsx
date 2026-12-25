"use client";

import type { ReactNode } from "react";
import { VermilionKey } from "./PhysicalKey";

export function OpenBook({
  bookTitle = "The Speckled Band",
  partNumber,
  title,
  paragraphs,
  actionLabel = "Tell your half",
  actionDisabled = false,
  onAction,
  folio,
}: {
  bookTitle?: string;
  partNumber: number;
  title: string;
  paragraphs: string[];
  actionLabel?: string;
  actionDisabled?: boolean;
  onAction: () => void;
  folio?: ReactNode;
}) {
  return (
    <div className="stage-frame">
      <main className="stage-surface rag-paper book-surface">
        <div className="book-spine" aria-hidden="true" />
        <div className="book-edges" aria-hidden="true" />

        <article className="book-page">
          <header className="book-runhead">
            <span>{bookTitle}</span>
            <span>Part {partNumber}</span>
          </header>
          <div className="book-rule" />
          <h1 className="book-title">{title}</h1>
          <div className="book-body">
            {paragraphs.map((p, idx) => (
              <p key={idx}>{p}</p>
            ))}
          </div>
        </article>

        <footer className="book-dock">
          <VermilionKey
            glyph="mic"
            variant="book"
            label={actionLabel}
            disabled={actionDisabled}
            onClick={onAction}
          />
          <p className="book-dock-lbl">{actionLabel}</p>
          <div className="book-folio-row">{folio ?? <span>{partNumber}</span>}</div>
        </footer>
      </main>
    </div>
  );
}
