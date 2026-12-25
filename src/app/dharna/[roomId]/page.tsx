import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { DharnaClient } from "@/components/DharnaClient";
import { Logo } from "@/components/Logo";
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
      <main className="shoji-shell">
        <header className="mast">
          <Logo />
        </header>
        <section className="shoji-stage centered">
          <h1 className="stage-heading">Link not valid.</h1>
          <Link className="primary full" href="/">
            Open a new room
          </Link>
        </section>
      </main>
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
        <main className="dharna-shell">
          <p className="soft-note">Opening…</p>
        </main>
      }
    >
      <DharnaContent params={props.params} />
    </Suspense>
  );
}
