import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { DharnaBroadsheet } from "@/components/DharnaBroadsheet";
import {
  DHARNA_PLACARDS,
  fillFromPublic,
  fillLine,
  getLinesForPart,
  publicDharnaFromRoom,
} from "@/lib/dharna";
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
  const title = view ? `${view.stalledName}, Part ${view.part} is waiting` : "Odyssey Dharna · Baaki Tu Bata";
  const description = view
    ? `The Odyssey characters are on dharna until ${view.stalledName} reads Part ${view.part}.`
    : "One book, two friends, half each.";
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

  // Support /dharna/demo for quick preview without a live room
  if (roomId === "demo") {
    const fill = { name: "Srinivas", part: "4", friend: "Ananya" };
    const notes = getLinesForPart(4).map((l) => ({
      id: l.id,
      stage: l.stage,
      speaker: l.speaker,
      text: fillLine(l.text, fill),
    }));
    const placards = DHARNA_PLACARDS.map((p) => fillLine(p, fill));
    return (
      <DharnaBroadsheet
        stalledName={fill.name}
        waitingName={fill.friend}
        part={4}
        initialStage={2}
        notes={notes}
        placards={placards}
        availableCast={["Cyclops", "Circe", "Argos"]}
        footerLink={{ label: "Try the 90s demo", href: "/trial" }}
      />
    );
  }

  const view = await loadView(roomId).catch(() => null);
  if (!view) {
    return (
      <div className="btb-shell" style={{ justifyContent: "center", gap: 18 }}>
        <h1 className="btb-heading">Room not found.</h1>
        <Link href="/" className="btb-btn-primary">
          Back home
        </Link>
      </div>
    );
  }

  const fill = fillFromPublic(view);
  const notes = getLinesForPart(view.part).map((l) => ({
    id: l.id,
    stage: l.stage,
    speaker: l.speaker,
    text: fillLine(l.text, fill),
  }));
  const placards = DHARNA_PLACARDS.map((p) => fillLine(p, fill));

  return (
    <DharnaBroadsheet
      roomId={view.id}
      stalledName={view.stalledName}
      waitingName={view.waitingName}
      part={view.part}
      initialStage={view.stage}
      notes={notes}
      placards={placards}
      availableCast={view.availableCast}
      footerLink={{ label: "Start your own half-book", href: "/" }}
    />
  );
}

export default function DharnaPage(props: Props) {
  return (
    <Suspense fallback={<div className="broadsheet-shell"><p className="btb-muted">Opening dharna…</p></div>}>
      <DharnaContent params={props.params} />
    </Suspense>
  );
}
