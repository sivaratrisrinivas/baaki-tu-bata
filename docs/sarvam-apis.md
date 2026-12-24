# Sarvam API notes

Fetched 2026-12-25 from the Markdown docs at https://docs.sarvam.ai (append `.md` to a page URL).
Trust these pages over memory if they change. Re-read them before changing a call.

Auth on every endpoint below: header `api-subscription-key`. Read the key from `SARVAM_API_KEY`. Never send it to the browser.

A bad or missing key returns `403` on these speech, chat, and decision APIs. An empty credit balance returns `402`.

Source for auth and status codes: https://docs.sarvam.ai/api/developer-tools/build-with-ai.md (fetched 2026-12-25).

## Saaras v4 — speech to text

- Endpoint: `POST https://api.sarvam.ai/speech-to-text`
- Body: `multipart/form-data`
- Reference: https://docs.sarvam.ai/api-reference/speech-to-text/transcribe.md (fetched 2026-12-25)
- Keyterms: https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/how-to/keyterms.md (fetched 2026-12-25)

Fields we use:

- `file` (required): audio file. WAV, MP3, AAC, AIFF, OGG, OPUS, FLAC, MP4/M4A, AMR, WMA, WebM, and PCM are listed. Works best at 16 kHz. Multiple channels are merged to one.
- `model`: `saaras:v4` (default, recommended). `saaras:v3` is legacy.
- `mode`: `translate` translates speech from any supported Indic language to English. Other modes: `transcribe` (default), `verbatim`, `translit`, `codemix`.
- `keyterms`: up to 50 terms, each at most 64 characters. Only with `saaras:v4`. On REST, send a JSON-encoded array in one form field, e.g. `keyterms=["Helen Stoner","Dr Roylott"]`. Do not use the older `keyterm` or `hotwords` fields.
- `language_code`: optional. Omit it, or use `unknown`, to auto-detect.

Limit: the REST endpoint transcribes an audio file of up to 30 seconds.

Response fields: `request_id`, `transcript`, `language_code`. Optional `language_probability` when language is omitted or `unknown`.

## Sarvam Prism — decisions

- Endpoint: `POST https://api.sarvam.ai/v2/systemone`
- Body: `application/json`
- Guide: https://docs.sarvam.ai/api/token-factory/decisions-api.md (fetched 2026-12-25)
- Reference: https://docs.sarvam.ai/api-reference/decisions/systemone.md (fetched 2026-12-25)

Request:

- `model` (required): `sarvam-prism`
- `state` (required): the input to decide on. Text, or an object or array rendered as compact JSON.
- `questions` (required): map of question ID to a question, at least one.

A `noul` question is yes/no:

- `type`: `"noul"`
- `instructions`: the yes/no question. A `noul` needs `instructions`, `criteria`, or both.
- `criteria` (optional): `{"true": "...", "false": "..."}`. Only the keys `true` and `false` are accepted.

Response:

- `model`
- `answers`: one answer per question ID. A noul answer has `type: "noul"` and `noul`, the probability that the answer is yes, from 0 to 1.
- `usage`: `input_tokens`, and `output_tokens` which is always `0`.

Notes from the docs: probabilities on `sarvam-prism` can vary slightly between identical requests. `sarvam-prism` refuses `max_tokens` and `stream` with `422`. Unknown keys inside a question return `422`.

## Sarvam 105B — chat

- Endpoint: `POST https://api.sarvam.ai/v2/chat/completions`
- Body: `application/json`
- Reference: https://docs.sarvam.ai/api-reference/chat/chat-completions-v2.md (fetched 2026-12-25)
- Guide: https://docs.sarvam.ai/api/token-factory/chat-completions.md (fetched 2026-12-25)
- Reasoning: https://docs.sarvam.ai/api/token-factory/how-to/adjust-the-models-thinking-level.md (fetched 2026-12-25)
- Length: https://docs.sarvam.ai/api/token-factory/how-to/control-the-response-length.md (fetched 2026-12-25)

