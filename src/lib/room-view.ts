import { getBeatById, getBookMeta, getPart, readerForPart, type ReaderRole } from "./book";
import { listTellings, loadRoomMeta, type RoomPhase, type RoomRow } from "./supabase";

export type RoomClientChallenge = {
  id: string;
  partNumber: number;
  tellingId: string;
  challenger: ReaderRole;
  teller: ReaderRole;
  accusationText: string;
  hasAccusationAudio: boolean;
  matchedBeatId: string | null;
  status: "awaiting_proof" | "resolved";
  /** ONLY populated for the teller, strictly from the teller's own part. Never sent to the listener! */
  proofLineForTeller: { en: string; te?: string } | null;
  hasProofAudio: boolean;
  hasProofBridgedAudio: boolean;
  proofCaption: string | null;
  verdict: "honest_film" | "honest_book" | "caught" | "decide" | null;
  verdictText: string | null;
};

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
  voiceConsentB: boolean;
  hasSavedVoice: boolean;
  part: {
    number: number;
    title: string;
    sourceBook: string;
    textEn: string;
    textTe: string | null;
    paragraphs: string[];
    paragraphsTe: string[] | null;
  } | null;
  myAttemptCount: number;
  incomingTelling: {
    id: string;
    partNumber: number;
    hasAudio: boolean;
    hasBridgedAudio: boolean;
    wasBridged: boolean;
    bridgeFallback: boolean;
    fallbackReason: string | null;
    englishCaption: string | null;
    acceptedByFriend: boolean;
  } | null;
  canAcceptFriendTelling: boolean;
  latestFriendTelling: {
    id: string;
    hasAudio: boolean;
    attemptNumber: number;
  } | null;
  activeChallenge: RoomClientChallenge | null;
  latestResolvedChallenge: RoomClientChallenge | null;
};

export async function buildRoomClientState(room: RoomRow, me: ReaderRole): Promise<RoomClientState> {
  const meta = getBookMeta();
  const [tellings, roomMeta] = await Promise.all([
    listTellings(room.id),
    loadRoomMeta(room.id),
  ]);
  const myName = me === "A" ? room.reader_a_name : room.reader_b_name;
  const friendName = me === "A" ? room.reader_b_name : room.reader_a_name;
  const activeReader = readerForPart(room.current_part);
  const isMyTurn = room.phase !== "finished" && activeReader === me;

  const hasAnyAudio =
    tellings.some((t) => Boolean(t.audio_path)) ||
    Object.values(roomMeta.tellings).some((tm) => Boolean(tm.bridgedAudioPath)) ||
    Boolean(roomMeta.voiceIdB);

  // Strictly enforce half-book privacy: only send the current part's text when it is this reader's own part AND they are reading it.
  let part: RoomClientState["part"] = null;
  if (isMyTurn && room.phase === "reading") {
    const p = getPart(room.current_part);
    part = {
      number: p.number,
      title: p.title,
      sourceBook: p.sourceBook,
      textEn: p.text.en,
      textTe: p.text.te ?? null,
      paragraphs: p.text.en.split(/\n\n+/).map((x) => x.trim()).filter(Boolean),
      paragraphsTe: p.text.te ? p.text.te.split(/\n\n+/).map((x) => x.trim()).filter(Boolean) : null,
    };
  }

  const currentPartTellings = tellings.filter((t) => t.part_number === room.current_part);
  const myAttemptCount = isMyTurn && room.phase === "telling" ? currentPartTellings.length : 0;

  let incomingTelling: RoomClientState["incomingTelling"] = null;
  if (isMyTurn && room.phase === "listening" && room.current_part > 1) {
    const prevPart = room.current_part - 1;
    const prevTellings = tellings.filter((t) => t.part_number === prevPart);
    const chosen = prevTellings.find((t) => t.unlocked) ?? prevTellings[0] ?? null;
    if (chosen) {
      const bm = roomMeta.tellings[chosen.id];
      incomingTelling = {
        id: chosen.id,
        partNumber: prevPart,
        hasAudio: Boolean(chosen.audio_path),
        hasBridgedAudio: Boolean(bm?.bridgedAudioPath),
        wasBridged: Boolean(bm?.wasBridged),
        bridgeFallback: Boolean(bm?.bridgeFallback),
        fallbackReason: bm?.fallbackReason ?? null,
        // English captions are shown for bridged audio (or fallback when bridge failed)
        englishCaption: bm?.wasBridged || bm?.bridgeFallback ? bm.englishCaption : null,
        acceptedByFriend: chosen.accepted_by_friend,
      };
    }
  }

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

  const mapChallenge = (c: typeof roomMeta.activeChallenge): RoomClientChallenge | null => {
    if (!c) return null;
    // Privacy invariant: ONLY send the book's proofLine to the teller (who owns that part), never to the listener!
    let proofLineForTeller: { en: string; te?: string } | null = null;
    if (c.teller === me && c.matchedBeatId) {
      const beat = getBeatById(c.partNumber, c.matchedBeatId);
      if (beat) proofLineForTeller = beat.proofLine;
    }
    return {
      id: c.id,
      partNumber: c.partNumber,
      tellingId: c.tellingId,
      challenger: c.challenger,
      teller: c.teller,
      accusationText: c.accusationText,
      hasAccusationAudio: Boolean(c.accusationAudioPath),
      matchedBeatId: c.matchedBeatId,
      status: c.status,
      proofLineForTeller,
      hasProofAudio: Boolean(c.proofAudioPath),
      hasProofBridgedAudio: Boolean(c.proofBridgedAudioPath),
      proofCaption: c.proofCaption,
      verdict: c.verdict,
      verdictText: c.verdictText,
    };
  };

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
    voiceConsentB: roomMeta.voiceConsentB,
    hasSavedVoice: Boolean(roomMeta.voiceIdB),
    part,
    myAttemptCount,
    incomingTelling,
    canAcceptFriendTelling,
    latestFriendTelling,
    activeChallenge: mapChallenge(roomMeta.activeChallenge),
    latestResolvedChallenge: mapChallenge(roomMeta.resolvedChallenges[0] ?? null),
  };
}
