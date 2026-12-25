import { NextResponse } from "next/server";
import { getBeatById } from "@/lib/book";
import {
  mapSarvamError,
  matchChallengeBeat,
  transcribeChunk,
  verifyTellingMatchesBook,
} from "@/lib/sarvam";

export const maxDuration = 60;

// The saved Part 6 demo telling transcript (matches public/audio/trial/part6-en-cloned.wav)
const DEMO_TELLING_EN =
  "Dude listen, he comes back after 20 years. House is full of guys trying to marry his wife. He wiped them all out and sat right back down as king.";

export async function POST(request: Request) {
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "SARVAM_API_KEY is not set on the server." }, { status: 503 });
  }

  let accusationText = "";
  let isSample = false;

  const contentType = request.headers.get("content-type") || "";
  try {
    if (contentType.includes("application/json")) {
      const body = (await request.json()) as { sample?: boolean; text?: string };
      if (body.sample) {
        isSample = true;
        accusationText = "No! In the film he gives up the throne to Telemachus and leaves with Penelope!";
      } else if (typeof body.text === "string" && body.text.trim()) {
        accusationText = body.text.trim().slice(0, 300);
      }
    } else {
      const form = await request.formData();
      if (form.get("sample") === "true") {
        isSample = true;
        accusationText = "No! In the film he gives up the throne to Telemachus and leaves with Penelope!";
      } else {
        const audio = form.get("audio");
        if (!(audio instanceof File) || audio.size === 0) {
          return NextResponse.json({ error: "Record your challenge or tap the sample challenge." }, { status: 400 });
        }
        const res = await transcribeChunk(audio, audio.name || "trial-challenge.wav", apiKey, "translate");
        accusationText = res.transcript;
      }
    }

    if (!accusationText) {
      return NextResponse.json({ error: "Couldn't hear your challenge — try speaking closer or tap Sample challenge." }, { status: 400 });
    }

    // Real Sarvam Prism beat matching against Part 6 beats
    const match = await matchChallengeBeat({
      partNumber: 6,
      accusationEnglish: accusationText,
      apiKey,
    });

    if (match.unsure || !match.matchedBeat) {
      return NextResponse.json({
        isSample,
        accusationText,
        matchedBeatId: null,
        verdict: "decide",
        verdictText: "You two decide.",
        proofCaption: null,
        topScore: match.topScore,
      });
    }

    const beat = getBeatById(6, match.matchedBeat.id)!;
    const tellingCheck = await verifyTellingMatchesBook({
      beat,
      tellingEnglish: DEMO_TELLING_EN,
      apiKey,
    });

    let verdict: "honest_film" | "honest_book" | "caught" | "decide";
    let verdictText: string;

    if (tellingCheck.matches) {
      if (beat.film && beat.filmConfirmed) {
        verdict = "honest_film";
        verdictText = "He was honest. The film changed it.";
      } else {
        verdict = "honest_book";
        verdictText = "He was honest. That's what the book says.";
      }
    } else {
      verdict = "decide";
      verdictText = "You two decide.";
    }

    return NextResponse.json({
      isSample,
      accusationText,
      matchedBeatId: beat.id,
      verdict,
      verdictText,
      proofCaption: beat.proofLine.en,
      proofAudioUrl: "/audio/trial/part6-proof-en.wav",
      topScore: match.topScore,
      tellingMatchScore: tellingCheck.probability,
    });
  } catch (err) {
    console.error("POST /api/trial/challenge failed:", err);
    const mapped = mapSarvamError(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
