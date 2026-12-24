import { randomBytes, timingSafeEqual } from "node:crypto";
import type { ReaderRole } from "./book";

export type RoomPhase = "reading" | "telling" | "listening" | "finished";

export type RoomRow = {
  id: string;
  book_id: string;
  reader_a_name: string;
  reader_b_name: string;
  token_a: string;
  token_b: string;
  current_part: number;
  phase: RoomPhase;
  last_activity_at: string;
  created_at: string;
};

export type TellingRow = {
  id: string;
  room_id: string;
  part_number: number;
  reader: ReaderRole;
  attempt_number: number;
  audio_path: string | null;
  audio_mime: string | null;
  transcript: string;
  scores_json: { id: string; probability: number; passed: boolean }[];
  passed_count: number;
  unlocked: boolean;
  accepted_by_friend: boolean;
  created_at: string;
};

const BUCKET = "btb-tellings";

function config() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  const secret = process.env.BTB_SERVER_SECRET;
  if (!url || !key || !secret) {
    throw new Error("Supabase server configuration is missing");
  }
  return { url: url.replace(/\/$/, ""), key, secret };
}

function baseHeaders(extra?: Record<string, string>): Record<string, string> {
  const { key, secret } = config();
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "x-btb-server-secret": secret,
    ...extra,
  };
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

export function verifyRoomToken(room: RoomRow, token: string | null | undefined): ReaderRole | null {
  if (!token || typeof token !== "string") return null;
  if (safeEqual(token, room.token_a)) return "A";
  if (safeEqual(token, room.token_b)) return "B";
  return null;
}

export function generateRoomId(): string {
  return randomBytes(6).toString("base64url").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || randomBytes(4).toString("hex");
}

export function generateToken(): string {
  return randomBytes(24).toString("base64url");
}

export async function createRoom(input: { readerAName: string; readerBName: string }): Promise<RoomRow> {
  const { url } = config();
  const row = {
    id: generateRoomId(),
    book_id: "speckled-band",
    reader_a_name: input.readerAName,
    reader_b_name: input.readerBName,
    token_a: generateToken(),
    token_b: generateToken(),
    current_part: 1,
    phase: "reading" as RoomPhase,
  };
  const res = await fetch(`${url}/rest/v1/btb_rooms`, {
    method: "POST",
    headers: baseHeaders({
      "Content-Type": "application/json",
      Prefer: "return=representation",
    }),
    body: JSON.stringify(row),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Supabase createRoom HTTP ${res.status}: ${await res.text()}`);
  }
  const rows = (await res.json()) as RoomRow[];
  return rows[0];
}

export async function getRoom(id: string): Promise<RoomRow | null> {
  if (!/^[a-z0-9_-]{4,32}$/i.test(id)) return null;
  const { url } = config();
  const res = await fetch(
    `${url}/rest/v1/btb_rooms?id=eq.${encodeURIComponent(id)}&select=*`,
    { headers: baseHeaders(), cache: "no-store" },
  );
  if (!res.ok) {
    throw new Error(`Supabase getRoom HTTP ${res.status}`);
  }
  const rows = (await res.json()) as RoomRow[];
  return rows[0] ?? null;
}

export async function updateRoom(
  id: string,
  patch: Partial<Pick<RoomRow, "current_part" | "phase" | "last_activity_at">>,
): Promise<RoomRow> {
  const { url } = config();
  const res = await fetch(
    `${url}/rest/v1/btb_rooms?id=eq.${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: baseHeaders({
        "Content-Type": "application/json",
        Prefer: "return=representation",
      }),
      body: JSON.stringify({
        ...patch,
        last_activity_at: patch.last_activity_at ?? new Date().toISOString(),
      }),
      cache: "no-store",
    },
  );
  if (!res.ok) {
    throw new Error(`Supabase updateRoom HTTP ${res.status}`);
  }
  const rows = (await res.json()) as RoomRow[];
  return rows[0];
}

export async function listTellings(roomId: string, partNumber?: number): Promise<TellingRow[]> {
  const { url } = config();
  const partFilter = partNumber != null ? `&part_number=eq.${partNumber}` : "";
  const res = await fetch(
    `${url}/rest/v1/btb_tellings?room_id=eq.${encodeURIComponent(roomId)}${partFilter}&order=created_at.desc`,
    { headers: baseHeaders(), cache: "no-store" },
  );
  if (!res.ok) {
    throw new Error(`Supabase listTellings HTTP ${res.status}`);
  }
  return (await res.json()) as TellingRow[];
}

export async function getTelling(roomId: string, tellingId: string): Promise<TellingRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(tellingId)) return null;
  const { url } = config();
  const res = await fetch(
    `${url}/rest/v1/btb_tellings?id=eq.${encodeURIComponent(tellingId)}&room_id=eq.${encodeURIComponent(roomId)}&select=*`,
    { headers: baseHeaders(), cache: "no-store" },
  );
  if (!res.ok) {
    throw new Error(`Supabase getTelling HTTP ${res.status}`);
  }
  const rows = (await res.json()) as TellingRow[];
  return rows[0] ?? null;
}

