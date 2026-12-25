import { NextResponse } from "next/server";
import {
  cloneTextToWav,
  mapSarvamError,
  transcribeChunk,
  translateCodemixToEnglish,
} from "@/lib/sarvam";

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
    return NextResponse.json({ error: "Send multipart form data with audio." }, { status: 400 });
  }

  if (form.get("consent") !== "true") {
    return NextResponse.json({ error: "Explicit voice consent is required." }, { status: 400 });
  }

  const audio = form.get("audio");
  if (!(audio instanceof File) || audio.size === 0) {
    return NextResponse.json({ error: "No mic recording received." }, { status: 400 });
  }
  if (audio.size > 12_000_000) {
    return NextResponse.json({ error: "Recording is too large." }, { status: 400 });
  }

  try {
    const { transcript: codemix, languageCode } = await transcribeChunk(
      audio,
      audio.name || "recording.wav",
      apiKey,
      "codemix",
    );

    if (!codemix) {
      return NextResponse.json({ error: "Could not hear any speech. Try again closer to the mic." }, { status: 400 });
    }

    const isEnglish = languageCode.toLowerCase().startsWith("en");
    if (isEnglish) {
      return NextResponse.json({
        needsBridge: false,
        sourceLanguage: languageCode,
        codemix,
        englishText: codemix,
        audioBase64: null,
        bridgeFallback: false,
      });
    }

    const englishText = await translateCodemixToEnglish(codemix, apiKey);
    try {
      const refWav = new Uint8Array(await audio.arrayBuffer());
      const wav = await cloneTextToWav({
        text: englishText,
        languageCode: "en-IN",
        apiKey,
        refWav,
      });
      return NextResponse.json({
        needsBridge: true,
        sourceLanguage: languageCode,
        codemix,
        englishText,
        audioBase64: Buffer.from(wav).toString("base64"),
        audioMime: "audio/wav",
        bridgeFallback: false,
      });
    } catch {
      return NextResponse.json({
        needsBridge: true,
        sourceLanguage: languageCode,
        codemix,
        englishText,
        audioBase64: null,
        bridgeFallback: true,
        fallbackReason: "Voice bridge failed — play the original recording with English captions.",
      });
    }
  } catch (err) {
    console.error("POST /api/bridge failed:", err);
    const mapped = mapSarvamError(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
