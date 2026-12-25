import { Suspense } from "react";
import Link from "next/link";
import { getRoom, verifyRoomToken } from "@/lib/supabase";
import { buildRoomClientState } from "@/lib/room-view";
import { RoomClient } from "@/components/RoomClient";
import { Logo } from "@/components/Logo";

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
      <div className="lp-desk">
        <main className="lp-page">
          <header className="lp-runhead">
            <Link href="/" style={{ textDecoration: "none" }}>
              <Logo />
            </Link>
            <span className="lp-folio-num">Room</span>
          </header>
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              gap: 18,
            }}
          >
            <h1 className="lp-heading">Link not valid.</h1>
            <Link className="lp-btn-vermilion" href="/">
              Open Part I
            </Link>
          </div>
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
        <div className="lp-desk">
          <main className="lp-page">
            <p className="lp-italic-note" style={{ marginTop: 24 }}>
              Opening the book…
            </p>
          </main>
        </div>
      }
    >
      <RoomContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
