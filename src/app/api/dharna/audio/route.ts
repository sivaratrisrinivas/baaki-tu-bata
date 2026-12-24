import { NextResponse } from "next/server";
import {
  FALLBACK_FILL,
  cleanFillValue,
  fillFromPublic,
  fillLine,
  getDharnaLine,
  publicDharnaFromRoom,
  type DharnaFill,
} from "@/lib/dharna";
import { fallbackDharnaAudio, synthesizeDharnaLine } from "@/lib/dharna-audio";
import { getRoom } from "@/lib/supabase";

type CacheEntry = { bytes: Buffer; contentType: string; source: "live" | "fallback"; at: number };
const cache = new Map<string, CacheEntry>();
const CACHE_MS = 1000 * 60 * 60 * 6;

function cacheKey(lineId: string, fill: DharnaFill) {
  return `${lineId}|${fill.name}|${fill.part}|${fill.friend}`;
}

async function resolveFill(input: {
  roomId?: unknown;
  name?: unknown;
  part?: unknown;
  friend?: unknown;
}): Promise<DharnaFill> {
  const roomId = typeof input.roomId === "string" ? input.roomId.trim() : "";
  if (roomId) {
    try {
      const room = await getRoom(roomId);
      if (room) return fillFromPublic(publicDharnaFromRoom(room));
    } catch {
      // Fall through to explicit names or the saved generic fill.
    }
  }
  const partRaw = cleanFillValue(input.part, FALLBACK_FILL.part, 2);
  const partNum = Number(partRaw);
  const part = Number.isInteger(partNum) && partNum >= 1 && partNum <= 6 ? String(partNum) : FALLBACK_FILL.part;
  return {
    name: cleanFillValue(input.name, FALLBACK_FILL.name, 24),
    part,
    friend: cleanFillValue(input.friend, FALLBACK_FILL.friend, 24),
  };
}

async function audioResponse(lineId: string, fill: DharnaFill) {
  const line = getDharnaLine(lineId);
  if (!line) {
    return NextResponse.json({ error: "Unknown dharna line." }, { status: 400 });
  }

  const key = cacheKey(line.id, fill);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) {
    return new NextResponse(new Uint8Array(hit.bytes), {
      status: 200,
      headers: {
        "Content-Type": hit.contentType,
        "Content-Length": String(hit.bytes.length),
        "Cache-Control": "public, max-age=3600",
        "X-Dharna-Audio": hit.source,
      },
    });
  }

  const text = fillLine(line.text, fill);
  try {
    const live = await synthesizeDharnaLine(line, text);
    if (live.bytes.length < 1000) throw new Error("short audio");
    cache.set(key, { ...live, source: "live", at: Date.now() });
    return new NextResponse(new Uint8Array(live.bytes), {
      status: 200,
      headers: {
        "Content-Type": live.contentType,
        "Content-Length": String(live.bytes.length),
        "Cache-Control": "public, max-age=3600",
        "X-Dharna-Audio": "live",
      },
    });
  } catch (err) {
    console.error("dharna live audio failed, using saved clip", err instanceof Error ? err.message : "error");
    const bytes = await fallbackDharnaAudio(line.id);
    cache.set(key, { bytes, contentType: "audio/mpeg", source: "fallback", at: Date.now() });
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Length": String(bytes.length),
        "Cache-Control": "public, max-age=300",
        "X-Dharna-Audio": "fallback",
      },
    });
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const lineId = cleanFillValue(url.searchParams.get("lineId"), "", 4);
  const fill = await resolveFill({
    roomId: url.searchParams.get("roomId") ?? undefined,
    name: url.searchParams.get("name") ?? undefined,
    part: url.searchParams.get("part") ?? undefined,
    friend: url.searchParams.get("friend") ?? undefined,
  });
  return audioResponse(lineId, fill);
}

export async function POST(request: Request) {
  let body: { lineId?: unknown; roomId?: unknown; name?: unknown; part?: unknown; friend?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Send JSON with lineId." }, { status: 400 });
  }
  const lineId = cleanFillValue(body.lineId, "", 4);
  const fill = await resolveFill(body);
  return audioResponse(lineId, fill);
}
