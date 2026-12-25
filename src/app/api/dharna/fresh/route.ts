import { NextResponse } from "next/server";
import {
  freshDharnaLine,
  parseCharacter,
  parseStage,
  resolveFreshFill,
} from "@/lib/dharna-fresh";

export const maxDuration = 60;

export async function POST(request: Request) {
  let body: {
    roomId?: unknown;
    stage?: unknown;
    character?: unknown;
    name?: unknown;
    part?: unknown;
    friend?: unknown;
  } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    body = {};
  }

  const stage = parseStage(body.stage);
  const speaker = parseCharacter(body.character, stage);
  const fill = await resolveFreshFill(body);
  const result = await freshDharnaLine({ stage, speaker, fill });
  return NextResponse.json(result, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
