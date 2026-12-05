import { randomBytes } from 'node:crypto';
import {
  DEMO_BOT_PROFILES,
  SG_DESTINATIONS,
  SG_NEIGHBORHOODS,
} from '../data/singapore.js';
import type {
  AvatarId,
  CommentaryItem,
  CommentaryStyle,
  DepartureNotification,
  ExcuseResult,
  ForfeitAssignment,
  KartId,
  LatLng,
  LeaderboardEntry,
  Player,
  RaceRoom,
  SGDestination,
  TransportMode,
} from '../types.js';
import {
  calculateLeaveByMs,
  evaluatePlayerFairness,
  haversineKm,
  isArrived,
  rankPlayersFairly,
} from './fairness.js';

export class RaceStore {
  private rooms = new Map<string, RaceRoom>();
  private leaderboard = new Map<string, LeaderboardEntry>();

  generateRoomCode(): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    const bytes = randomBytes(5);
    for (let i = 0; i < 5; i++) {
      code += alphabet[bytes[i] % alphabet.length];
    }
    return this.rooms.has(code) ? this.generateRoomCode() : code;
  }

  createRoom(options: {
    title?: string;
    destinationId?: string;
    customDestination?: SGDestination;
    targetArrivalMs?: number;
    targetMinutesFromNow?: number;
    commentaryStyle?: CommentaryStyle;
    telegramChatId?: number;
  }): RaceRoom {
    const destination =
      options.customDestination ??
      SG_DESTINATIONS.find((d) => d.id === options.destinationId) ??
      SG_DESTINATIONS[0];

    const nowMs = Date.now();
    const targetMinutes = Math.max(2, Math.min(720, options.targetMinutesFromNow ?? 25));
    const targetArrivalMs =
      options.targetArrivalMs && options.targetArrivalMs > nowMs + 60_000
        ? options.targetArrivalMs
        : nowMs + targetMinutes * 60_000;
    const code = this.generateRoomCode();

    const room: RaceRoom = {
      code,
      title: options.title?.trim() || `${destination.name} Grand Prix`,
      destination,
      targetArrivalMs,
      createdAtMs: nowMs,
      status: 'lobby',
      commentaryStyle: options.commentaryStyle ?? 'singlish',
      isDemoMode: false,
      telegramChatId: options.telegramChatId,
      players: [],
      commentary: [],
      excuses: [],
    };

    this.rooms.set(code, room);
    return room;
  }

  getRoom(code: string): RaceRoom | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  listRooms(): RaceRoom[] {
    return Array.from(this.rooms.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }

  joinRoom(
    code: string,
    input: {
      id?: string;
      name: string;
      kart: KartId;
      avatar?: AvatarId;
      transportMode?: TransportMode;
      startAddress?: string;
      neighborhoodId?: string;
      location?: LatLng;
      routePath?: LatLng[];
      telegramId?: number;
      isBot?: boolean;
    }
  ): { room: RaceRoom; player: Player } {
    const room = this.getRoom(code);
    if (!room) {
      throw new Error(`Race room ${code} not found`);
    }

    const mode: TransportMode =
      input.transportMode ??
      (input.kart === 'taxi' ? 'cab' : input.kart === 'bus' ? 'bus' : 'mrt');
    const avatar: AvatarId = input.avatar ?? 'cap';

    const existing = input.id
      ? room.players.find((p) => p.id === input.id)
      : room.players.find(
          (p) =>
            (input.telegramId && p.telegramId === input.telegramId) ||
            p.name.toLowerCase() === input.name.trim().toLowerCase()
        );

    if (existing) {
      existing.kart = input.kart;
      existing.avatar = avatar;
      existing.transportMode = mode;
      return { room, player: existing };
    }

    const neighborhood =
      SG_NEIGHBORHOODS.find((n) => n.id === input.neighborhoodId) ??
      SG_NEIGHBORHOODS[room.players.length % SG_NEIGHBORHOODS.length];

    const startLocation: LatLng = input.location ?? {
      lat: neighborhood.lat,
      lng: neighborhood.lng,
    };

    const destCoords = { lat: room.destination.lat, lng: room.destination.lng };
    const initialDistanceKm = Number(haversineKm(startLocation, destCoords).toFixed(2));
    const leaveByMs = calculateLeaveByMs(startLocation, destCoords, room.targetArrivalMs, mode);
    const nowMs = Date.now();
    const shouldStartNow = nowMs >= leaveByMs;

    let player: Player = {
      id: input.id ?? `p_${randomBytes(4).toString('hex')}`,
      name: input.name.trim() || 'SG Racer',
      kart: input.kart,
      avatar,
      transportMode: mode,
      telegramId: input.telegramId,
      isBot: input.isBot ?? false,
      startLocation,
      currentLocation: { ...startLocation },
      startAreaName: input.startAddress?.trim() || (input.location ? 'Home (Live GPS)' : neighborhood.name),
      corridor: neighborhood.corridor,
      routePath: input.routePath ?? [startLocation, destCoords],
      routeProgress: 0,
      initialDistanceKm,
      remainingDistanceKm: initialDistanceKm,
      leaveByMs,
      playerState: shouldStartNow ? 'racing' : 'waiting_to_leave',
      individualStartedAtMs: shouldStartNow ? nowMs : undefined,
      departureNotified: shouldStartNow,
      progressPct: 0,
      fairnessScore: 0,
      minutesDelta: 0,
      etaMinutes: 0,
      statusBadge: shouldStartNow ? 'Ready at Home' : 'Waiting for Leave Time',
      hasDeparted: false,
      rank: room.players.length + 1,
    };

    player = evaluatePlayerFairness(player, destCoords, room.targetArrivalMs, nowMs);
    room.players.push(player);
    room.players = rankPlayersFairly(room.players);

    const rankedPlayer = room.players.find((p) => p.id === player.id) ?? player;
    return { room, player: rankedPlayer };
  }

  updatePlayerStartLocation(
    code: string,
    playerId: string,
    input: {
      location: LatLng;
      startAddress: string;
      transportMode?: TransportMode;
    }
  ): { room: RaceRoom; player: Player } {
    const room = this.getRoom(code);
    if (!room) throw new Error(`Race room ${code} not found`);
    const idx = room.players.findIndex((p) => p.id === playerId);
    if (idx === -1) throw new Error(`Player ${playerId} not found`);

    const destCoords = { lat: room.destination.lat, lng: room.destination.lng };
    const nowMs = Date.now();
    const mode = input.transportMode ?? room.players[idx].transportMode;
    const initialDistanceKm = Number(haversineKm(input.location, destCoords).toFixed(2));
    const leaveByMs = calculateLeaveByMs(input.location, destCoords, room.targetArrivalMs, mode);
    const shouldStartNow = nowMs >= leaveByMs;

    let updated: Player = {
      ...room.players[idx],
      transportMode: mode,
      startLocation: { ...input.location },
      currentLocation: { ...input.location },
      startAreaName: input.startAddress,
      initialDistanceKm,
      remainingDistanceKm: initialDistanceKm,
      leaveByMs,
      playerState: shouldStartNow ? 'racing' : 'waiting_to_leave',
      individualStartedAtMs: shouldStartNow ? nowMs : undefined,
      departureNotified: shouldStartNow,
      routeProgress: 0,
    };

    updated = evaluatePlayerFairness(updated, destCoords, room.targetArrivalMs, nowMs);
    room.players[idx] = updated;
    room.players = rankPlayersFairly(room.players);

    return {
      room,
      player: room.players.find((p) => p.id === playerId) ?? updated,
    };
  }

  attachPlayerRoute(code: string, playerId: string, routePath: LatLng[], distanceKm?: number): void {
    const room = this.getRoom(code);
    if (!room) return;
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return;
    player.routePath = routePath;
    if (distanceKm && distanceKm > 0) {
      player.initialDistanceKm = distanceKm;
    }
  }

  spawnDemoBots(code: string): RaceRoom {
    const room = this.getRoom(code);
    if (!room) throw new Error(`Race room ${code} not found`);

    room.isDemoMode = true;
    for (const bot of DEMO_BOT_PROFILES) {
      const alreadyExists = room.players.some((p) => p.isBot && p.name === bot.name);
      if (!alreadyExists) {
        this.joinRoom(code, {
          name: bot.name,
          kart: bot.kart,
          avatar: bot.avatar,
          transportMode: bot.transportMode,
          startAddress: bot.houseAddress,
          location: bot.location,
          isBot: true,
        });
      }
    }
    return room;
  }

  /**
   * In Demo Mode, assigns proportional staggered start times based on each player's true travel time
   * so everyone aims to reach the destination at the SAME target finish time (~38s demo race).
   * Longest/slowest trip starts at t=0s; shorter/faster trips start proportionally later.
   */
  applyDemoStaggeredSchedule(code: string): RaceRoom {
    const room = this.getRoom(code);
    if (!room) throw new Error(`Race room ${code} not found`);

    const nowMs = Date.now();
    const maxEta = Math.max(1, ...room.players.map((p) => Math.max(5, p.etaMinutes)));
    const maxDelayWindowSec = 20; // Stagger window across the first 20s of a ~38s demo race

    room.players.forEach((p) => {
      const eta = Math.max(5, p.etaMinutes);
      // Shorter trip => larger delay so everyone converges on the finish line together!
      const ratio = Math.max(0, Math.min(1, (maxEta - eta) / maxEta));
      const delaySec = Math.round(ratio * maxDelayWindowSec);
      p.leaveByMs = nowMs + delaySec * 1000;
      p.playerState = delaySec === 0 ? 'racing' : 'waiting_to_leave';
      p.individualStartedAtMs = delaySec === 0 ? nowMs : undefined;
      p.departureNotified = delaySec === 0;

      // Make Chloe the realistic "chronically late" friend in Demo Mode:
      // she ignores her Leave-By alert for 8s (simulating leaving 7 mins late) and arrives late!
      if (p.isBot && p.name === 'Chloe') {
        p.demoLateDepartSec = 8;
        p.simulatedDelayMinutes = 7;
      } else {
        p.demoLateDepartSec = 0;
        p.simulatedDelayMinutes = 0;
      }
    });

    const destCoords = { lat: room.destination.lat, lng: room.destination.lng };
    room.players = rankPlayersFairly(
      room.players.map((p) => evaluatePlayerFairness(p, destCoords, room.targetArrivalMs, nowMs))
    );
    return room;
  }

  startIndividualRace(code: string, playerId: string): { room: RaceRoom; player: Player } {
    const room = this.getRoom(code);
    if (!room) throw new Error(`Race room ${code} not found`);
    const player = room.players.find((p) => p.id === playerId);
    if (!player) throw new Error(`Player ${playerId} not found`);

    const nowMs = Date.now();
    player.playerState = 'racing';
    player.individualStartedAtMs = nowMs;
    player.departureNotified = true;
    if (room.status === 'lobby') {
      room.status = 'racing';
      room.startedAtMs = nowMs;
    }

    const destCoords = { lat: room.destination.lat, lng: room.destination.lng };
    room.players = rankPlayersFairly(
      room.players.map((p) => evaluatePlayerFairness(p, destCoords, room.targetArrivalMs, nowMs))
    );
    return { room, player: room.players.find((p) => p.id === playerId) ?? player };
  }

  /**
   * Checks all active rooms for players whose personalized `leaveByMs` has been reached.
   * Automatically starts that individual's race and returns departure notifications to broadcast.
   */
  triggerDueDepartures(
    nowMs = Date.now()
  ): Array<{ room: RaceRoom; player: Player; notification: DepartureNotification }> {
    const triggered: Array<{
      room: RaceRoom;
      player: Player;
      notification: DepartureNotification;
    }> = [];

    for (const room of this.rooms.values()) {
      if (room.status === 'finished') continue;
      // Only auto-trigger staggered departures once room is scheduled/racing (or lobby with future schedule)
      if (room.status === 'lobby' && room.isDemoMode) continue;

      let roomChanged = false;
      const destCoords = { lat: room.destination.lat, lng: room.destination.lng };

      for (const player of room.players) {
        if (player.playerState === 'waiting_to_leave' && nowMs >= player.leaveByMs) {
          player.playerState = 'racing';
          player.individualStartedAtMs = nowMs;
          player.departureNotified = true;
          roomChanged = true;

          if (room.status === 'lobby') {
            room.status = 'racing';
            room.startedAtMs = nowMs;
          }

          const notification: DepartureNotification = {
            roomCode: room.code,
            playerId: player.id,
            playerName: player.name,
            destinationName: room.destination.name,
            transportMode: player.transportMode,
            leaveByMs: player.leaveByMs,
            message: `Time to leave, ${player.name}! Head out via ${player.transportMode.toUpperCase()} to reach ${room.destination.name} on time!`,
          };
          triggered.push({ room, player, notification });
        }
      }

      if (roomChanged) {
        room.players = rankPlayersFairly(
          room.players.map((p) => evaluatePlayerFairness(p, destCoords, room.targetArrivalMs, nowMs))
        );
      }
    }

    return triggered;
  }

  startRace(code: string): RaceRoom {
    const room = this.getRoom(code);
    if (!room) throw new Error(`Race room ${code} not found`);
    if (room.players.length === 0) {
      throw new Error('At least 1 racer is required to start');
    }

    room.status = 'racing';
    room.startedAtMs = Date.now();
    return room;
  }

  updatePlayerLocation(
    code: string,
    playerId: string,
    location: LatLng,
    routeProgress?: number
  ): {
    room: RaceRoom;
    player: Player;
    overtakeBy?: Player;
    justFinished: boolean;
    raceJustCompleted: boolean;
  } {
    const room = this.getRoom(code);
    if (!room) throw new Error(`Race room ${code} not found`);

    const prevLeaderId = room.players[0]?.id;
    const idx = room.players.findIndex((p) => p.id === playerId);
    if (idx === -1) throw new Error(`Player ${playerId} not found in room ${code}`);

    const destCoords = { lat: room.destination.lat, lng: room.destination.lng };
    const nowMs = Date.now();

    let player = {
      ...room.players[idx],
      currentLocation: { ...location },
      routeProgress: routeProgress ?? room.players[idx].routeProgress,
    };

    let justFinished = false;
    if (player.finishedAtMs === undefined && isArrived(location, destCoords)) {
      const finishedCount = room.players.filter((p) => p.finishedAtMs !== undefined).length;
      player.finishedAtMs = nowMs;
      player.finishOrder = finishedCount + 1;
      justFinished = true;
    }

    player = evaluatePlayerFairness(player, destCoords, room.targetArrivalMs, nowMs);
    room.players[idx] = player;
    room.players = rankPlayersFairly(room.players);

    const newLeader = room.players[0];
    const overtakeBy =
      prevLeaderId && newLeader && newLeader.id !== prevLeaderId ? newLeader : undefined;

    const allFinished =
      room.players.length > 0 && room.players.every((p) => p.finishedAtMs !== undefined);

    let raceJustCompleted = false;
    if (allFinished && room.status !== 'finished') {
      this.finalizeRace(room);
      raceJustCompleted = true;
    }

    const updatedPlayer = room.players.find((p) => p.id === playerId) ?? player;
    return { room, player: updatedPlayer, overtakeBy, justFinished, raceJustCompleted };
  }

  finalizeRace(room: RaceRoom): RaceRoom {
    room.status = 'finished';
    room.finishedAtMs = Date.now();
    room.players = rankPlayersFairly(room.players);

    const totalPlayers = room.players.length;
    const basePoints = [100, 75, 55, 40, 25, 15];

    room.players = room.players.map((p, index) => {
      const rankPoints = basePoints[index] ?? 10;
      const onTimeBonus = p.minutesDelta >= 0 ? 25 : 0;
      const totalAwarded = rankPoints + onTimeBonus;

      this.recordLeaderboardPoints(p, totalAwarded, index === totalPlayers - 1 && totalPlayers > 1);

      return {
        ...p,
        pointsAwarded: totalAwarded,
      };
    });

    return room;
  }

  private recordLeaderboardPoints(player: Player, points: number, isLastPlace: boolean): void {
    const key = player.telegramId ? `tg_${player.telegramId}` : player.name.toLowerCase();
    const existing = this.leaderboard.get(key) ?? {
      playerKey: key,
      name: player.name,
      kart: player.kart,
      totalPoints: 0,
      racesCompleted: 0,
      onTimeFinishes: 0,
      lastPlaceCount: 0,
    };

    existing.kart = player.kart;
    existing.totalPoints += points;
    existing.racesCompleted += 1;
    if (player.minutesDelta >= 0) existing.onTimeFinishes += 1;
    if (isLastPlace) existing.lastPlaceCount += 1;

    this.leaderboard.set(key, existing);
  }

  getLeaderboard(): LeaderboardEntry[] {
    return Array.from(this.leaderboard.values()).sort((a, b) => b.totalPoints - a.totalPoints);
  }

  addCommentary(code: string, item: CommentaryItem): RaceRoom {
    const room = this.getRoom(code);
    if (!room) throw new Error(`Race room ${code} not found`);
    room.commentary = [item, ...room.commentary].slice(0, 25);
    return room;
  }

  addExcuse(code: string, excuse: ExcuseResult): RaceRoom {
    const room = this.getRoom(code);
    if (!room) throw new Error(`Race room ${code} not found`);
    room.excuses = [excuse, ...room.excuses].slice(0, 15);

    if (excuse.mercyGranted) {
      const player = room.players.find((p) => p.id === excuse.playerId);
      if (player) {
        player.mercyShield = true;
        const destCoords = { lat: room.destination.lat, lng: room.destination.lng };
        const updated = evaluatePlayerFairness(player, destCoords, room.targetArrivalMs, Date.now());
        Object.assign(player, updated);
        room.players = rankPlayersFairly(room.players);
      }
    }
    return room;
  }

  setForfeit(code: string, forfeit: ForfeitAssignment): RaceRoom {
    const room = this.getRoom(code);
    if (!room) throw new Error(`Race room ${code} not found`);
    room.forfeit = forfeit;
    return room;
  }

  setCommentaryStyle(code: string, style: CommentaryStyle): RaceRoom {
    const room = this.getRoom(code);
    if (!room) throw new Error(`Race room ${code} not found`);
    room.commentaryStyle = style;
    return room;
  }

  /**
   * Finds the most recent active room for a given Telegram user ID (for Live Location updates).
   */
  findActiveRoomByTelegramId(telegramId: number): { room: RaceRoom; player: Player } | undefined {
    for (const room of this.listRooms()) {
      if (room.status === 'finished') continue;
      const player = room.players.find((p) => p.telegramId === telegramId);
      if (player) return { room, player };
    }
    return undefined;
  }
}

export const raceStore = new RaceStore();
