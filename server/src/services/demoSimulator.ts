import { DEMO_BOT_PROFILES } from '../data/singapore.js';
import type { CommentaryItem, ForfeitAssignment, RaceRoom } from '../types.js';
import { generateCommentary, generateForfeit } from './geminiService.js';
import { raceStore } from './raceStore.js';
import { computeTransportRoute, pointAlongPath } from './sgGeoService.js';

interface ActiveSimulation {
  timer: ReturnType<typeof setInterval>;
  startedAtMs: number;
  targetDemoFinishMs: number;
  tick: number;
  pausedForAI: boolean;
  lateAlertSent: boolean;
  finalLapSent: boolean;
  lastOvertakeTick: number;
  prefetchedFinish?: Promise<{
    loserId: string;
    forfeit: ForfeitAssignment;
    finishComment: CommentaryItem;
  }>;
}

const TICK_MS = 350;
const DEMO_RACE_DURATION_MS = 38_000;

export class DemoSimulator {
  private active = new Map<string, ActiveSimulation>();

  async start(
    code: string,
    onRoomUpdated: (room: RaceRoom) => void,
    onRaceFinished?: (room: RaceRoom) => void
  ): Promise<void> {
    this.stop(code);

    // 1. Pre-compute real road / MRT / walking polylines + wait for opening Gemini AI audio
    //    BEFORE karts start moving so the race never runs ahead of the API response!
    const room = raceStore.getRoom(code);
    if (!room) return;

    await Promise.all([
      ...room.players.map(async (p) => {
        if (p.routePath.length <= 2) {
          const route = await computeTransportRoute(
            p.startLocation,
            { lat: room.destination.lat, lng: room.destination.lng },
            p.transportMode
          );
          raceStore.attachPlayerRoute(code, p.id, route.path, route.distanceKm);
        }
      }),
      generateCommentary({ room, eventType: 'start' }).then((comment) => {
        raceStore.addCommentary(code, comment);
      }),
    ]);

    // Apply staggered schedule AFTER AI start commentary is ready so timers don't drift!
    raceStore.applyDemoStaggeredSchedule(code);
    onRoomUpdated(room);

    const startedAtMs = Date.now();
    const state: ActiveSimulation = {
      startedAtMs,
      targetDemoFinishMs: startedAtMs + DEMO_RACE_DURATION_MS,
      tick: 0,
      pausedForAI: false,
      lateAlertSent: false,
      finalLapSent: false,
      lastOvertakeTick: -15,
      timer: setInterval(() => {
        void this.step(code, state, onRoomUpdated, onRaceFinished);
      }, TICK_MS),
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

  /**
   * Pauses kart movement while awaiting a Gemini API response so the race stays 100% synced
   * with the commentary audio, then shifts targetDemoFinishMs by the pause duration.
   */
  private async runWhilePaused(state: ActiveSimulation, fn: () => Promise<void>): Promise<void> {
    state.pausedForAI = true;
    const pauseStart = Date.now();
    try {
      await fn();
    } finally {
      const pauseDuration = Date.now() - pauseStart;
      state.targetDemoFinishMs += pauseDuration;
      state.pausedForAI = false;
    }
  }

  private async step(
    code: string,
    state: ActiveSimulation,
    onRoomUpdated: (room: RaceRoom) => void,
    onRaceFinished?: (room: RaceRoom) => void
  ): Promise<void> {
    // Hold kart movement whenever waiting for a Gemini API response
    if (state.pausedForAI) return;

    const room = raceStore.getRoom(code);
    if (!room || room.status !== 'racing') {
      this.stop(code);
      return;
    }

    state.tick += 1;
    let latestRoom = room;
    let overtakeLeaderName: string | undefined;
    let raceCompleted = false;

    const nowMs = Date.now();
    for (const player of [...room.players]) {
      if (player.finishedAtMs !== undefined) continue;
      if (player.playerState !== 'racing') continue;

      // Simulate one friend (Chloe) leaving 7 mins late past her Leave-By alert
      const lateDepartMs = (player.demoLateDepartSec ?? 0) * 1000;
      if (lateDepartMs > 0 && nowMs < player.leaveByMs + lateDepartMs) {
        const res = raceStore.updatePlayerLocation(code, player.id, player.currentLocation, 0);
        latestRoom = res.room;
        continue;
      }

      const botProfile = DEMO_BOT_PROFILES.find((b) => b.name === player.name);
      const myStartMs = player.leaveByMs ?? state.startedAtMs;
      const allottedMs = Math.max(12_000, state.targetDemoFinishMs - myStartMs);
      const ticksToFinish = allottedMs / TICK_MS;
      const paceFactor = botProfile ? 0.90 + (botProfile.speedFactor - 0.78) * 0.42 : 1.03;
      const wave = 1 + Math.sin(state.tick * 0.25 + player.name.length) * 0.12;
      const baseStep = (1 / ticksToFinish) * paceFactor;
      const nextProgress = Math.min(1, (player.routeProgress ?? 0) + baseStep * wave);

      const nextPoint = pointAlongPath(player.routePath, nextProgress);

      const result = raceStore.updatePlayerLocation(code, player.id, nextPoint, nextProgress);
      latestRoom = result.room;
      if (result.overtakeBy) overtakeLeaderName = result.overtakeBy.name;
      if (result.raceJustCompleted) raceCompleted = true;
    }

    if (!raceCompleted) {
      onRoomUpdated(latestRoom);
    }

    // Pause kart ticks while Gemini generates commentary so audio & movement stay tightly in sync
    if (overtakeLeaderName && state.tick - state.lastOvertakeTick >= 22 && !raceCompleted) {
      state.lastOvertakeTick = state.tick;
      await this.runWhilePaused(state, async () => {
        const comment = await generateCommentary({
          room: latestRoom,
          eventType: 'overtake',
          highlightPlayerName: overtakeLeaderName,
        });
        raceStore.addCommentary(code, comment);
        onRoomUpdated(latestRoom);
      });
    } else if (!state.lateAlertSent && !raceCompleted) {
      const latePlayer = latestRoom.players.find(
        (p) => (p.demoLateDepartSec ?? 0) > 0 && p.playerState === 'racing' && !p.hasDeparted
      );
      if (latePlayer) {
        state.lateAlertSent = true;
        await this.runWhilePaused(state, async () => {
          const comment = await generateCommentary({
            room: latestRoom,
            eventType: 'late_alert',
            highlightPlayerName: latePlayer.name,
            extraContext: `${latePlayer.name} is STILL at home 7 minutes past their Leave-By time (${latePlayer.transportMode.toUpperCase()}) while everyone else is on the way!`,
          });
          raceStore.addCommentary(code, comment);
          onRoomUpdated(latestRoom);
        });
      }
    } else if (!state.finalLapSent && latestRoom.players[0]?.progressPct >= 82 && !raceCompleted) {
      state.finalLapSent = true;
      const leader = latestRoom.players[0];
      await this.runWhilePaused(state, async () => {
        const comment = await generateCommentary({
          room: latestRoom,
          eventType: 'final_lap',
          highlightPlayerName: leader?.name,
        });
        raceStore.addCommentary(code, comment);
        onRoomUpdated(latestRoom);
      });
    }

    // Pre-generate the Forfeit + Finish Voice Audio in the background once the 1st racer finishes!
    // By the time the last-place racer crosses the line 5-8s later, BOTH forfeit & audio are 0ms instant!
    const finishedCount = latestRoom.players.filter((p) => p.finishedAtMs !== undefined).length;
    if (!state.prefetchedFinish && !raceCompleted && finishedCount >= 1) {
      const predictedLoser = latestRoom.players[latestRoom.players.length - 1];
      if (predictedLoser) {
        const snapshotRoom = { ...latestRoom, players: [...latestRoom.players] };
        state.prefetchedFinish = (async () => {
          const forfeit = await generateForfeit(snapshotRoom);
          const finishComment = await generateCommentary({
            room: snapshotRoom,
            eventType: 'finish',
            extraContext: `Forfeit assigned to ${forfeit.loserName}: ${forfeit.forfeitDetail}`,
          });
          return { loserId: predictedLoser.id, forfeit, finishComment };
        })();
      }
    }

    if (raceCompleted) {
      this.stop(code);
      const actualLoser = latestRoom.players[latestRoom.players.length - 1];

      // Use pre-warmed Forfeit + Finish Audio if loser matches -> ZERO delay!
      let forfeit: ForfeitAssignment | undefined;
      let finishComment: CommentaryItem | undefined;

      if (state.prefetchedFinish) {
        try {
          const pre = await state.prefetchedFinish;
          if (!actualLoser || pre.loserId === actualLoser.id) {
            forfeit = pre.forfeit;
            finishComment = pre.finishComment;
          }
        } catch {
          // Fall through to fresh generation
        }
      }

      if (!forfeit) {
        forfeit = await generateForfeit(latestRoom);
      }
      raceStore.setForfeit(code, forfeit);

      if (finishComment) {
        raceStore.addCommentary(code, finishComment);
        onRoomUpdated(latestRoom);
        onRaceFinished?.(latestRoom);
      } else {
        onRoomUpdated(latestRoom);
        onRaceFinished?.(latestRoom);
        void generateCommentary({
          room: latestRoom,
          eventType: 'finish',
          extraContext: `Forfeit assigned to ${forfeit.loserName}: ${forfeit.forfeitDetail}`,
        }).then((comment) => {
          raceStore.addCommentary(code, comment);
          onRoomUpdated(latestRoom);
        });
      }
    }
  }
}

export const demoSimulator = new DemoSimulator();
