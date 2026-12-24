import { NextResponse } from "next/server";
import { downloadAudio, getRoom, getTelling, verifyRoomToken } from "@/lib/supabase";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; tellingId: string }> },
) {
  const { id, tellingId } = await context.params;
  const url = new URL(request.url);
  const token = url.searchParams.get("k");

  try {
    const room = await getRoom(id);
    if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });
    const me = verifyRoomToken(room, token);
    if (!me) return NextResponse.json({ error: "Invalid reader link." }, { status: 403 });

    const telling = await getTelling(room.id, tellingId);
    if (!telling || !telling.audio_path) {
      return NextResponse.json({ error: "Audio not found or already deleted." }, { status: 404 });
    }

    const file = await downloadAudio(telling.audio_path);
    if (!file) {
      return NextResponse.json({ error: "Audio file not found." }, { status: 404 });
    }

    return new NextResponse(file.bytes, {
      status: 200,
      headers: {
        "Content-Type": telling.audio_mime || file.contentType,
        "Cache-Control": "private, no-store",
        "Accept-Ranges": "bytes",
      },
    });
  } catch (err) {
    console.error("GET /api/rooms/[id]/audio/[tellingId] failed:", err);
    return NextResponse.json({ error: "Could not load audio." }, { status: 503 });
  }
}
