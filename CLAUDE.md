# Baaki Tu Bata

One book, two friends, half each. Built solo for the Sarvam Year-End Hackathon (Read More Books).

## Principles
- A working demo beats clean code.
- Build only what the demo path needs.
- Each reader sees only their own parts. The other half arrives only through the friend's voice.
- Never summarise the friend's part for the listener.
- The dharna is funny and affectionate, never cruel. Characters never spoil unread or untold parts.
- Do not repeat dated slurs from the source text in claims, nudges, UI, or docs.

## Guardrails
- Read `docs/sarvam-apis.md` before writing or changing any Sarvam call. Trust those notes over memory.
- Keep `SARVAM_API_KEY` on the server. Never send it to the browser, never commit it, never log it.
- Call Sarvam only from server code or local scripts, with the `api-subscription-key` header.
- Do not invent API fields, endpoints, test results, or numbers.
- Do not force-push `main`.
- Keep the root `README.md` slim. Put API notes and extra setup in `docs/`.
