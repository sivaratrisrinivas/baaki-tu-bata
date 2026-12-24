import { getBookMeta, getSafePart, readerForPart, type ReaderRole, type SafePart } from "./book";
import { listTellings, type RoomPhase, type RoomRow } from "./supabase";

export type RoomClientState = {
  id: string;
  bookTitle: string;
  bookAuthor: string;
  totalParts: number;
  me: ReaderRole;
  myName: string;
  friendName: string;
  currentPart: number;
  phase: RoomPhase;
  isMyTurn: boolean;
  stalledHours: number;
  hasAnyAudio: boolean;
  part: SafePart | null;
  myAttemptCount: number;
  incomingTelling: {
    id: string;
    partNumber: number;
    hasAudio: boolean;
    acceptedByFriend: boolean;
  } | null;
  canAcceptFriendTelling: boolean;
  latestFriendTelling: {
    id: string;
    hasAudio: boolean;
    attemptNumber: number;
  } | null;
};

export async function buildRoomClientState(
  room: RoomRow,
  me: ReaderRole,
): Promise<RoomClientState> {
  const meta = getBookMeta();
  const activeReader = readerForPart(room.current_part);
  const isMyTurn = room.phase !== "finished" && activeReader === me;
  const myName = me === "A" ? room.reader_a_name : room.reader_b_name;
  const friendName = me === "A" ? room.reader_b_name : room.reader_a_name;

  const tellings = await listTellings(room.id);
  const hasAnyAudio = tellings.some((t) => Boolean(t.audio_path));

  // Strictly only send the current reader's own part when it is their turn to read or tell.
  const part =
    isMyTurn && (room.phase === "reading" || room.phase === "telling")
      ? getSafePart(room.current_part)
      : null;

  const currentPartTellings = tellings.filter((t) => t.part_number === room.current_part);
  const myAttemptCount = isMyTurn && room.phase === "telling" ? currentPartTellings.length : 0;

  // Incoming telling for the listener: the friend's unlocked telling from current_part - 1.
  // Never include the transcript; the other half arrives only through the friend's voice.
  let incomingTelling: RoomClientState["incomingTelling"] = null;
  if (isMyTurn && room.phase === "listening" && room.current_part > 1) {
    const prevPart = room.current_part - 1;
    const prevTellings = tellings.filter((t) => t.part_number === prevPart);
    const chosen = prevTellings.find((t) => t.unlocked) ?? prevTellings[0] ?? null;
    if (chosen) {
      incomingTelling = {
        id: chosen.id,
        partNumber: prevPart,
        hasAudio: Boolean(chosen.audio_path),
        acceptedByFriend: chosen.accepted_by_friend,
      };
    }
  }

  // Friend-accept escape hatch after 3 failed attempts on the active part.
  let canAcceptFriendTelling = false;
  let latestFriendTelling: RoomClientState["latestFriendTelling"] = null;
  if (!isMyTurn && room.phase === "telling") {
    const failedAttempts = currentPartTellings.filter((t) => !t.unlocked);
    if (failedAttempts.length >= 3 && failedAttempts[0]) {
      canAcceptFriendTelling = true;
      latestFriendTelling = {
        id: failedAttempts[0].id,
        hasAudio: Boolean(failedAttempts[0].audio_path),
        attemptNumber: failedAttempts[0].attempt_number,
      };
    }
  }

  const lastMs = Date.parse(room.last_activity_at);
  const stalledHours = Number.isFinite(lastMs)
    ? Math.max(0, (Date.now() - lastMs) / 3_600_000)
    : 0;

  return {
    id: room.id,
    bookTitle: meta.title,
    bookAuthor: meta.author,
    totalParts: meta.totalParts,
    me,
    myName,
    friendName,
    currentPart: room.current_part,
    phase: room.phase,
    isMyTurn,
    stalledHours,
    hasAnyAudio,
    part,
    myAttemptCount,
    incomingTelling,
    canAcceptFriendTelling,
    latestFriendTelling,
  };
}
