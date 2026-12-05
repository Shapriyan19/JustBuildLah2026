import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server as SocketIOServer } from 'socket.io';
import {
  SG_AVATARS,
  SG_DESTINATIONS,
  SG_KARTS,
  SG_NEIGHBORHOODS,
  SG_TRANSPORT_MODES,
} from './data/singapore.js';
import { demoSimulator } from './services/demoSimulator.js';
import { calculateLeaveByMs, estimateTravelMinutes, haversineKm } from './services/fairness.js';
import {
  generateCommentary,
  generateForfeit,
  isGeminiEnabled,
  judgeVoiceExcuse,
} from './services/geminiService.js';
import { raceStore } from './services/raceStore.js';
import {
  computeTransportRoute,
  getAllMrtStations,
  getNearbyBusStops,
  searchSingaporePlaces,
} from './services/sgGeoService.js';
import {
  handleTelegramWebhook,
  isTelegramEnabled,
  notifyRaceFinished,
  notifyTelegramGroup,
  type TelegramUpdate,
} from './services/telegramService.js';
import type {
  AvatarId,
  CommentaryStyle,
  KartId,
  LatLng,
  RaceRoom,
  SGDestination,
  TransportMode,
} from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 8080);

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

function broadcastRoom(room: RaceRoom): void {
  io.to(room.code).emit('room:updated', room);
}

// --- REST API ---

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'meetup-gp',
    geminiEnabled: isGeminiEnabled(),
    telegramEnabled: isTelegramEnabled(),
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/presets', (_req, res) => {
  res.json({
    destinations: SG_DESTINATIONS,
    neighborhoods: SG_NEIGHBORHOODS,
    karts: SG_KARTS,
    avatars: SG_AVATARS,
    transportModes: SG_TRANSPORT_MODES,
    geminiEnabled: isGeminiEnabled(),
    telegramEnabled: isTelegramEnabled(),
  });
});

app.post('/api/sg/estimate', (req, res) => {
  const { start, destination, targetArrivalMs, transportMode } = req.body as {
    start: LatLng;
    destination: LatLng;
    targetArrivalMs: number;
    transportMode: TransportMode;
  };
  if (!start || !destination) {
    res.status(400).json({ error: 'start and destination are required' });
    return;
  }
  const mode: TransportMode = transportMode || 'mrt';
  const distanceKm = Number(haversineKm(start, destination).toFixed(2));
  const estimatedMinutes = estimateTravelMinutes(distanceKm, mode);
  const target = targetArrivalMs || Date.now() + 30 * 60_000;
  const leaveByMs = calculateLeaveByMs(start, destination, target, mode);
  res.json({
    distanceKm,
    estimatedMinutes,
    leaveByMs,
    shouldLeaveNow: Date.now() >= leaveByMs,
  });
});

app.get('/api/sg/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    res.json({ results: [] });
    return;
  }
  const results = await searchSingaporePlaces(q);
  res.json({ results });
});

app.get('/api/sg/transit', async (req, res) => {
  const lat = Number(req.query.lat) || 1.3005;
  const lng = Number(req.query.lng) || 103.8557;
  const radius = Math.min(3000, Math.max(500, Number(req.query.radius) || 1800));
  const busStops = await getNearbyBusStops({ lat, lng }, radius);
  res.json({
    mrtStations: getAllMrtStations(),
    busStops,
  });
});

app.get('/api/leaderboard', (_req, res) => {
  res.json({ leaderboard: raceStore.getLeaderboard() });
});