export async function insertTelling(input: {
  room_id: string;
  part_number: number;
  reader: ReaderRole;
  attempt_number: number;
  audio_path: string | null;
  audio_mime: string | null;
  transcript: string;
  scores_json: { id: string; probability: number; passed: boolean }[];
  passed_count: number;
  unlocked: boolean;
  accepted_by_friend?: boolean;
}): Promise<TellingRow> {
  const { url } = config();
  const res = await fetch(`${url}/rest/v1/btb_tellings`, {
    method: "POST",
    headers: baseHeaders({
      "Content-Type": "application/json",
      Prefer: "return=representation",
    }),
    body: JSON.stringify({
      ...input,
      accepted_by_friend: input.accepted_by_friend ?? false,
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Supabase insertTelling HTTP ${res.status}: ${await res.text()}`);
  }
  const rows = (await res.json()) as TellingRow[];
  return rows[0];
}

export async function markTellingAccepted(tellingId: string): Promise<void> {
  const { url } = config();
  const res = await fetch(
    `${url}/rest/v1/btb_tellings?id=eq.${encodeURIComponent(tellingId)}`,
    {
      method: "PATCH",
      headers: baseHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ accepted_by_friend: true, unlocked: true }),
      cache: "no-store",
    },
  );
  if (!res.ok) {
    throw new Error(`Supabase markTellingAccepted HTTP ${res.status}`);
  }
}

export async function uploadAudio(path: string, bytes: ArrayBuffer, mime: string): Promise<void> {
  const { url } = config();
  const res = await fetch(`${url}/storage/v1/object/${BUCKET}/${path}`, {
    method: "POST",
    headers: baseHeaders({
      "Content-Type": mime || "audio/webm",
      "x-upsert": "true",
    }),
    body: bytes,
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Supabase uploadAudio HTTP ${res.status}: ${await res.text()}`);
  }
}

export async function downloadAudio(
  path: string,
): Promise<{ bytes: ArrayBuffer; contentType: string } | null> {
  const { url } = config();
  const res = await fetch(`${url}/storage/v1/object/${BUCKET}/${path}`, {
    headers: baseHeaders(),
    cache: "no-store",
  });
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) {
    throw new Error(`Supabase downloadAudio HTTP ${res.status}`);
  }
  return {
    bytes: await res.arrayBuffer(),
    contentType: res.headers.get("content-type") || "audio/webm",
  };
}

export async function deleteRoomAudio(roomId: string): Promise<number> {
  const { url } = config();
  const tellings = await listTellings(roomId);
  const paths = tellings
    .map((t) => t.audio_path)
    .filter((p): p is string => Boolean(p));

  if (paths.length > 0) {
    await fetch(`${url}/storage/v1/object/${BUCKET}`, {
      method: "DELETE",
      headers: baseHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ prefixes: paths }),
      cache: "no-store",
    });
  }

  await fetch(
    `${url}/rest/v1/btb_tellings?room_id=eq.${encodeURIComponent(roomId)}`,
    {
      method: "PATCH",
      headers: baseHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ audio_path: null, audio_mime: null }),
      cache: "no-store",
    },
  );

  return paths.length;
}
