# NetZeroCalc Voice BOM

**Voice-first carbon BOM entry for small factories. Speak the material list in English, Hindi, Hinglish, Tanglish or Tamil — get a carbon bill of materials and a cumulative Excel log.**

Scaler x Wispr Flow hackathon, Round 2 submission (Small business track).

## One-command start (no keys, no accounts)

```bash
docker compose up
```

Then open http://localhost:3000

No API keys, no sign-up, no backend. Everything runs in the browser; data stays in the browser.

## What it does

1. **Dictate the BOM.** Click the "Wispr voice" tab, dictate into the summary box with [Wispr Flow](https://wisprflow.ai) (or tap the mic, or type). Example: "steel 50 kg, plastic 10 kilo, diesel 20 litre" — or the same in Hindi/Tamil script or romanized Hinglish/Tanglish.
2. **Parse on-device.** The parser (no cloud calls) turns the sentence into rows: item, quantity, unit. It handles Hindi/Tamil numerals, number words, filler words, and unit aliases, and translates material words to English for factor matching.
3. **Match factors.** Each row is matched to an emission factor from the built-in factor library. Ambiguous rows are flagged HIGH risk, never silently guessed.
4. **Heard-back lines.** Every row shows exactly what the parser heard, so the supervisor can trust but verify.
5. **Add to Excel.** One click appends the rows to a cumulative workbook stored in the browser (one sheet per date; date, time, item, quantity, unit, matched factor, source, kgCO2e, scope, heard words). Download the .xlsx any time, or load an existing file to keep appending. Repeat clicks are deduped.

## Stack

- Vite + React, bundled with Bun, served by nginx (see `Dockerfile`, `docker-compose.yml`)
- On-device voice BOM parser: `src/services/ghg/voiceBom.mjs`
- Cumulative Excel log: `src/services/ghg/voiceLogExcel.js` (SheetJS, free)
- Voice input panel: `src/components/VoiceBomPanel.jsx`
- Browser storage only (localStorage); no server, no database

## Third-party dependency

- **Wispr Flow** (user-installed dictation app) is the recommended voice front end: dictate anywhere into the summary box. The app also works with the browser's built-in speech recognition or plain typing. The Wispr Flow API is exclusive-access and is **not** required; the product works keyless without it.

## Design rule

What the demo shows is what the code does. No mocked screens.
