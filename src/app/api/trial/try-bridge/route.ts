import { NextResponse } from "next/server";
import {
  cloneTextToWav,
  mapSarvamError,
  transcribeChunk,
  translateCodemixToEnglish,
  translateEnglishToTelugu,
} from "@/lib/sarvam";

export const maxDuration = 60;

/**
 * Solo Trial Step 4 ("Now you try"):
 * Uses ref_audio directly (saves nothing, discards audio immediately after response).
 * - If speaker spoke any Indian language -> bridges to English in their cloned voice.
 * - If speaker spoke English -> bridges to Telugu in their cloned voice.
 */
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

  if (form.get("consent") !== "true") {
    return NextResponse.json({ error: "Voice consent is required before cloning." }, { status: 400 });
  }

  const audio = form.get("audio");
  if (!(audio instanceof File) || audio.size === 0) {
    return NextResponse.json({ error: "No mic recording received." }, { status: 400 });
  }
  if (audio.size > 10_000_000) {
    return NextResponse.json({ error: "Keep the sample under 15 seconds." }, { status: 400 });
  }

  try {
    const { transcript: originalText, languageCode } = await transcribeChunk(
      audio,
      audio.name || "try-bridge.wav",
      apiKey,
      "codemix",
    );

    if (!originalText) {
      return NextResponse.json(
        { error: "Didn't catch any speech — speak for a few seconds and try again." },
        { status: 400 },
      );
    }

    const spokeEnglish = languageCode.toLowerCase().startsWith("en");
    const targetLanguage: "en-IN" | "te-IN" = spokeEnglish ? "te-IN" : "en-IN";
    const translatedText = spokeEnglish
      ? await translateEnglishToTelugu(originalText, apiKey)
      : await translateCodemixToEnglish(originalText, apiKey);

    try {
      const refWav = new Uint8Array(await audio.arrayBuffer());
      const clonedWav = await cloneTextToWav({
        text: translatedText,
        languageCode: targetLanguage,
        apiKey,
        refWav,
      });

      return NextResponse.json({
        sourceLanguage: languageCode,
        targetLanguage,
        originalText,
        translatedText,
        audioBase64: Buffer.from(clonedWav).toString("base64"),
        audioMime: "audio/wav",
        bridgeFallback: false,
        deletedImmediately: true,
      });
    } catch {
      return NextResponse.json({
        sourceLanguage: languageCode,
        targetLanguage,
        originalText,
        translatedText,
        audioBase64: null,
        bridgeFallback: true,
        fallbackReason: "Voice cloning is busy right now — here is your translated line.",
        deletedImmediately: true,
      });
    }
  } catch (err) {
    console.error("POST /api/trial/try-bridge failed:", err);
    const mapped = mapSarvamError(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
