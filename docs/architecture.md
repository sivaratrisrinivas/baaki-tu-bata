# Architecture

Baaki Tu Bata is a mobile-first Next.js 16 (App Router) and Supabase web app powered by Sarvam AI.

## 1. Strict single-half split

The book (*The Adventure of the Speckled Band*, `data/speckled-band.json`) is split into six parts at natural narrative breaks. Reader A only ever receives odd parts (1, 3, 5) and Reader B only ever receives even parts (2, 4, 6).

- Room creation (`POST /api/rooms`) generates two unguessable per-reader tokens (`token_a`, `token_b`) stored in Supabase.
- Every read, advance, telling, and audio fetch checks `verifyRoomToken(room, token)` on the server before returning text or audio.
- The server never sends the friend's text or any written summary of the friend's part to the browser.

## 2. Server-only RLS and private audio

- Supabase Row Level Security blocks all direct anon client access. Server routes authenticate to Supabase using the `x-btb-server-secret` header checked inside RLS policies.
- Friend voice notes are uploaded to a private Supabase Storage bucket and streamed back only through `GET /api/rooms/[id]/audio/[tellingId]?k=<token>`.
- When both friends finish Part 6, or when either reader taps **Delete audio**, all room recordings are deleted from storage.

## 3. Chunked 25-second Saaras v4 transcription

`saaras:v4` REST transcription supports up to 30 seconds per file, while a friend telling a chapter can speak for up to 2 minutes.

- `src/lib/chunked-recorder.ts` records overlapping 25-second chunks (1-second overlap) alongside a single continuous playback clip.
- Recordings shorter than 1.5 seconds are stopped on the client with an inline prompt so silent taps never waste a turn or an API call.
- On the server (`src/lib/sarvam.ts`), each chunk is sent to `POST https://api.sarvam.ai/speech-to-text` with `model: "saaras:v4"`, `mode: "translate"`, and 18 story `keyterms` (such as `Helen Stoner`, `Dr Roylott`, `speckled band`).

## 4. Sarvam Prism 5-beat gate and anti-spoiler Sarvam 105B nudges

- Every part defines five concrete story beats in `src/lib/book.ts`.
- The merged English transcript is evaluated in a single `POST https://api.sarvam.ai/v2/systemone` call (`model: "sarvam-prism"`) with five `noul` yes/no questions.
- Covering enough beats unlocks the friend's next part. If too few beats pass, `POST https://api.sarvam.ai/v2/chat/completions` (`model: "sarvam-105b"`, `reasoning_effort: null`) generates one short nudge question for a missed beat without revealing any answer or future plot point.
- If a reader fails 3 tries, the waiting friend gets an **Accept telling anyway** escape hatch so a noisy room never deadlocks the book.

## 5. Living margin Telangana Tinglish dharna

- `/dharna/[roomId]` computes the escalation stage from the room's last activity timestamp (24h Stage 1, 48h Stage 2, 72h Stage 3) with a fast-forward control for previews and filming.
- Twelve hand-written Telangana Tinglish lines (`data/dharna-lines.json`) are pre-generated with `bulbul:v4-flash` (Holmes, Watson, Helen Stoner, 3-voice layered Crowd) and `bulbul:v3` (Dr. Roylott) and saved under `public/audio/dharna/`.
- `GET /api/dharna/audio` synthesizes personalized audio live with the stalled reader's name and part number, caches it in memory, and falls back automatically to the saved MP3 clip if a live TTS call fails.
- **Fresh line:** `POST /api/dharna/fresh` asks `sarvam-105b` (`POST https://api.sarvam.ai/v2/chat/completions`) for one new Telangana Tinglish line for the current stage's lead character (Holmes on Day 1 and Day 2, Dr. Roylott on Day 3), using the twelve approved lines as style examples. `sarvam-prism` (`POST https://api.sarvam.ai/v2/systemone`) then asks one `noul` question: does the line reveal or hint at any plot fact still unrevealed for this part or later parts (`unrevealed` in `data/speckled-band.json`)? If the spoiler probability is above `0.2`, or either call fails or comes back empty, the route returns a matching approved line instead. The response is `{ text, source, spoilerScore, speaker, fallbackLineId }`. `POST /api/dharna/audio` with `{ text, character, stage, fallbackLineId }` voices that line live (text capped at 400 characters) and falls back to the saved MP3 if TTS fails.

## 6. Optional server-only voice overrides

- `SARVAM_TTS_MODEL` (optional): text-to-speech model for dharna voice notes. Default `bulbul:v4-flash`. Dr. Roylott stays on `bulbul:v3` with speaker `varun` unless `SARVAM_TTS_MODEL_ROYLOTT` or `SARVAM_TTS_MODEL` is set.
- `SARVAM_TTS_SPEAKER` (optional): speaker for dharna voice notes. Default: each character's verified speaker.
- These are read only on the server. If a configured override fails (non-200 or network error), the server retries once with the character's verified public voice (`bulbul:v4-flash`, or `bulbul:v3` + `varun` for Dr. Roylott). If that also fails, the saved MP3 in `public/audio/dharna/` is served.
