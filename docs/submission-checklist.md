# Submission checklist and 2-hour-out audit

Target submit time: **29 Dec 2026, 8:00 PM IST** (hard cutoff: **30 Dec 2026, 12:00 AM IST**).

## Done (verified)

- [x] Public GitHub repo (`sivaratrisrinivas/baaki-tu-bata`) with MIT license and Gutenberg #1661 credit.
- [x] Live production deploy at `https://baaki-tu-bata.vercel.app` (HTTP 200 verified).
- [x] 90-second solo judge trial live at `https://baaki-tu-bata.vercel.app/trial` (live mic + live sample pass + live bluff rejection + Ravi's Telangana Tinglish Part 2 voice note + Living Margin dharna).
- [x] Torn Paperback spine tear, jagged stubs, warm ink waveform, Living Margin dharna (24h/48h/72h), and Lock Screen preview verified on mobile `390x844` with 0 console errors and 0 horizontal overflow.
- [x] Error states hardened (mic denied / unsupported `MediaRecorder`, <1.5s silent tap guard, empty transcript does not consume a try, API fallback to saved Bulbul MP3s, invalid room/dharna recovery screens, 3-try friend-accept escape hatch).
- [x] Slim `README.md` with `docs/dharna-preview.gif` and full `docs/` pack.
- [x] Confidentiality and secrets audit passed (zero secrets committed, only public Sarvam model names referenced).

## Pending manual checks (daytime)

- [ ] **2-phone voice test (iPhone + Android):** Create a room on phone A, open friend link on phone B, finish Parts 1 to 3 with real Tinglish/Hinglish recordings >25s (verifies overlapping chunked `saaras:v4`) and one intentional bluff.
- [ ] **5-person quick user test:** Hand `/trial` to 5 people on their phones and note real completion time and whether the dharna lands without explanation. (Update README only with real observed results.)
- [ ] **Record and upload 75-second demo video:** Follow `docs/demo-script-75s.md`, upload to YouTube/X, and add the video link at the top of `README.md`.
- [ ] **Daily GitHub commit streak pushes (IST):**
  - 26 Dec IST: push Day 3 dharna commit (`1ad114e`)
  - 27 Dec IST: push Day 4 solo trial + hardening commit (`0274397`) + post Social Draft 1
  - 28 Dec IST: push Torn Paperback + Living Margin UI commit (`e9be405`)
  - 29 Dec IST: push Day 5 slim README + GIF + docs commit (plus final video link) + post Social Draft 2
- [ ] **Submit before 29 Dec 8:00 PM IST:**
  - Post final submission in the Sarvam hackathon Discord channel
  - Submit leaderboard update form on the hackathon website (remember reviews take ~3 hours and pause 12 AM to 8 AM IST)
  - Complete the Sarvam product feedback form (+10 leaderboard points)
