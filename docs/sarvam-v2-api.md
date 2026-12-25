# Sarvam API reference for Baaki Tu Bata v2

Fetched **2026-12-26** from the live Markdown docs at https://docs.sarvam.ai (append `.md` to a page URL).
Where the live docs and the v2 brief disagree, these docs win. Only public Sarvam APIs are listed here.

Base URL: `https://api.sarvam.ai`. Auth header: `api-subscription-key`. Read the key from `SARVAM_API_KEY` on the server only.

Status codes (from the agent guide): bad or missing key is `403` on speech, text, translation and chat, and `401` on the voice library. Empty credits is `402`. Rate limit is `429`; retry with backoff.

Sources:
- https://docs.sarvam.ai/api/developer-tools/build-with-ai.md
- https://api.sarvam.ai/v2/models (public model list, no key)

Model status on 2026-12-26 from `GET /v2/models`: `sarvam-105b` ga, `sarvam-prism` ga. The agent guide marks `saaras:v3` as legacy.

## Saaras v4: speech to text

Source: https://docs.sarvam.ai/api-reference/speech-to-text/transcribe.md
Keyterms: https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/how-to/keyterms.md

- `POST /speech-to-text`, `multipart/form-data`.
- `file` (required). WAV, MP3, AAC, OGG, OPUS, FLAC, MP4/M4A, WebM and more. Works best at 16 kHz. Stereo is merged to mono.
- `model`: `saaras:v4` (default, recommended).
- `mode`: `transcribe` (default), `translate` (any supported Indic language to English), `verbatim`, `translit`, `codemix` (English words in Latin, Indic words in native script).
- `language_code`: optional; omit or `unknown` to auto-detect.
- `keyterms`: up to 50 terms, 64 characters each, `saaras:v4` only. On REST send a JSON-encoded array in one form field, e.g. `keyterms=["Odysseus","Penelope"]`. Do not use `keyterm` or `hotwords`.
- `timestamp_granularity`: `word` or `segment`. `with_timestamps` is legacy.
- Limit: up to **30 seconds** per REST request.
- Response 200: `request_id`, `transcript`, `language_code`, optional `language_probability`, optional `words` / `segments`.

## Sarvam Prism: decisions

Sources:
- https://docs.sarvam.ai/api-reference/decisions/systemone.md
- https://docs.sarvam.ai/api/token-factory/decisions-api.md

- `POST /v2/systemone`, `application/json`.
- Request: `model` (`sarvam-prism`), `state` (text, or object/array rendered as JSON), `questions` (map of your ID to a question, at least one).
- `noul` question (yes/no): `{"type":"noul","instructions":"...","criteria":{"true":"...","false":"..."}}`. `criteria` is optional; only keys `true` and `false`.
- Other types: `choice`, `score`.
- Response 200 shape:

```json
{
  "model": "sarvam-prism",
  "answers": { "<question id>": { "type": "noul", "noul": 0.8646 } },
  "usage": { "input_tokens": 45, "output_tokens": 0 }
}
```

- `noul` is the probability that the answer is yes, 0 to 1. `output_tokens` is always 0.
- Probabilities can vary slightly between identical requests; the top answer is stable.
- `sarvam-prism` refuses `max_tokens` and `stream` with `422`. Unknown keys inside a question return `422`.
- 32,768 tokens per question. No cap on number of questions. 60 s timeout.

Observed 2026-12-26, one request with two `noul` questions: HTTP 200.
`{"model":"sarvam-prism","answers":{"p6_king":{"type":"noul","noul":0.9731691479682922},"p6_suitors":{"type":"noul","noul":0.9672027826309204}},"usage":{"input_tokens":94,"output_tokens":0}}`

## Sarvam 105B: chat

Sources:
- https://docs.sarvam.ai/api-reference/chat/chat-completions-v2.md
- https://docs.sarvam.ai/api/token-factory/how-to/adjust-the-models-thinking-level.md

- `POST /v2/chat/completions`, `application/json`, OpenAI-compatible.
- `model`: `sarvam-105b`.
- `messages`: roles `system`, `developer`, `user`, `assistant`, `tool`.
- `max_tokens`: default 2048, **includes reasoning tokens**. A low limit can give `finish_reason: "length"` with empty `content`.
- `reasoning_effort`: `low`, `medium` (default), `high`. The how-to says `None` disables reasoning completely, and turning it off changes default `temperature` from 1.0 to 0.6.
- Response: `choices[0].message.content`, `choices[0].message.reasoning_content`, `choices[0].finish_reason` (`stop`, `length`, ...), `usage.completion_tokens_details.reasoning_tokens`.

