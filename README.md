# Bhaiya, kitne ka hai?

A 7-minute, mobile-first Hindi module for a South Indian professional who has just moved to a Hindi-speaking city: **ask the price at a shop, understand the answer, and reply politely**.

Flow: **Quick check (pre-test) → Lesson → Role-play practice → Final check (post-test) → Before/after results**, plus an optional next-day 1-minute recall check.

- `public/` static app (vanilla JS, no build step). All learning content is in `public/content.js`.
- `netlify/functions/tts.mjs`: Gemini TTS proxy (PCM→WAV), cached in Netlify Blobs + CDN. Falls back to the browser's Hindi voice.
- `netlify/functions/evaluate.mjs`: Gemini grades free speech/typed answers and returns short feedback. Falls back to an on-device rule grader.
- `netlify/functions/log.mjs` + `stats.mjs`: anonymous learning events → `/stats.html` dashboard (pre/post gain, per-skill, per-item, recall).
- `/warm.html`: pre-generates all audio once.

## Setup
1. Netlify → Site configuration → Environment variables: `GEMINI_API_KEY` (from Google AI Studio). Optional: `STATS_KEY`, `TTS_MODEL`, `TEXT_MODEL`.
2. Deploy (Git-connected, publish dir `public`, functions `netlify/functions`).
3. Open `/warm.html` once to pre-generate audio.