Request:

- `model` (required): `sarvam-105b`
- `messages` (required): roles `system`, `developer`, `user`, `assistant`, `tool`
- `max_tokens`: maximum tokens to generate, including reasoning tokens. Default `2048`. Set it explicitly. A low limit can yield `finish_reason: "length"` with little or no visible `content` if reasoning consumes the budget.
- `reasoning_effort`: on `sarvam-105b`, thinking is on by default. The chat guide says pass `reasoning_effort: null` to disable it. The reasoning how-to says `None` disables reasoning completely, and that turning reasoning off changes the default `temperature` on `sarvam-105b` from `1.0` to `0.6`.

Response: `choices[0].message.content` is the reply. `choices[0].message.reasoning_content` holds the reasoning trace when present. `choices[0].finish_reason` can be `stop` or `length`.

## Bulbul — text to speech

- Endpoint: `POST https://api.sarvam.ai/text-to-speech`
- Body: `application/json`
- Reference: https://docs.sarvam.ai/api-reference/text-to-speech/convert.md (fetched 2026-12-25)
- Voices: https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/voices.md (fetched 2026-12-25)
- Bulbul v3 notes: https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/bulbul-v3-best-practices.md (fetched 2026-12-25)

Request:

- `text` (required): 1 to 2,500 characters. Code-mixed text is supported. Write Indic words in their native script for the best quality. For Hindi, that means Devanagari.
- `language_code` (required): one of `bn-IN`, `en-IN`, `gu-IN`, `hi-IN`, `kn-IN`, `ml-IN`, `mr-IN`, `od-IN`, `pa-IN`, `ta-IN`, `te-IN`
- `model`: `bulbul:v4-flash`, or `bulbul:v3`. If `model` is omitted, the API default is `bulbul:v3`. New integrations should use `bulbul:v4-flash`.
- `speaker`: must belong to the chosen model. A mismatch returns `400` listing valid speakers.
  - `bulbul:v4-flash` default speaker: `shubh_enhi_ads`. Personas are named `<name>_<language>_<style>`.
  - `bulbul:v3` default speaker: `shubh`. `varun` is a v3 speaker. The voices guide says varun produces a deep, dramatic tone suited to suspense or villain characters.

Response: JSON. Each item in `audios` is base64-encoded audio. WAV unless `output_audio_codec` is set. Also `request_id`.

## Unreleased voice model

A beta-tester email from the hackathon organisers offered early access to an unreleased Sarvam TTS model and asked participants not to share the model's name or the docs link. This repository is public, so the name, endpoint details, and link are not recorded here. Keep `bulbul:v4-flash` as the fallback. Model and speaker stay in server config.

## Observed on 2026-12-25 (live smoke test)

- `bulbul:v4-flash` with speaker `shubh_enhi_ads`: HTTP 200, base64 audio returned.
- `bulbul:v3` with speaker `varun`: HTTP 200, base64 audio returned.
- `saaras:v4` `mode=translate` on that Hindi clip: HTTP 200. Transcript: "Helen Stoner came in the morning trembling with fear." `language_code`: `hi-IN`.
- `sarvam-prism` on that transcript, one `noul` question about fear: HTTP 200. `noul` 0.9570569396018982.
- `sarvam-105b` with `reasoning_effort: null` and `max_tokens: 32`: HTTP 200, `content: null`, `finish_reason: "length"`, reasoning tokens used up the budget.
- Same call with `max_tokens: 256` and `reasoning_effort: null`: HTTP 200, `content: "\nready"`, `finish_reason: "stop"`. Reasoning tokens were still present (34), so `null` did not fully turn reasoning off in this run.
- `check-part1.mjs` has not been run on a real telling yet. The Day 1 gate (a Hindi or Hinglish telling passes, a bluff fails) is still open.
