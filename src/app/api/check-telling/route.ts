import { NextResponse } from "next/server";
import {
  MAX_CHUNKS,
  MAX_CHUNK_BYTES,
  mapSarvamError,
  transcribeAndScore,
} from "@/lib/sarvam";

export const maxDuration = 60;

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) {
    return jsonError(
      "The check is not available yet. SARVAM_API_KEY is not set on the server.",
      503,
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError("Send the recording as multipart form data.", 400);
  }

  const partRaw = form.get("partNumber");
  const partNumber = partRaw == null || partRaw === "" ? 1 : Number(partRaw);
  if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > 6) {
    return jsonError("Invalid part number.", 400);
  }

  const previousRaw = form.get("previousTranscript");
  const previousTranscript = typeof previousRaw === "string" ? previousRaw : "";

  const files = [...form.getAll("chunks"), ...form.getAll("audio")].filter(
    (item): item is File => item instanceof File && item.size > 0,
  );
  if (files.length === 0) {
    return jsonError("No recording was received. Record again, or use the sample telling.", 400);
  }
  if (files.length > MAX_CHUNKS) {
    return jsonError("That recording is too long. Keep it under 2 minutes.", 400);
  }
  if (files.some((f) => f.size > MAX_CHUNK_BYTES)) {
    return jsonError("One audio piece is too large to check.", 400);
  }

  try {
    const outcome = await transcribeAndScore({
      partNumber,
      files,
      previousTranscript,
      apiKey,
    });
    return NextResponse.json(outcome);
  } catch (err) {
    const mapped = mapSarvamError(err);
    return jsonError(mapped.message, mapped.status);
  }
}
