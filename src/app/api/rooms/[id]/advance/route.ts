import { NextResponse } from "next/server";
import { readerForPart } from "@/lib/book";
import { getRoom, updateRoom, verifyRoomToken } from "@/lib/supabase";
import { buildRoomClientState } from "@/lib/room-view";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  let body: { token?: unknown; action?: unknown };
  try {
    body = (await request.json()) as { token?: unknown; action?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const token = typeof body.token === "string" ? body.token : null;
  const action = body.action;

  try {
    const room = await getRoom(id);
    if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });
    const me = verifyRoomToken(room, token);
    if (!me) return NextResponse.json({ error: "Invalid reader link." }, { status: 403 });

    const isMyTurn = room.phase !== "finished" && readerForPart(room.current_part) === me;
    if (!isMyTurn) {
      return NextResponse.json({ error: "It is not your turn right now." }, { status: 409 });
    }

    let updated = room;
    if (action === "start_telling") {
      if (room.phase !== "reading") {
        return NextResponse.json({ error: "Not in reading phase." }, { status: 409 });
      }
      updated = await updateRoom(room.id, { phase: "telling" });
    } else if (action === "start_reading") {
      if (room.phase !== "listening") {
        return NextResponse.json({ error: "Not in listening phase." }, { status: 409 });
      }
      updated = await updateRoom(room.id, { phase: "reading" });
    } else {
      return NextResponse.json({ error: "Unknown action." }, { status: 400 });
    }

    const state = await buildRoomClientState(updated, me);
    return NextResponse.json(state);
  } catch (err) {
    console.error("POST /api/rooms/[id]/advance failed:", err);
    return NextResponse.json({ error: "Could not update room." }, { status: 503 });
  }
}
