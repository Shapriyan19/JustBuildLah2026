# Chiong Kart SG 🏁

**A Singapore Arcade Karting Meetup Race** — built with **Google Gemini**, **MapLibre 3D**, **Telegram Mini Apps**, and **Google Cloud Run**.

Friends showing up late ruins group plans. **Chiong Kart SG** turns every Singapore meetup into a fair, live 3D arcade kart race heading toward a shared SG destination (Marina Bay Sands, Bugis Junction, Orchard ION, Jewel Changi, VivoCity, NUS UTown):

- **Fairness Engine:** Friends living further away (e.g., Woodlands or Jurong East) aren't penalized against friends living nearby (e.g., Tiong Bahru). Rankings are based on **personalized "Leave By" times, journey progress %, and on-time ETA adherence**.
- **3D Singapore Arcade Map:** Tilted 3D MapLibre GL map of Singapore with glowing route lines, checkered finish line, and original copyright-safe Singapore kart sprites (MRT Turbo Express, SBS Double-Decker, Comfort Taxi, Merlion Hydro Kart, Kopi-O Cruiser).
- **Gemini AI Race Radio & Audio API:** Live Singapore-flavored (`Singlish` or `Arcade`) commentary with Gemini TTS audio callouts (plus automatic browser speech fallback).
- **Gemini Voice Excuse Judge:** Running late? Record a voice note—Gemini listens to the audio, rates your excuse out of 10, roasts you on the group radio, and optionally grants a `+6 Mercy Shield`.
- **Venue-Aware Forfeits & Squad Leaderboard:** Last place receives a Gemini-generated Singapore forfeit tailored to the meetup destination (e.g., buying kopi/bubble tea at Bugis), while punctual racers climb the squad leaderboard.
- **Telegram Mini App + Bot Webhook:** Zero-install launch directly inside Telegram group chats (`/race bugis`), plus background Telegram Live Location support.

---

## Quick Start (Local)

1. **Install dependencies:**
   ```bash
   npm run install:all
   ```

2. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Add your `GEMINI_API_KEY` (and optional `TELEGRAM_BOT_TOKEN`).  
   *(If left blank, the app runs cleanly in full-featured fallback mode with curated SG commentary & browser speech.)*

3. **Run in development mode** (two terminals):
   ```bash
   npm run dev:server
   npm run dev:client
   ```
   Open `http://localhost:5173` and click **INSTANT SG DEMO RACE** to watch a full simulated Singapore race live!

4. **Run tests & production build:**
   ```bash
   npm run test:server
   npm run build
   npm start
   ```

---

## Deploy to Google Cloud Run

```bash
gcloud run deploy chiong-kart-sg \
  --source . \
  --region asia-southeast1 \
  --allow-unauthenticated \
  --set-env-vars "GEMINI_API_KEY=YOUR_GEMINI_KEY,APP_BASE_URL=https://YOUR_CLOUD_RUN_URL"
```

### Connect Telegram Bot Webhook (Optional)
Once deployed on Cloud Run, register your webhook with Telegram:
```bash
curl -X POST "https://api.telegram.org/botYOUR_TELEGRAM_BOT_TOKEN/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url": "https://YOUR_CLOUD_RUN_URL/api/telegram/webhook"}'
```
Then type `/race mbs` or `/race bugis` in any Telegram group chat!

---

## Documentation
See [IMPLEMENTATION.md](./IMPLEMENTATION.md) for a file-by-file breakdown of what every module does and how it was implemented.

## License
MIT License — see [LICENSE](./LICENSE).