app.post('/api/rooms', (req, res) => {
  try {
    const {
      title,
      destinationId,
      customDestination,
      targetArrivalMs,
      targetMinutesFromNow,
      commentaryStyle,
    } = req.body as {
      title?: string;
      destinationId?: string;
      customDestination?: SGDestination;
      targetArrivalMs?: number;
      targetMinutesFromNow?: number;
      commentaryStyle?: CommentaryStyle;
    };
    const room = raceStore.createRoom({
      title,
      destinationId,
      customDestination,
      targetArrivalMs,
      targetMinutesFromNow,
      commentaryStyle,
    });
    res.status(201).json({ room });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.get('/api/rooms/:code', (req, res) => {
  const room = raceStore.getRoom(req.params.code);
  if (!room) {
    res.status(404).json({ error: 'Race room not found' });
    return;
  }
  res.json({ room });
});

app.post('/api/rooms/:code/join', async (req, res) => {
  try {
    const {
      name,
      kart,
      avatar,
      transportMode,
      startAddress,
      neighborhoodId,
      location,
      telegramId,
    } = req.body as {
      name: string;
      kart: KartId;
      avatar?: AvatarId;
      transportMode?: TransportMode;
      startAddress?: string;
      neighborhoodId?: string;
      location?: LatLng;
      telegramId?: number;
    };
    const result = raceStore.joinRoom(req.params.code, {
      name,
      kart: kart || 'mrt',
      avatar: avatar || 'cap',
      transportMode,
      startAddress,
      neighborhoodId,
      location,
      telegramId,
    });

    // Compute real Singapore road/MRT/foot route polyline asynchronously
    const route = await computeTransportRoute(
      result.player.startLocation,
      { lat: result.room.destination.lat, lng: result.room.destination.lng },
      result.player.transportMode
    );
    raceStore.attachPlayerRoute(result.room.code, result.player.id, route.path, route.distanceKm);

    broadcastRoom(result.room);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.patch('/api/rooms/:code/players/:playerId/start-location', async (req, res) => {
  try {
    const { location, startAddress, transportMode } = req.body as {
      location: LatLng;
      startAddress: string;
      transportMode?: TransportMode;
    };
    const result = raceStore.updatePlayerStartLocation(req.params.code, req.params.playerId, {
      location,
      startAddress,
      transportMode,
    });
    const route = await computeTransportRoute(
      result.player.startLocation,
      { lat: result.room.destination.lat, lng: result.room.destination.lng },
      result.player.transportMode
    );
    raceStore.attachPlayerRoute(result.room.code, result.player.id, route.path, route.distanceKm);
    broadcastRoom(result.room);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/rooms/:code/players/:playerId/start-now', (req, res) => {
  try {
    const result = raceStore.startIndividualRace(req.params.code, req.params.playerId);
    broadcastRoom(result.room);
    io.to(result.room.code).emit('player:time_to_leave', {
      roomCode: result.room.code,
      playerId: result.player.id,
      playerName: result.player.name,
      destinationName: result.room.destination.name,
      transportMode: result.player.transportMode,
      leaveByMs: result.player.leaveByMs,
      message: `${result.player.name} just started their individual race to ${result.room.destination.name}!`,
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/rooms/:code/demo-bots', (req, res) => {
  try {
    const room = raceStore.spawnDemoBots(req.params.code);
    broadcastRoom(room);
    res.json({ room });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/rooms/:code/start', async (req, res) => {
  try {
    const { simulate } = (req.body || {}) as { simulate?: boolean };
    const code = req.params.code.toUpperCase();
    let room = raceStore.getRoom(code);
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }

    if (simulate) {
      room = raceStore.spawnDemoBots(code);
    }

    room = raceStore.startRace(code);
    broadcastRoom(room);

    if (simulate || room.isDemoMode) {
      // Demo simulator awaits the opening Gemini commentary BEFORE starting movement
      void demoSimulator.start(
        code,
        (updated) => broadcastRoom(updated),
        (finishedRoom) => {
          void notifyRaceFinished(finishedRoom);
        }
      );
    } else {
      void generateCommentary({ room, eventType: 'start' }).then((comment) => {
        raceStore.addCommentary(code, comment);
        broadcastRoom(room!);
      });
    }

    res.json({ room });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/rooms/:code/style', (req, res) => {
  try {
    const { style } = req.body as { style: CommentaryStyle };
    const room = raceStore.setCommentaryStyle(req.params.code, style);
    broadcastRoom(room);
    res.json({ room });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/rooms/:code/excuse', async (req, res) => {
  try {
    const code = req.params.code.toUpperCase();
    const room = raceStore.getRoom(code);
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    const { playerId, playerName, audioBase64, audioMimeType, textExcuse } = req.body as {
      playerId: string;
      playerName: string;
      audioBase64?: string;
      audioMimeType?: string;
      textExcuse?: string;
    };

    const excuse = await judgeVoiceExcuse({
      room,
      playerId,
      playerName,
      audioBase64,
      audioMimeType,
      textExcuse,
    });

    raceStore.addExcuse(code, excuse);
    raceStore.addCommentary(code, {
      id: `cm_${excuse.id}`,
      timestampMs: excuse.timestampMs,
      eventType: 'excuse',
      text: `${playerName} excuse (${excuse.rating}/10): ${excuse.verdict}`,
      speaker: 'Race Steward AI',
      audioBase64: excuse.audioBase64,
      audioMimeType: excuse.audioMimeType,
    });

    const updatedRoom = raceStore.getRoom(code)!;
    broadcastRoom(updatedRoom);
    res.json({ excuse, room: updatedRoom });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/telegram/webhook', async (req, res) => {
  try {
    const result = await handleTelegramWebhook(req.body as TelegramUpdate, (updated) => {
      broadcastRoom(updated);
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

// --- Socket.IO Real-Time Race Events ---

io.on('connection', (socket) => {
  socket.on('room:subscribe', (code: string) => {
    const upper = code.toUpperCase();
    socket.join(upper);
    const room = raceStore.getRoom(upper);
    if (room) {
      socket.emit('room:updated', room);
    }
  });

  socket.on(
    'player:location',
    async (payload: { code: string; playerId: string; location: LatLng }) => {
      try {
        const code = payload.code.toUpperCase();
        const result = raceStore.updatePlayerLocation(code, payload.playerId, payload.location);
        if (result.raceJustCompleted) {
          const forfeit = await generateForfeit(result.room);
          raceStore.setForfeit(code, forfeit);
          broadcastRoom(result.room);
          void notifyRaceFinished(result.room);

          void generateCommentary({
            room: result.room,
            eventType: 'finish',
            extraContext: `Forfeit for ${forfeit.loserName}: ${forfeit.forfeitDetail}`,
          }).then((finishComment) => {
            raceStore.addCommentary(code, finishComment);
            broadcastRoom(result.room);
          });
        } else {
          broadcastRoom(result.room);
          if (result.overtakeBy) {
            const comment = await generateCommentary({
              room: result.room,
              eventType: 'overtake',
              highlightPlayerName: result.overtakeBy.name,
            });
            raceStore.addCommentary(code, comment);
            broadcastRoom(result.room);
          }
        }
      } catch (err) {
        socket.emit('race:error', { message: (err as Error).message });
      }
    }
  );
});

// --- Staggered Individual Departure Scheduler (checks every 1s) ---
setInterval(() => {
  const dueDepartures = raceStore.triggerDueDepartures(Date.now());
  for (const { room, player, notification } of dueDepartures) {
    io.to(room.code).emit('player:time_to_leave', notification);
    broadcastRoom(room);

    // In Demo Mode, only generate spoken departure commentary for human players (not every bot)
    // so announcements never pile up or delay behind each other.
    if (!room.isDemoMode || !player.isBot) {
      void generateCommentary({
        room,
        eventType: 'departure',
        highlightPlayerName: player.name,
        extraContext: `${player.name} is leaving from ${player.startAreaName} via ${player.transportMode.toUpperCase()}`,
      }).then((comment) => {
        raceStore.addCommentary(room.code, comment);
        broadcastRoom(room);
      });
    }

    if (room.telegramChatId) {
      void notifyTelegramGroup(
        room.telegramChatId,
        `🚦 <b>${player.name}</b>, it's your Leave-By time! Head out via <b>${player.transportMode.toUpperCase()}</b> to reach <b>${room.destination.name}</b> on time!`
      );
    }
  }
}, 1000);

// --- Serve Built Client in Production (Cloud Run) ---
const clientDistPath = path.resolve(__dirname, '../../client/dist');
app.use(express.static(clientDistPath));
app.get('/{*splat}', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
    next();
    return;
  }
  res.sendFile(path.join(clientDistPath, 'index.html'), (err) => {
    if (err) {
      res.status(200).send('Meetup GP API is running. Build client/dist to serve the UI.');
    }
  });
});

server.listen(PORT, () => {
  console.log(`🏁 Meetup GP server listening on http://localhost:${PORT}`);
  console.log(`   Gemini AI: ${isGeminiEnabled() ? 'ENABLED' : 'FALLBACK MODE (set GEMINI_API_KEY)'}`);
  console.log(`   Telegram Bot: ${isTelegramEnabled() ? 'ENABLED' : 'OPTIONAL (set TELEGRAM_BOT_TOKEN)'}`);
});
