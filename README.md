**Baaki Tu Bata.** One book, two friends, half each.

Live app: https://baaki-tu-bata.vercel.app
90-second solo judge trial: https://baaki-tu-bata.vercel.app/trial

I buy books and stall at page 12. Book clubs do not fix it, because nobody waits on me. Therefore, Baaki Tu Bata tears one Sherlock Holmes paperback down the spine between two friends. I read the odd parts, my friend reads the even parts, and the app never summarizes the other half. The only way to get the missing pages is your friend's voice note. If you stall, Sherlock Holmes and Dr. Roylott climb out of the page margin and sit on a Telangana Tinglish dharna outside your phone.

Built for the Sarvam Year-End Hackathon, Read More Books track. The dharna gets you to read more. Telling the story aloud helps you remember it.

![Baaki Tu Bata Dharna](docs/dharna-preview.gif)

## How it works

1. Enter two names and tear the paperback down the spine. Each friend gets a private link that only opens their half.
2. Read your part and tell it aloud in English, Hindi, or Tinglish. Five margin pins check that you covered the key events, and a bluff fails with a non-spoiling nudge.
3. Passing unlocks your friend's next half. They hear your voice note through the torn gap, then read their own pages.
4. If a reader stalls, the waiting friend taps **Dharna bitha do**. At 24 hours Holmes sits alone with cold tea, at 48 hours Watson and Helen join with placards, and at 72 hours Dr. Roylott drags his chair out of the gutter.

## Sarvam AI models used

| Model | Role in Baaki Tu Bata |
|---|---|
| `saaras:v4` | Transcribes and translates 25-second overlapping voice chunks from English, Hindi, or Tinglish to English with story keyterms. |
| `sarvam-prism` | Scores five yes/no story beats per part to pass real tellings and block bluffs. |
| `sarvam-105b` | Writes one short, non-spoiling nudge question when a reader misses key beats. |
| `bulbul:v4-flash` | Speaks the Telangana Tinglish dharna voice notes for Holmes, Watson, Helen Stoner, the crowd, and the trial friend. |
| `bulbul:v3` | Voices Dr. Roylott's villain dharna lines and the solo trial bluff sample. |

## Local setup

```bash
npm install
cp .env.example .env.local
# add SARVAM_API_KEY and Supabase keys in .env.local (server only)
npm run dev
```

## Docs

- [Architecture](docs/architecture.md)
- [Sarvam API notes](docs/sarvam-apis.md)
- [75-second demo video script](docs/demo-script-75s.md)
- [Social post drafts](docs/social-drafts.md)
- [Submission checklist](docs/submission-checklist.md)

Story text: "The Adventure of the Speckled Band" by Arthur Conan Doyle, from *The Adventures of Sherlock Holmes*, [Project Gutenberg eBook #1661](https://www.gutenberg.org/ebooks/1661). Gutenberg header, footer, and branding removed.

Built solo by Srinivas Sivaratri. MIT License.
