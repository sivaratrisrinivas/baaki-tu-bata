import { NextResponse } from "next/server";
import { cleanFillValue, getDharnaLine } from "@/lib/dharna";
import { generateDharnaAudio, readSavedDharnaAudio } from "@/lib/dharna-audio";
import { MAX_FRESH_CHARS, parseCharacter, parseStage, pickFallbackLine } from "@/lib/dharna-fresh";

export const maxDuration = 60;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const lineId = cleanFillValue(url.searchParams.get("lineId"), "", 32);
  const freshText = url.searchParams.get("text");

  if (freshText) {
    const stage = parseStage(url.searchParams.get("stage"));
    const partNum = Number(url.searchParams.get("part")) || 4;
    const speaker = parseCharacter(url.searchParams.get("character"), stage, partNum);
    const audio = await generateDharnaAudio({
      text: freshText.slice(0, MAX_FRESH_CHARS),
      speaker,
      lineId: lineId || pickFallbackLine(stage, speaker, partNum).id,
    });
    if (!audio) return NextResponse.json({ error: "Audio unavailable." }, { status: 404 });
    return new NextResponse(new Uint8Array(audio.buffer), {
      status: 200,
      headers: {
        "Content-Type": audio.contentType,
        "Cache-Control": "public, max-age=1800",
      },
    });
  }

  const line = getDharnaLine(lineId);
  if (!line) return NextResponse.json({ error: "Unknown dharna line." }, { status: 400 });

  const saved = readSavedDharnaAudio(line.id);
  if (saved) {
    return new NextResponse(new Uint8Array(saved), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=3600",
        "X-Dharna-Audio": "saved",
      },
    });
  }

  const audio = await generateDharnaAudio({ lineId: line.id });
  if (!audio) return NextResponse.json({ error: "Audio unavailable." }, { status: 404 });
  return new NextResponse(new Uint8Array(audio.buffer), {
    status: 200,
    headers: {
      "Content-Type": audio.contentType,
      "Cache-Control": "public, max-age=1800",
    },
  });
}

export async function POST(request: Request) {
  let body: { lineId?: unknown; text?: unknown; character?: unknown; stage?: unknown; part?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Send JSON." }, { status: 400 });
  }
  const lineId = cleanFillValue(body.lineId, "", 32);
  const text = typeof body.text === "string" ? body.text.slice(0, MAX_FRESH_CHARS) : undefined;
  const stage = parseStage(body.stage);
  const partNum = Number(body.part) || 4;
  const speaker = parseCharacter(body.character, stage, partNum);

  const audio = await generateDharnaAudio({
    lineId: lineId || pickFallbackLine(stage, speaker, partNum).id,
    text,
    speaker,
  });
  if (!audio) return NextResponse.json({ error: "Audio unavailable." }, { status: 404 });
  return new NextResponse(new Uint8Array(audio.buffer), {
    status: 200,
    headers: {
      "Content-Type": audio.contentType,
      "Cache-Control": "no-store",
    },
  });
}
