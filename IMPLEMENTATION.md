# Meetup GP — Implementation Guide & File Reference

This document explains **what every file in the repository does**, **how each core system was implemented**, and **how each stage was tested**.

---

## 1. Architecture Overview

Meetup GP is structured as a TypeScript monorepo (`client/` + `server/`) designed to run locally in dev mode and deploy as a **single container on Google Cloud Run** (serving both the Telegram Mini App / Web UI and the Express + Socket.IO backend from one HTTPS endpoint on port `8080`).

```
JustBuildLah2026/
├── client/                  # React + Vite + Tailwind + MapLibre GL 3D Singapore Map
├── server/                  # Express + Socket.IO + Gemini AI + Telegram Bot Webhook
├── Dockerfile               # Multi-stage Cloud Run production container
├── .dockerignore            # Keeps secrets & build artifacts out of container context
├── .env.example             # Template for GEMINI_API_KEY & TELEGRAM_BOT_TOKEN
├── .gitignore               # Protects .env, node_modules, and dist outputs
├── LICENSE                  # MIT Open Source License
├── package.json             # Root convenience scripts
├── README.md                # Setup & Google Cloud Run deployment guide
└── IMPLEMENTATION.md        # This file
```

---

## 2. File-by-File Breakdown

### Root Configuration & Deployment
| File | What It Does |
| :--- | :--- |
| `package.json` | Root workspace scripts (`install:all`, `dev:server`, `dev:client`, `build`, `start`, `test:server`, `test:client`). |
| `Dockerfile` | Multi-stage Docker build: (1) compiles `client/dist`, (2) compiles `server/dist`, (3) installs production server dependencies only and runs `node server/dist/index.js` on `PORT=8080` for Google Cloud Run. |
| `.dockerignore` | Excludes `node_modules`, `.env`, `.git`, and local `dist` folders from Docker builds. |
| `.env.example` | Documents required/optional environment variables (`PORT`, `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `APP_BASE_URL`) without exposing secrets. |
| `.gitignore` | Prevents API keys (`.env`), dependencies, and build artifacts from being committed. |
| `LICENSE` | MIT License for hackathon open-source compliance. |
| `README.md` | Project overview, local dev commands, `gcloud run deploy` command, and Telegram webhook registration steps. |

---

### Backend (`server/`)
| File | What It Does & How It Was Implemented |
| :--- | :--- |
| `server/package.json` & `server/tsconfig.json` | Express 5, Socket.IO 4, `@google/genai`, TypeScript (`NodeNext` ESM), and `tsx --test` for fast native unit testing. |
| `server/src/types.ts` | Shared domain interfaces: `RaceRoom`, `Player`, `KartId`, `SGDestination`, `SGNeighborhood`, `CommentaryItem`, `ExcuseResult`, `ForfeitAssignment`, and `LeaderboardEntry`. |
| `server/src/data/singapore.ts` | Curated Singapore datasets: 6 meetup destinations with venue-specific sample forfeits, 4 explicit transport modes (`mrt`, `bus`, `cab`, `walk`) with realistic SG speeds, 5 original SG kart avatars, and 4 SG demo bot profiles starting from real HDB house addresses using all 4 transport modes. |
| `server/src/data/sgMrtStations.ts` | Comprehensive Singapore MRT station dataset across all 6 lines (NSL, EWL, NEL, CCL, DTL, TEL) with official line colors + curated SG bus stops fallback. |
| `server/src/services/sgGeoService.ts` | **Singapore Maps, Search & Routing.** Proxies the public **OneMap SG Search API** (`GET /api/sg/search`) for any 6-digit postal code, HDB block, street, MRT, bus stop, or mall; fetches nearby **Singapore Bus Stops** via OpenStreetMap Overpass (`GET /api/sg/transit`); and builds smooth multi-point **OSRM road/foot routes** (`cab`, `bus`, `walk`) and **MRT station-to-station routes** (`mrt`) with `pointAlongPath` interpolation. |
| `server/src/services/fairness.ts` | **The Fairness Engine.** Uses Haversine distance (`haversineKm`) + a 1.25× SG road/MRT detour factor (`estimateTravelMinutes`) to compute each racer's personalized **Leave By** time (`calculateLeaveByMs`). Ranks racers by `fairnessScore` combining journey progress %, projected minutes early/late (`minutesDelta`), late-departure penalty if still at home past their Leave By time, and optional `+6` Gemini Mercy Shield—ensuring friends from Woodlands/Jurong compete fairly against friends from Tiong Bahru. Also assigns dynamic SG status badges (*"Smooth on ECP"*, *"PIE Jam"*, *"Still at home?!"*). |
| `server/src/services/raceStore.ts` | In-memory room manager & squad punctuality leaderboard. Supports exact meetup arrival times (`targetArrivalMs`), per-player **staggered start lifecycles** (`waiting_to_leave` → `racing` → `finished`), dynamic `updatePlayerStartLocation` (recalculates Leave-By time if start location changes), `triggerDueDepartures()` scheduler check, `startIndividualRace()`, `applyDemoStaggeredSchedule()`, and Telegram lookups. |
| `server/src/services/geminiService.ts` | **Gemini AI & Audio Integration (`@google/genai`).** Implements: (1) `generateCommentary` using `gemini-2.5-flash` for punchy `Singlish` or `Arcade` race commentary; (2) `synthesizeAudio` using `gemini-2.5-flash-preview-tts` (`responseModalities: ['AUDIO']`) with a custom `pcm16ToWavBase64` helper that wraps 24kHz raw PCM into browser-playable WAV; (3) `judgeVoiceExcuse` sending multimodal audio clips (or text fallback) to `gemini-2.5-flash` with JSON output (`transcript`, `verdict`, `mercyGranted`, `rating`); (4) `generateForfeit` for venue-aware Singapore last-place forfeits. Gracefully degrades to curated offline SG fallbacks if `GEMINI_API_KEY` is unset. |
| `server/src/services/demoSimulator.ts` | Tick-based (900ms) Singapore race simulator for Demo Mode. Advances bot & demo racers smoothly along curved trajectories toward the destination, creating organic overtakes and automatically firing rate-limited Gemini commentary (`overtake`, `late_alert`, `final_lap`, `finish`) and the final forfeit assignment. |
| `server/src/services/telegramService.ts` | Telegram Bot Webhook handler (`POST /api/telegram/webhook`). Handles `/race [destination]` commands by creating a room and replying with an inline Telegram Mini App `web_app` launch button, processes Telegram's native `location` / `edited_message.location` updates in the background, and posts winner/forfeit summaries back to the group chat (`notifyRaceFinished`). |
| `server/src/index.ts` | Main Express + Socket.IO entrypoint. Exposes REST endpoints (`/api/health`, `/api/presets`, `/api/leaderboard`, `/api/rooms`, `/api/rooms/:code/join`, `/api/rooms/:code/demo-bots`, `/api/rooms/:code/start`, `/api/rooms/:code/style`, `/api/rooms/:code/excuse`, `/api/telegram/webhook`), Socket.IO real-time events (`room:subscribe`, `player:location`, `room:updated`), and serves `client/dist` statically in production. |
| `server/src/services/fairness.test.ts` & `server/src/services/geminiService.test.ts` & `server/src/services/raceStore.test.ts` | Automated unit test suite verifying Haversine distances, fairness ranking, room lifecycle, leaderboard scoring, WAV header synthesis, Gemini fallback behavior, and Telegram webhook commands. |

---

### Frontend (`client/`)
| File | What It Does & How It Was Implemented |
| :--- | :--- |
| `client/package.json`, `client/vite.config.ts`, `client/tsconfig.json` | React 19, Vite 6, TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), `maplibre-gl`, `socket.io-client`, and `lucide-react`. Dev server proxies `/api` and `/socket.io` to `http://localhost:8080`. |
| `client/index.html` & `client/src/index.css` | Loads Telegram's `telegram-web-app.js` SDK, `Chakra Petch` + `Inter` + `JetBrains Mono` (tabular numerals), and defines our natural matte obsidian/zinc motorsport color system (`#111214` canvas, `#181A1E` cards, `#D93829` racing red, `#D4A039` brushed brass, `#4BCE97` sage green — replacing neon AI gradients). |
| `client/src/types.ts` | Frontend TypeScript types mirroring the server API contract. |
| `client/src/components/KartSprites.tsx` | Original, copyright-safe 3/4-angle arcade racing karts & superbikes (`Turbo GP Kart`, `Super Moto Bike`, `Marina Hydro Kart`, `Golden Rally Buggy`, `Kopi Nitro Kart`) **with expressive seated cartoon driver avatars** (`Red Cap Ace`, `Cyber Visor`, `Orchard Shades`, `Merlion Mascot`, `F1 Night Racer`), chunky tires, gold rims, and animated exhaust boost flames when `playerState === 'racing'`. |
| `client/src/components/LocationSearchInput.tsx` | Google Maps / OneMap SG-style autocomplete search box used for both **Your House / Starting Address** (with 1-tap `GPS` button) and **Searchable Meetup Finish Line** (postal codes, HDB blocks, MRT stations, bus stops, malls). |
| `client/src/utils/mapThemes.ts` | Live WebGL vector-tile theme painter for MapLibre GL supporting both **🌙 Night GP** (Singapore F1 night circuit: midnight navy land, neon-gold expressways, cyber-lit 3D buildings) and **☀️ Sunny Kart** (Mario-style sunlit circuit: turquoise water, lush green parks, yellow/asphalt highways, colorful height-graded 3D buildings) while keeping 100% of real Singapore roads, labels, MRT stations, and bus stops. |
| `client/src/components/SingaporeArcadeMap.tsx` | **3D Tilted Singapore Arcade Map** powered by MapLibre GL JS (`pitch: 58–60°`). Features instant **NIGHT GP / SUNNY KART** theme switching with real 3D extruded Singapore buildings, **60fps continuous kart interpolation (`requestAnimationFrame`)** along real road/MRT/foot polylines, color-coded **SG MRT station & Bus Stop layers** (`MRT & BUS STOPS: ON/OFF`), Home Start pins (`🏠`), transport-mode badges (`🚆 MRT`, `🚌 BUS`, `🚕 CAB`, `🚶 WALK`), checkered finish line, and camera toggles. |
| `client/src/components/CountdownOverlay.tsx` | Full-screen Mario Kart-style `3-2-1-CHIONG!` starting lights overlay with synthesized Web Audio API race beeps (no copyrighted sound files). |
| `client/src/components/RaceHUD.tsx` | Live Fairness Standings sidebar displaying rank, kart sprite, starting neighborhood, SG status badge, progress bar, personalized *Leave By* time, remaining km, ETA, and Mercy Shield indicator. |
| `client/src/components/CommentaryFeed.tsx` | Live Gemini AI Race Radio feed with `SINGLISH` / `ARCADE` style toggle, mute button, and one-tap audio replay for any commentary clip. |
| `client/src/components/ExcuseRecorder.tsx` | Voice Excuse Judge widget using browser `MediaRecorder` to capture audio and send base64 audio to `/api/rooms/:code/excuse` (plus text input and 1-tap Singapore quick excuses if mic access is unavailable). |
| `client/src/components/PodiumModal.tsx` | End-of-race Victory Podium showing top 3 finishers, points earned, the Gemini-generated **Last-Place Forfeit** card, and the cumulative **Squad Punctuality Leaderboard**. |
| `client/src/utils/telegram.ts` | Initializes `window.Telegram.WebApp` (auto-reads Telegram user ID, display name, and `?room=` / `start_param` deep link, expands viewport, triggers haptic feedback) with seamless browser fallback. |
| `client/src/utils/audioPlayer.ts` | Plays Gemini-returned WAV audio (`data:audio/wav;base64,...`) and automatically falls back to browser Web Speech API (`speechSynthesis`) when running without a Gemini key. |
| `client/src/App.tsx` & `client/src/main.tsx` | Main application orchestrating Lobby setup (Instant SG Demo Race, Friend Lobby, Room Code join), Socket.IO real-time sync, live browser GPS sharing (`watchPosition`), AI audio auto-playback, and race lifecycle transitions. |

---

## 3. Phase-by-Phase Verification Results

| Stage | What Was Tested | Result |
| :--- | :--- | :--- |
| **Stage 1** | `npm --prefix server test` — Fairness engine (`haversineKm`, `calculateLeaveByMs`, fairness ranking vs. proximity) & `RaceStore` lifecycle/leaderboard. | **PASS** (4/4 tests) |
| **Stage 2–5 (Backend)** | `npm --prefix server test && npm --prefix server run build` — Added WAV PCM header validation, Gemini commentary/excuse/forfeit tests, Telegram `/race` webhook test, and full TypeScript compilation. | **PASS** (7/7 tests, 0 TS errors) |
| **Stage 2–5 (Frontend)** | `npm --prefix client run build` — Strict TypeScript check (`tsc -b`) and Vite production bundle (`client/dist`). | **PASS** (0 errors) |
| **Stage 6 (End-to-End)** | Booted compiled `server/dist/index.js` serving `client/dist`, verified HTML delivery, `/api/health`, `/api/presets`, room creation, player join, demo race simulation with 5 racers moving, excuse judge Mercy Shield, and Telegram webhook `/race jewel`. | **PASS** |
