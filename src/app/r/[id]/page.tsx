import { Suspense } from "react";
import Link from "next/link";
import { getRoom, verifyRoomToken } from "@/lib/supabase";
import { buildRoomClientState } from "@/lib/room-view";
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
      <div className="stage-frame">
        <main className="stage-surface rag-paper book-surface">
          <div className="book-spine" aria-hidden="true" />
          <div className="book-edges" aria-hidden="true" />
          <section className="book-page">
            <header className="book-runhead">
              <span>Baaki Tu Bata</span>
              <span>Room</span>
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
        <div className="stage-frame">
          <main className="stage-surface rag-paper book-surface">
            <div className="book-spine" aria-hidden="true" />
            <div className="book-edges" aria-hidden="true" />
            <section className="book-page">
              <p className="folio-note">Opening…</p>
            </section>
          </main>
        </div>
      }
    >
      <RoomContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
