import { NextResponse } from "next/server";
import { getRoom, verifyRoomToken } from "@/lib/supabase";
import { buildRoomClientState } from "@/lib/room-view";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const url = new URL(request.url);
  const token = url.searchParams.get("k");

  try {
    const room = await getRoom(id);
    if (!room) {
      return NextResponse.json({ error: "Room not found." }, { status: 404 });
    }
    const me = verifyRoomToken(room, token);
    if (!me) {
      return NextResponse.json({ error: "Invalid reader link." }, { status: 403 });
    }
    const state = await buildRoomClientState(room, me);
    return NextResponse.json(state, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    console.error("GET /api/rooms/[id] failed:", err);
    return NextResponse.json({ error: "Could not load room." }, { status: 503 });
  }
}
