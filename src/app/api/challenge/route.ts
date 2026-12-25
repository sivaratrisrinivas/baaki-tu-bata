import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getBeatById, readerForPart } from "@/lib/book";
import {
  mapSarvamError,
  matchChallengeBeat,
  transcribeChunk,
  verifyTellingMatchesBook,
} from "@/lib/sarvam";
import {
  getRoom,
  getTelling,
  loadRoomMeta,
  saveRoomMeta,
  uploadAudio,
  verifyRoomToken,
  type RoomChallenge,
} from "@/lib/supabase";

export const maxDuration = 60;

export async function POST(request: Request) {
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "SARVAM_API_KEY is not set on the server." }, { status: 503 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Send multipart form data." }, { status: 400 });
  }

  const roomId = String(form.get("roomId") || "");
  const token = String(form.get("token") || "");
  const tellingId = String(form.get("tellingId") || "");
  const audio = form.get("audio");

  if (!roomId || !token || !tellingId) {
    return NextResponse.json({ error: "Missing roomId, token, or tellingId." }, { status: 400 });
  }
  if (!(audio instanceof File) || audio.size === 0) {
    return NextResponse.json({ error: "Record your challenge first (up to 15 seconds)." }, { status: 400 });
  }

  try {
    const room = await getRoom(roomId);
    if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });
    const me = verifyRoomToken(room, token);
    if (!me) return NextResponse.json({ error: "Invalid reader link." }, { status: 403 });

    const telling = await getTelling(room.id, tellingId);
    if (!telling) return NextResponse.json({ error: "Telling not found." }, { status: 404 });

    const teller = readerForPart(telling.part_number);
    const tellerName = teller === "A" ? room.reader_a_name : room.reader_b_name;

    // 1. Transcribe spoken accusation in English (translate mode handles any language)
    const { transcript: accusationText } = await transcribeChunk(
      audio,
      audio.name || "challenge.wav",
      apiKey,
      "translate",
    );

    if (!accusationText) {
      return NextResponse.json(
        { error: "Didn't catch your challenge. Hold the button and say what sounds wrong." },
        { status: 400 },
      );
    }

    // Store accusation audio privately so both friends can replay if unsure
    const accusationAudioPath = `${room.id}/challenge-${randomUUID()}.wav`;
    await uploadAudio(accusationAudioPath, await audio.arrayBuffer(), audio.type || "audio/wav");

    // 2. Match accusation to a stored beat with Prism (> 0.7 and clearly ahead of #2)
    const match = await matchChallengeBeat({
      partNumber: telling.part_number,
      accusationEnglish: accusationText,
      apiKey,
    });

    const meta = await loadRoomMeta(room.id);
    const challengeId = randomUUID();

    if (match.unsure || !match.matchedBeat) {
      // Safe invariant: never wrongly call an honest friend a liar.
      const resolved: RoomChallenge = {
        id: challengeId,
        partNumber: telling.part_number,
        tellingId: telling.id,
        challenger: me,
        teller,
        accusationText,
        accusationAudioPath,
        matchedBeatId: null,
        tellingMatchesBook: null,
        status: "resolved",
        proofAudioPath: null,
        proofBridgedAudioPath: null,
        proofCaption: null,
        verdict: "decide",
        verdictText: "You two decide.",
        createdAt: new Date().toISOString(),
      };
      meta.activeChallenge = null;
      meta.resolvedChallenges = [resolved, ...meta.resolvedChallenges.slice(0, 9)];
      await saveRoomMeta(room.id, meta);

      return NextResponse.json({
        challengeId,
        status: "resolved",
        verdict: "decide",
        verdictText: "You two decide.",
        accusationText,
        matchedBeatId: null,
        message: "Not sure which moment you meant — listen to both clips and decide together.",
      });
    }

    // 3. Check whether teller's telling matches the book's version of that beat
    const beat = getBeatById(telling.part_number, match.matchedBeat.id)!;
    const tellingCheck = await verifyTellingMatchesBook({
      beat,
      tellingEnglish: telling.transcript,
      apiKey,
    });

    const pending: RoomChallenge = {
      id: challengeId,
      partNumber: telling.part_number,
      tellingId: telling.id,
      challenger: me,
      teller,
      accusationText,
      accusationAudioPath,
      matchedBeatId: beat.id,
      tellingMatchesBook: tellingCheck.matches,
      status: "awaiting_proof",
      proofAudioPath: null,
      proofBridgedAudioPath: null,
      proofCaption: null,
      verdict: null,
      verdictText: null,
      createdAt: new Date().toISOString(),
    };
    meta.activeChallenge = pending;
    await saveRoomMeta(room.id, meta);

    return NextResponse.json({
      challengeId,
      status: "awaiting_proof",
      accusationText,
      matchedBeatId: beat.id,
      message: `Challenge sent. ${tellerName} has to prove it.`,
    });
  } catch (err) {
    console.error("POST /api/challenge failed:", err);
    const mapped = mapSarvamError(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
