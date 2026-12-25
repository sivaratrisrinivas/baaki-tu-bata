import { Suspense } from "react";
import Link from "next/link";
import { getRoom, verifyRoomToken } from "@/lib/supabase";
import { buildRoomClientState } from "@/lib/room-view";
import { RoomClient } from "@/components/RoomClient";
import { Ambient } from "@/components/HomeLanding";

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
      <div className="lg-canvas">
        <Ambient />
        <main className="lg-col lg-center">
          <h1 className="lg-title">Link not valid.</h1>
          <Link className="lg-cta" href="/">
            Open Part I
          </Link>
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
        <div className="lg-canvas">
          <Ambient />
        </div>
      }
    >
      <RoomContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
