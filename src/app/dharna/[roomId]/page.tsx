import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { DharnaClient } from "@/components/DharnaClient";
import { DHARNA_LINES, DHARNA_PLACARDS, fillFromPublic, fillLine, publicDharnaFromRoom } from "@/lib/dharna";
import { getRoom } from "@/lib/supabase";

type Props = { params: Promise<{ roomId: string }> };

async function loadView(roomId: string) {
  const room = await getRoom(roomId);
  if (!room) return null;
  return publicDharnaFromRoom(room);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { roomId } = await params;
  const view = await loadView(roomId).catch(() => null);
  const title = view ? view.stalledName + ", Part " + view.part + " is waiting" : "Dharna · Baaki Tu Bata";
  const description = view
    ? "The characters are on dharna outside " + view.stalledName + "'s phone. Baaki eppudu cheptav?"
    : "One book. Half each.";
  return {
    metadataBase: new URL("https://baaki-tu-bata.vercel.app"),
    title,
    description,
    openGraph: { title, description, url: "/dharna/" + roomId, siteName: "Baaki Tu Bata", type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

async function DharnaContent({ params }: Props) {
  const { roomId } = await params;
  const view = await loadView(roomId).catch(() => null);

  if (!view) {
    return (
      <div className="stage-frame">
        <main className="stage-surface rag-paper book-surface">
          <div className="book-spine" aria-hidden="true" />
          <div className="book-edges" aria-hidden="true" />
          <section className="book-page">
            <header className="book-runhead">
              <span>Baaki Tu Bata</span>
              <span>Dharna</span>
            </header>
            <div className="book-rule" />
            <div className="folio-center">
              <h1 className="book-title" style={{ marginTop: 0 }}>
                Link not valid.
              </h1>
              <Link className="solid-vermilion-btn" href="/">
                Open Part 1
              </Link>
            </div>
          </section>
        </main>
      </div>
    );
  }

  const fill = fillFromPublic(view);
  const notes = DHARNA_LINES.map((line) => ({
    id: line.id,
    stage: line.stage,
    speaker: line.speaker,
    text: fillLine(line.text, fill),
  }));
  const placards = DHARNA_PLACARDS.map((placard) => fillLine(placard, fill));

  return (
    <DharnaClient
      roomId={view.id}
      stalledName={view.stalledName}
      waitingName={view.waitingName}
      part={view.part}
      initialStage={view.stage}
      stalledHours={view.stalledHours}
      finished={view.finished}
      notes={notes}
      placards={placards}
    />
  );
}

export default function DharnaPage(props: Props) {
  return (
    <Suspense
      fallback={
        <div className="stage-frame">
          <main className="stage-surface broadsheet-paper broadsheet-surface">
            <p className="bs-kicker">Opening…</p>
          </main>
        </div>
      }
    >
      <DharnaContent params={props.params} />
    </Suspense>
  );
}
