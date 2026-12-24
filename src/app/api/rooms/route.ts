import { NextResponse } from "next/server";
import { createRoom } from "@/lib/supabase";

function cleanName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/\s+/g, " ").trim().slice(0, 40);
}

export async function POST(request: Request) {
  let body: { readerAName?: unknown; readerBName?: unknown };
  try {
    body = (await request.json()) as { readerAName?: unknown; readerBName?: unknown };
  } catch {
    return NextResponse.json({ error: "Send JSON with readerAName and readerBName." }, { status: 400 });
  }

  const readerAName = cleanName(body.readerAName);
  const readerBName = cleanName(body.readerBName);
  if (!readerAName || !readerBName) {
    return NextResponse.json({ error: "Enter both names to start." }, { status: 400 });
  }

  try {
    const room = await createRoom({ readerAName, readerBName });
    return NextResponse.json(
      {
        id: room.id,
        readerAName: room.reader_a_name,
        readerBName: room.reader_b_name,
        linkA: `/r/${room.id}?k=${encodeURIComponent(room.token_a)}`,
        linkB: `/r/${room.id}?k=${encodeURIComponent(room.token_b)}`,
      },
      { status: 201 },
    );
  } catch (err) {
    console.error("createRoom failed:", err);
    return NextResponse.json({ error: "Could not create the room right now." }, { status: 503 });
  }
}
