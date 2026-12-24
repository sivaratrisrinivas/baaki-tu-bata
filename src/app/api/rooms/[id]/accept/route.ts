import { NextResponse } from "next/server";
import { readerForPart } from "@/lib/book";
import {
  deleteRoomAudio,
  getRoom,
  listTellings,
  markTellingAccepted,
  updateRoom,
  verifyRoomToken,
} from "@/lib/supabase";
import { buildRoomClientState } from "@/lib/room-view";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  let body: { token?: unknown };
  try {
    body = (await request.json()) as { token?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const token = typeof body.token === "string" ? body.token : null;

  try {
    const room = await getRoom(id);
    if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });
    const me = verifyRoomToken(room, token);
    if (!me) return NextResponse.json({ error: "Invalid reader link." }, { status: 403 });

    const activeReader = readerForPart(room.current_part);
    if (room.phase !== "telling" || activeReader === me) {
      return NextResponse.json(
        { error: "You can only accept your friend's telling while waiting on them." },
        { status: 409 },
      );
    }

    const attempts = await listTellings(room.id, room.current_part);
    const failed = attempts.filter((t) => !t.unlocked);
    if (failed.length < 3 || !failed[0]) {
      return NextResponse.json(
        { error: "Accepting anyway unlocks after 3 tries." },
        { status: 409 },
      );
    }

    await markTellingAccepted(failed[0].id);

    let updated = room;
    if (room.current_part < 6) {
      updated = await updateRoom(room.id, {
        current_part: room.current_part + 1,
        phase: "listening",
      });
    } else {
      updated = await updateRoom(room.id, { phase: "finished" });
      await deleteRoomAudio(room.id);
    }

    const state = await buildRoomClientState(updated, me);
    return NextResponse.json(state);
  } catch (err) {
    console.error("POST /api/rooms/[id]/accept failed:", err);
    return NextResponse.json({ error: "Could not accept telling." }, { status: 503 });
  }
}
