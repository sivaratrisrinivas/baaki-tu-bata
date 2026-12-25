import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getBeatById } from "@/lib/book";
import {
  cloneTextToWav,
  mapSarvamError,
  transcribeChunk,
  verifyProofReading,
} from "@/lib/sarvam";
import {
  getRoom,
  loadRoomMeta,
  saveRoomMeta,
  uploadAudio,
  verifyRoomToken,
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
  const challengeId = String(form.get("challengeId") || "");
  const audio = form.get("audio");

  if (!roomId || !token || !challengeId) {
    return NextResponse.json({ error: "Missing roomId, token, or challengeId." }, { status: 400 });
  }
  if (!(audio instanceof File) || audio.size === 0) {
    return NextResponse.json({ error: "Read the proof line aloud first." }, { status: 400 });
  }

  try {
    const room = await getRoom(roomId);
    if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });
    const me = verifyRoomToken(room, token);
    if (!me) return NextResponse.json({ error: "Invalid reader link." }, { status: 403 });

    const meta = await loadRoomMeta(room.id);
    const challenge = meta.activeChallenge;
    if (!challenge || challenge.id !== challengeId) {
      return NextResponse.json({ error: "No active challenge found." }, { status: 404 });
    }
    if (challenge.teller !== me) {
      return NextResponse.json({ error: "Only the teller can prove this challenge." }, { status: 403 });
    }
    if (!challenge.matchedBeatId) {
      return NextResponse.json({ error: "Challenge has no matched beat." }, { status: 400 });
    }

    const beat = getBeatById(challenge.partNumber, challenge.matchedBeatId);
    if (!beat) return NextResponse.json({ error: "Matched beat not found." }, { status: 404 });

    const tellerName = challenge.teller === "A" ? room.reader_a_name : room.reader_b_name;
    const isTeluguReader = challenge.teller === "B";

    // Transcribe in teller's own language (codemix/transcribe)
    const { transcript: spokenNative, languageCode } = await transcribeChunk(
      audio,
      audio.name || "proof.wav",
      apiKey,
      "codemix",
    );

    const expectedNative = isTeluguReader && beat.proofLine.te ? beat.proofLine.te : beat.proofLine.en;
    const checkNative = verifyProofReading(expectedNative, spokenNative);
    // Also check English fallback in case Reader B read in English ("Read in English" link)
    const checkEn = verifyProofReading(beat.proofLine.en, spokenNative);
    const proofReadMatches = checkNative.matched || checkEn.matched;

    const audioBuf = await audio.arrayBuffer();
    const proofAudioPath = `${room.id}/proof-${randomUUID()}.wav`;
    await uploadAudio(proofAudioPath, audioBuf, audio.type || "audio/wav");

    // If spoken in Telugu (non-English), bridge the proof line into English in teller's voice
    let proofBridgedAudioPath: string | null = null;
    const spokeEnglish = languageCode.toLowerCase().startsWith("en");
    if (!spokeEnglish && meta.voiceConsentB) {
      try {
        const bridged = await cloneTextToWav({
          text: beat.proofLine.en,
          languageCode: "en-IN",
          apiKey,
          voiceId: meta.voiceIdB,
          refWav: meta.voiceIdB ? null : new Uint8Array(audioBuf),
        });
        proofBridgedAudioPath = `${room.id}/proof-bridged-${randomUUID()}.wav`;
        await uploadAudio(proofBridgedAudioPath, bridged.slice().buffer, "audio/wav");
      } catch {
        proofBridgedAudioPath = null;
      }
    }

    // Safe verdict logic (brief Section 7)
    let verdict: "honest_film" | "honest_book" | "caught" | "decide";
    let verdictText: string;

    if (!proofReadMatches) {
      verdict = "decide";
      verdictText = "You two decide.";
    } else if (challenge.tellingMatchesBook === true) {
      if (beat.film && beat.filmConfirmed) {
        verdict = "honest_film";
        verdictText = `${tellerName} was honest. The film changed it.`;
      } else {
        verdict = "honest_book";
        verdictText = `${tellerName} was honest. That's what the book says.`;
      }
    } else if (challenge.tellingMatchesBook === false) {
      verdict = "caught";
      verdictText = "Caught! That's not in the book.";
    } else {
      verdict = "decide";
      verdictText = "You two decide.";
    }

    challenge.status = "resolved";
    challenge.proofAudioPath = proofAudioPath;
    challenge.proofBridgedAudioPath = proofBridgedAudioPath;
    challenge.proofCaption = beat.proofLine.en;
    challenge.verdict = verdict;
    challenge.verdictText = verdictText;

    meta.activeChallenge = null;
    meta.resolvedChallenges = [challenge, ...meta.resolvedChallenges.slice(0, 9)];
    await saveRoomMeta(room.id, meta);

    return NextResponse.json({
      challengeId: challenge.id,
      status: "resolved",
      verdict,
      verdictText,
      proofCaption: beat.proofLine.en,
      hasProofBridgedAudio: Boolean(proofBridgedAudioPath),
    });
  } catch (err) {
    console.error("POST /api/challenge/prove failed:", err);
    const mapped = mapSarvamError(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
