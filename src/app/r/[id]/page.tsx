import { Suspense } from "react";
import Link from "next/link";
import { getRoom, verifyRoomToken } from "@/lib/supabase";
import { buildRoomClientState } from "@/lib/room-view";
import { Logo } from "@/components/Logo";
import { RoomClient } from "@/components/RoomClient";

async function RoomContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ k?: string | string[] }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const token = typeof sp.k === "string" ? sp.k : null;

  const room = await getRoom(id).catch(() => null);
  const me = room ? verifyRoomToken(room, token) : null;

  if (!room || !me || !token) {
    return (
      <main className="home-shell">
        <header className="mast">
          <Logo />
          <p className="tagline">One book, two friends, half each.</p>
        </header>
        <section className="card-stage">
          <p className="part-label">Private link required</p>
          <h1 className="stage-heading">This reading link is not valid.</h1>
          <p className="stage-copy">
            Ask your friend for your private Baaki Tu Bata link, or start a new reading together.
          </p>
          <div className="action-stack">
            <Link className="primary action-link" href="/">
              Start a new reading
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const initialState = await buildRoomClientState(room, me);
  return <RoomClient initialState={initialState} token={token} />;
}

export default function RoomPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ k?: string | string[] }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="home-shell">
          <header className="mast compact">
            <Logo />
          </header>
          <section className="card-stage">
            <p className="stage-copy">Opening your half…</p>
          </section>
        </main>
      }
    >
      <RoomContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
