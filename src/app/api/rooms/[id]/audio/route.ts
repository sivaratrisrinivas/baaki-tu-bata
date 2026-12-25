import { NextResponse } from "next/server";
import { deleteSavedVoice } from "@/lib/sarvam";
import { deleteRoomAudio, getRoom, verifyRoomToken } from "@/lib/supabase";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const url = new URL(request.url);
  const token = url.searchParams.get("k");
  const apiKey = process.env.SARVAM_API_KEY;

  try {
    const room = await getRoom(id);
    if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });
    const me = verifyRoomToken(room, token);
    if (!me) return NextResponse.json({ error: "Invalid reader link." }, { status: 403 });

    const { deletedCount, voiceId } = await deleteRoomAudio(room.id);
    if (voiceId && apiKey) {
      await deleteSavedVoice(voiceId, apiKey);
    }
    return NextResponse.json({ ok: true, deletedCount, deletedVoice: Boolean(voiceId) });
  } catch (err) {
    console.error("DELETE /api/rooms/[id]/audio failed:", err);
    return NextResponse.json({ error: "Could not delete audio." }, { status: 503 });
  }
}
