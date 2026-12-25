import { NextResponse } from "next/server";
import { deleteSavedVoice } from "@/lib/sarvam";
import {
  deleteRoomAudio,
  getRoom,
  loadRoomMeta,
  saveRoomMeta,
  verifyRoomToken,
} from "@/lib/supabase";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  let body: { token?: string; consent?: boolean };
  try {
    body = (await request.json()) as { token?: string; consent?: boolean };
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  try {
    const room = await getRoom(id);
    if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });
    const me = verifyRoomToken(room, body.token);
    if (!me) return NextResponse.json({ error: "Invalid reader link." }, { status: 403 });

    const meta = await loadRoomMeta(room.id);
    if (me === "B") {
      meta.voiceConsentB = Boolean(body.consent);
      await saveRoomMeta(room.id, meta);
    }
    return NextResponse.json({ ok: true, voiceConsentB: meta.voiceConsentB });
  } catch (err) {
    console.error("POST /api/rooms/[id]/voice failed:", err);
    return NextResponse.json({ error: "Could not save consent." }, { status: 503 });
  }
}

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
    console.error("DELETE /api/rooms/[id]/voice failed:", err);
    return NextResponse.json({ error: "Could not delete voice and audio." }, { status: 503 });
  }
}
