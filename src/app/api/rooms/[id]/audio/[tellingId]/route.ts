import { NextResponse } from "next/server";
import {
  downloadAudio,
  getRoom,
  getTelling,
  loadRoomMeta,
  verifyRoomToken,
} from "@/lib/supabase";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; tellingId: string }> },
) {
  const { id, tellingId } = await context.params;
  const url = new URL(request.url);
  const token = url.searchParams.get("k");
  const variant = url.searchParams.get("variant") || "original";
  const challengeId = url.searchParams.get("challengeId");

  try {
    const room = await getRoom(id);
    if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });
    const me = verifyRoomToken(room, token);
    if (!me) return NextResponse.json({ error: "Invalid reader link." }, { status: 403 });

    const meta = await loadRoomMeta(room.id);

    // Challenge audio streaming (accusation, proof, proofBridged)
    if (challengeId) {
      const challenge =
        (meta.activeChallenge?.id === challengeId ? meta.activeChallenge : null) ??
        meta.resolvedChallenges.find((c) => c.id === challengeId) ??
        null;
      if (!challenge) return NextResponse.json({ error: "Challenge not found." }, { status: 404 });
      const path =
        variant === "proofBridged"
          ? challenge.proofBridgedAudioPath
          : variant === "proof"
            ? challenge.proofAudioPath
            : challenge.accusationAudioPath;
      if (!path) return NextResponse.json({ error: "Audio not found." }, { status: 404 });
      const file = await downloadAudio(path);
      if (!file) return NextResponse.json({ error: "Audio file not found." }, { status: 404 });
      return new NextResponse(file.bytes, {
        status: 200,
        headers: {
          "Content-Type": file.contentType || "audio/wav",
          "Cache-Control": "private, no-store",
          "Accept-Ranges": "bytes",
        },
      });
    }

    const telling = await getTelling(room.id, tellingId);
    if (!telling) {
      return NextResponse.json({ error: "Audio not found or already deleted." }, { status: 404 });
    }

    const bridgedPath = meta.tellings[telling.id]?.bridgedAudioPath;
    const chosenPath =
      variant === "bridged" && bridgedPath ? bridgedPath : telling.audio_path;

    if (!chosenPath) {
      return NextResponse.json({ error: "Audio not found or already deleted." }, { status: 404 });
    }

    const file = await downloadAudio(chosenPath);
    if (!file) {
      return NextResponse.json({ error: "Audio file not found." }, { status: 404 });
    }

    return new NextResponse(file.bytes, {
      status: 200,
      headers: {
        "Content-Type": variant === "bridged" && bridgedPath ? "audio/wav" : telling.audio_mime || file.contentType,
        "Cache-Control": "private, no-store",
        "Accept-Ranges": "bytes",
      },
    });
  } catch (err) {
    console.error("GET /api/rooms/[id]/audio/[tellingId] failed:", err);
    return NextResponse.json({ error: "Could not load audio." }, { status: 503 });
  }
}
