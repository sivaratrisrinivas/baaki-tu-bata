import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { readerForPart } from "@/lib/book";
import {
  MAX_CHUNKS,
  MAX_CHUNK_BYTES,
  MAX_PLAYBACK_BYTES,
  extensionFor,
  mapSarvamError,
  safeAudioType,
  transcribeAndScore,
} from "@/lib/sarvam";
import {
  deleteRoomAudio,
  getRoom,
  insertTelling,
  listTellings,
  updateRoom,
  uploadAudio,
  verifyRoomToken,
} from "@/lib/supabase";

export const maxDuration = 60;

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) {
    return jsonError("SARVAM_API_KEY is not set on the server.", 503);
  }

  const { id } = await context.params;
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError("Send the recording as multipart form data.", 400);
  }

  const tokenRaw = form.get("token");
  const token = typeof tokenRaw === "string" ? tokenRaw : null;

  let room = null;
  try {
    room = await getRoom(id);
  } catch {
    return jsonError("Could not reach the room store. Try again.", 503);
  }
  if (!room) return jsonError("Room not found.", 404);
  const me = verifyRoomToken(room, token);
  if (!me) return jsonError("Invalid reader link.", 403);

  const isMyTurn = room.phase !== "finished" && readerForPart(room.current_part) === me;
  if (!isMyTurn || room.phase !== "telling") {
    return jsonError("It is not your telling turn right now.", 409);
  }

  const previousRaw = form.get("previousTranscript");
  const previousTranscript = typeof previousRaw === "string" ? previousRaw : "";

  const files = [...form.getAll("chunks"), ...form.getAll("audio")].filter(
    (item): item is File => item instanceof File && item.size > 0,
  );
  if (files.length === 0) {
    return jsonError("No recording was received. Record again.", 400);
  }
  if (files.length > MAX_CHUNKS) {
    return jsonError("That recording is too long. Keep it under 2 minutes.", 400);
  }
  if (files.some((f) => f.size > MAX_CHUNK_BYTES)) {
    return jsonError("One audio piece is too large to check.", 400);
  }

  const playbackRaw = form.get("playback");
  const playbackFile =
    playbackRaw instanceof File && playbackRaw.size > 0 && playbackRaw.size <= MAX_PLAYBACK_BYTES
      ? playbackRaw
      : files[0];

  try {
    const outcome = await transcribeAndScore({
      partNumber: room.current_part,
      files,
      previousTranscript,
      apiKey,
    });

    const existing = await listTellings(room.id, room.current_part);
    if (outcome.empty) {
      return NextResponse.json({
        ...outcome,
        finished: false,
        nextPart: null,
        attemptNumber: existing.length,
        nudge: "Didn't catch any voice — try speaking a bit closer.",
      });
    }
    const attemptNumber = existing.length + 1;

    // Upload playback audio to private Supabase Storage unless this is the final part unlocking (finished deletes all audio).
    const isFinalUnlock = outcome.unlocked && room.current_part === 6;
    let audioPath: string | null = null;
    let audioMime: string | null = null;

    if (!isFinalUnlock && playbackFile) {
      const ext = extensionFor(playbackFile.type, playbackFile.name);
      audioMime = safeAudioType(playbackFile.type, playbackFile.name || `telling.${ext}`);
      audioPath = `${room.id}/part-${room.current_part}-${randomUUID()}.${ext}`;
      await uploadAudio(audioPath, await playbackFile.arrayBuffer(), audioMime);
    }

    await insertTelling({
      room_id: room.id,
      part_number: room.current_part,
      reader: me,
      attempt_number: attemptNumber,
      audio_path: audioPath,
      audio_mime: audioMime,
      transcript: outcome.transcript,
      scores_json: outcome.beats,
      passed_count: outcome.passed,
      unlocked: outcome.unlocked,
    });

    let finished = false;
    let nextPart: number | null = null;

    if (outcome.unlocked) {
      if (room.current_part < 6) {
        nextPart = room.current_part + 1;
        await updateRoom(room.id, {
          current_part: nextPart,
          phase: "listening",
        });
      } else {
        finished = true;
        await updateRoom(room.id, { phase: "finished" });
        await deleteRoomAudio(room.id);
      }
    } else {
      await updateRoom(room.id, {});
    }

    return NextResponse.json({
      ...outcome,
      attemptNumber,
      finished,
      nextPart,
    });
  } catch (err) {
    console.error("POST /api/rooms/[id]/tell failed:", err);
    const mapped = mapSarvamError(err);
    return jsonError(mapped.message, mapped.status);
  }
}
