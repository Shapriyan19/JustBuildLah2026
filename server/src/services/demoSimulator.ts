import { DEMO_BOT_PROFILES } from '../data/singapore.js';
import type { RaceRoom } from '../types.js';
import { generateCommentary, generateForfeit } from './geminiService.js';
import { raceStore } from './raceStore.js';
import { computeTransportRoute, pointAlongPath } from './sgGeoService.js';

interface ActiveSimulation {
  timer: ReturnType<typeof setInterval>;
  tick: number;
  lateAlertSent: boolean;
  finalLapSent: boolean;
  lastOvertakeTick: number;
}

export class DemoSimulator {
  private active = new Map<string, ActiveSimulation>();

  async start(
    code: string,
    onRoomUpdated: (room: RaceRoom) => void,
    onRaceFinished?: (room: RaceRoom) => void
  ): Promise<void> {
    this.stop(code);

    // Pre-compute real road / MRT / walking polylines + staggered individual Leave By times
    const room = raceStore.getRoom(code);
    if (room) {
      await Promise.all(
        room.players.map(async (p) => {
          if (p.routePath.length <= 2) {
            const route = await computeTransportRoute(
              p.startLocation,
              { lat: room.destination.lat, lng: room.destination.lng },
              p.transportMode
            );
            raceStore.attachPlayerRoute(code, p.id, route.path, route.distanceKm);
          }
        })
      );
      raceStore.applyDemoStaggeredSchedule(code);
      onRoomUpdated(room);
    }

    const state: ActiveSimulation = {
      tick: 0,
      lateAlertSent: false,
      finalLapSent: false,
      lastOvertakeTick: -15,
      // 350ms server ticks paired with 60fps client interpolation = buttery smooth movement
      timer: setInterval(() => {
        void this.step(code, state, onRoomUpdated, onRaceFinished);
      }, 350),
    };

    this.active.set(code, state);
  }

  stop(code: string): void {
    const existing = this.active.get(code);
    if (existing) {
      clearInterval(existing.timer);
      this.active.delete(code);
    }
  }

  isRunning(code: string): boolean {
    return this.active.has(code);
  }

  private async step(
    code: string,
    state: ActiveSimulation,
    onRoomUpdated: (room: RaceRoom) => void,
    onRaceFinished?: (room: RaceRoom) => void
  ): Promise<void> {
    const room = raceStore.getRoom(code);
    if (!room || room.status !== 'racing') {
      this.stop(code);
      return;
    }

    state.tick += 1;
    let latestRoom = room;
    let overtakeLeaderName: string | undefined;
    let raceCompleted = false;

    for (const player of [...room.players]) {
      if (player.finishedAtMs !== undefined) continue;
      // Wait until this individual racer's personalized Leave By start time is triggered!
      if (player.playerState !== 'racing') continue;

      const botProfile = DEMO_BOT_PROFILES.find((b) => b.name === player.name);

      // Smooth incremental progress along the actual road/MRT/walk polyline
      const baseStep = botProfile ? 0.0155 * botProfile.speedFactor : 0.017;
      const wave = 1 + Math.sin(state.tick * 0.25 + player.name.length) * 0.16;
      const nextProgress = Math.min(1, (player.routeProgress ?? 0) + baseStep * wave);

      const nextPoint = pointAlongPath(player.routePath, nextProgress);

      const result = raceStore.updatePlayerLocation(code, player.id, nextPoint, nextProgress);
      latestRoom = result.room;
      if (result.overtakeBy) overtakeLeaderName = result.overtakeBy.name;
      if (result.raceJustCompleted) raceCompleted = true;
    }

    onRoomUpdated(latestRoom);

    // Rate-limited Gemini commentary on key moments
    if (overtakeLeaderName && state.tick - state.lastOvertakeTick >= 16 && !raceCompleted) {
      state.lastOvertakeTick = state.tick;
      const comment = await generateCommentary({
        room: latestRoom,
        eventType: 'overtake',
        highlightPlayerName: overtakeLeaderName,
      });
      raceStore.addCommentary(code, comment);
      onRoomUpdated(latestRoom);
    } else if (!state.lateAlertSent && state.tick === 10 && !raceCompleted) {
      state.lateAlertSent = true;
      const tailPlayer = latestRoom.players[latestRoom.players.length - 1];
      const comment = await generateCommentary({
        room: latestRoom,
        eventType: 'late_alert',
        highlightPlayerName: tailPlayer?.name,
        extraContext: `${tailPlayer?.name} (${tailPlayer?.transportMode.toUpperCase()}) is currently last (${tailPlayer?.statusBadge})`,
      });
      raceStore.addCommentary(code, comment);
      onRoomUpdated(latestRoom);
    } else if (!state.finalLapSent && latestRoom.players[0]?.progressPct >= 80 && !raceCompleted) {
      state.finalLapSent = true;
      const leader = latestRoom.players[0];
      const comment = await generateCommentary({
        room: latestRoom,
        eventType: 'final_lap',
        highlightPlayerName: leader?.name,
      });
      raceStore.addCommentary(code, comment);
      onRoomUpdated(latestRoom);
    }

    if (raceCompleted) {
      this.stop(code);
      const forfeit = await generateForfeit(latestRoom);
      raceStore.setForfeit(code, forfeit);
      const finishComment = await generateCommentary({
        room: latestRoom,
        eventType: 'finish',
        extraContext: `Forfeit assigned to ${forfeit.loserName}: ${forfeit.forfeitDetail}`,
      });
      raceStore.addCommentary(code, finishComment);
      onRoomUpdated(latestRoom);
      onRaceFinished?.(latestRoom);
    }
  }
}

export const demoSimulator = new DemoSimulator();