Observed 2026-12-26:
- `reasoning_effort: null`, `max_tokens: 512`, prompt "Reply with exactly: ready": HTTP 200, `content: "\nready"`, `finish_reason: "stop"`, but `reasoning_tokens: 34` and a non-empty `reasoning_content`. So `null` did **not** turn reasoning off in this run (same as 2026-12-25).
- Bridge script translation with `reasoning_effort: "low"`, `max_tokens: 2000`: HTTP 200, `finish_reason: "stop"`, `reasoning_tokens: 1744`. Even "low" spends most of the budget on reasoning, so keep `max_tokens` generous and treat empty `content` as a failure.

Rule for app code: set `max_tokens` high enough for reasoning plus the answer, strip any `<think>` block, and fall back cleanly if `content` is empty.

## Voice cloning (beta)

Sources:
- https://docs.sarvam.ai/api/api-guides-tutorials/voice-cloning/overview.md
- https://docs.sarvam.ai/api-reference/voice-cloning/clone.md
- https://docs.sarvam.ai/api-reference/voice-cloning/create-voice.md
- https://docs.sarvam.ai/api/api-guides-tutorials/voice-cloning/how-to/prepare-reference-audio.md
- https://docs.sarvam.ai/api/api-guides-tutorials/voice-cloning/how-to/clone-across-languages.md
- https://docs.sarvam.ai/api/api-guides-tutorials/voice-cloning/faq.md

### `POST /voices/clone` (multipart/form-data)
- Exactly one of `voice_id` or `ref_audio`. Both, or neither, returns `400`.
- `ref_audio`: WAV recommended; MP3, FLAC, OPUS, AAC, MULAW, ALAW, LINEAR16 also supported. Max **15 seconds**, max **10 MB**, single speaker.
- `text` (required): max **1,000 characters**; longer returns `400`. Split client-side.
- `language_code`: optional; includes `en-IN` and `te-IN`. Omit to detect from text; detection can be wrong on short or code-mixed text, so pass it.
- `ref_text`: deprecated. Do not send.
- `enable_qc`: off by default. Transcribes and verifies output; adds about half a second for single-script text, several seconds for code-mixed.
- `output_audio_codec`: default `wav`. `speech_sample_rate`: default **22050 Hz** when omitted.
- `enable_vad` (default true), `remove_background_noise`, `pace`.
- Response 200: `audio_b64` (base64 audio), `request_id`, `audio` (deprecated alias of `audio_b64`), optional `audio_duration`.
- Billed per character of `text`.

### `POST /voices/create` (multipart/form-data)
- `file` (required), `name` (required), `language` (required, language of the reference clip).
- Returns `201` with `data.voice_id` (`svc-{uuid}`).
- `file` max 50 MB. At least 5 seconds; 10-15 seconds recommended.
- A `file` part sent without an audio content type, such as `application/octet-stream`, is refused with `400`.
- Delete with `DELETE /voices/delete/{voice_id}`.

### Reference clip specs
- WAV, mono, 16-bit PCM, 16,000-24,000 Hz. Avoid music, noise, echo, other voices.
- The clone copies the performance (pace, emotion) of the reference.

Doc difference from the brief: the docs state the `application/octet-stream` refusal for `file` on `POST /voices/create`. They do not state it for `ref_audio` on `POST /voices/clone`. We still send `ref_audio` as `audio/wav`.

Observed 2026-12-26: `POST /voices/clone` with `ref_audio` (`audio/wav`, 9.36 s, mono 24 kHz), `language_code=en-IN`, `speech_sample_rate=24000`: HTTP 200 twice, playable WAV output (12.305 s and 10.784 s).

Consent: the docs say voice cloning requires consent.

## Bulbul: text to speech

Sources:
- https://docs.sarvam.ai/api-reference/text-to-speech/convert.md
- https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/voices.md

- `POST /text-to-speech`, JSON.
- `text`: 1 to 2,500 characters.
- `language_code` (required): includes `te-IN`, `en-IN`, `hi-IN`.
- `model`: `bulbul:v4-flash` (recommended) or `bulbul:v3` (API default if omitted).
- `speaker` must match the model. `bulbul:v4-flash` default `shubh_enhi_ads`; Telugu narration personas include `raviteja_te_narration`. `bulbul:v3` default `shubh`; `varun` is a deep voice.
- Response: `audios` array of base64 audio (WAV by default), `request_id`.

Observed 2026-12-26: `bulbul:v4-flash` / `raviteja_te_narration` / `te-IN` on the slang test line: HTTP 200, 9.36 s WAV at 22050 Hz.
