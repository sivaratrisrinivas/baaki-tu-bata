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
        <main className="shoji-shell">
          <header className="mast compact">
            <Logo />
          </header>
          <section className="shoji-stage centered">
            <p className="stage-copy">Opening…</p>
          </section>
        </main>
      }
    >
      <RoomContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
