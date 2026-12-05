import { SG_KARTS, SG_TRANSPORT_MODES } from '../data/singapore.js';
import type { KartId, LatLng, Player, TransportMode } from '../types.js';

const EARTH_RADIUS_KM = 6371;
const ARRIVAL_THRESHOLD_KM = 0.12; // 120m counts as arrived at destination

export function haversineKm(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function getKartSpeedKmh(kart: KartId): number {
  const found = SG_KARTS.find((k) => k.id === kart);
  return found ? found.avgSpeedKmh : 32;
}

export function getTransportSpeedKmh(mode: TransportMode): number {
  const found = SG_TRANSPORT_MODES.find((t) => t.id === mode);
  return found ? found.avgSpeedKmh : 30;
}

/**
 * Estimates realistic Singapore travel time in minutes based on transport mode
 * (MRT, Bus, Walk, Cab) with realistic detour & wait buffers.
 */
export function estimateTravelMinutes(
  distanceKm: number,
  modeOrKart: TransportMode | KartId
): number {
  if (distanceKm <= ARRIVAL_THRESHOLD_KM) return 0;
  const isTransport = modeOrKart === 'mrt' || modeOrKart === 'bus' || modeOrKart === 'walk' || modeOrKart === 'cab';
  const speedKmh = isTransport
    ? getTransportSpeedKmh(modeOrKart)
    : getKartSpeedKmh(modeOrKart);
  const detourFactor = modeOrKart === 'walk' ? 1.15 : 1.25;
  const waitBuffer = modeOrKart === 'mrt' ? 3 : modeOrKart === 'bus' ? 4 : 0;
  const effectiveKm = distanceKm * detourFactor;
  return Math.max(1, Math.round((effectiveKm / speedKmh) * 60) + waitBuffer);
}

/**
 * Calculates a player's personalized "Leave By" timestamp so that friends living further away
 * or taking slower transport (e.g., Bus/Walk) compete fairly against friends taking a Cab.
 */
export function calculateLeaveByMs(
  startLocation: LatLng,
  destination: LatLng,
  targetArrivalMs: number,
  modeOrKart: TransportMode | KartId
): number {
  const distKm = haversineKm(startLocation, destination);
  const estMinutes = estimateTravelMinutes(distKm, modeOrKart);
  // Add a 3-minute SG buffer for HDB lifts/traffic lights
  return targetArrivalMs - (estMinutes + 3) * 60_000;
}

/**
 * Updates a player's fair punctuality metrics based on their current GPS position,
 * journey progress, and target arrival time.
 */
export function evaluatePlayerFairness(
  player: Player,
  destination: LatLng,
  targetArrivalMs: number,
  nowMs: number
): Player {
  const remainingKm = haversineKm(player.currentLocation, destination);
  const initialKm = Math.max(player.initialDistanceKm, remainingKm, 0.2);
  const traveledKm = Math.max(0, initialKm - remainingKm);

  const hasArrived = remainingKm <= ARRIVAL_THRESHOLD_KM || player.finishedAtMs !== undefined;
  const progressPct = hasArrived
    ? 100
    : Math.min(99, Math.max(0, Math.round((traveledKm / initialKm) * 100)));

  const hasDeparted = player.hasDeparted || traveledKm > 0.08 || hasArrived;
  const etaMinutes = hasArrived
    ? 0
    : estimateTravelMinutes(remainingKm, player.transportMode ?? player.kart);
  const projectedArrivalMs = hasArrived
    ? (player.finishedAtMs ?? nowMs)
    : nowMs + etaMinutes * 60_000;

  // Positive = ahead of target arrival time; Negative = projected late
  const rawMinutesDelta = Math.round((targetArrivalMs - projectedArrivalMs) / 60_000);
  const minutesDelta =
    player.simulatedDelayMinutes && player.simulatedDelayMinutes > 0
      ? -player.simulatedDelayMinutes
      : rawMinutesDelta;

  // Fair score combines:
  // 1) Progress % of their own trip (0..100)
  // 2) Punctuality bonus/penalty based on minutes ahead/behind target arrival (-40..+30)
  // 3) Departure discipline penalty ONLY if still at home PAST their personalized Leave By time
  // 4) Optional +6 mercy shield from Gemini Excuse Judge
  const waitingForScheduledStart = player.playerState === 'waiting_to_leave' && nowMs < player.leaveByMs;
  const punctualityBonus = waitingForScheduledStart
    ? 5
    : Math.max(-40, Math.min(30, minutesDelta * 2.5));
  const lateDeparturePenalty =
    !hasDeparted && (nowMs > player.leaveByMs + 2000 || (player.simulatedDelayMinutes ?? 0) > 0)
      ? -18
      : 0;
  const mercyBonus = player.mercyShield ? 6 : 0;
  const finishBonus = hasArrived ? 25 : 0;

  const fairnessScore = Math.round(
    (progressPct + punctualityBonus + lateDeparturePenalty + mercyBonus + finishBonus) * 10
  ) / 10;

  const statusBadge = deriveSGStatusBadge({
    hasArrived,
    hasDeparted,
    minutesDelta,
    progressPct,
    nowMs,
    leaveByMs: player.leaveByMs,
    corridor: player.corridor,
    transportMode: player.transportMode ?? 'mrt',
    playerState: player.playerState ?? 'racing',
  });

  return {
    ...player,
    remainingDistanceKm: Number(remainingKm.toFixed(2)),
    progressPct,
    hasDeparted,
    etaMinutes,
    minutesDelta,
    fairnessScore,
    statusBadge,
    playerState: hasArrived ? 'finished' : player.playerState ?? 'racing',
  };
}

function deriveSGStatusBadge(params: {
  hasArrived: boolean;
  hasDeparted: boolean;
  minutesDelta: number;
  progressPct: number;
  nowMs: number;
  leaveByMs: number;
  corridor: string;
  transportMode: TransportMode;
  playerState: Player['playerState'];
}): string {
  const {
    hasArrived,
    hasDeparted,
    minutesDelta,
    progressPct,
    nowMs,
    leaveByMs,
    transportMode,
    playerState,
  } = params;

  if (hasArrived) {
    return minutesDelta >= 0 ? 'Choped Table! (On Time)' : 'Reached Late — Sweating!';
  }
  if (playerState === 'waiting_to_leave' && nowMs < leaveByMs) {
    const secsLeft = Math.max(1, Math.ceil((leaveByMs - nowMs) / 1000));
    if (secsLeft >= 60) {
      return `Starts in ${Math.ceil(secsLeft / 60)}m (At Home)`;
    }
    return `Starts in ${secsLeft}s (Get Ready!)`;
  }
  if (!hasDeparted) {
    return nowMs > leaveByMs ? 'Time to leave! Still at home?!' : 'Ready at Home';
  }
  if (progressPct >= 85) {
    return 'Final Stretch! Reaching soon';
  }
  if (minutesDelta >= 3) {
    if (transportMode === 'mrt') return 'Cruising on MRT';
    if (transportMode === 'bus') return 'Smooth Bus Ride';
    if (transportMode === 'walk') return 'Power Walking!';
    return 'Smooth Cab on Expressway';
  }
  if (minutesDelta >= 0) {
    if (transportMode === 'mrt') return 'On MRT — On Schedule';
    if (transportMode === 'bus') return 'On Bus — On Schedule';
    if (transportMode === 'walk') return 'Walking on Schedule';
    return 'Cab Chionging on Time';
  }
  if (minutesDelta >= -5) {
    if (transportMode === 'mrt') return 'MRT Crowded Transfer';
    if (transportMode === 'bus') return 'Waiting at Bus Stop';
    if (transportMode === 'walk') return 'Traffic Light Delay';
    return 'ERP / Traffic Slowdown';
  }
  return transportMode === 'walk' ? 'Running Late — Jog lah!' : 'Heavy Jam — Risk of Forfeit!';
}

/**
 * Ranks players fairly: finished players first (by finishOrder), then active players by fairnessScore.
 */
export function rankPlayersFairly(players: Player[]): Player[] {
  const sorted = [...players].sort((a, b) => {
    if (a.finishOrder !== undefined && b.finishOrder !== undefined) {
      return a.finishOrder - b.finishOrder;
    }
    if (a.finishOrder !== undefined) return -1;
    if (b.finishOrder !== undefined) return 1;
    if (b.fairnessScore !== a.fairnessScore) {
      return b.fairnessScore - a.fairnessScore;
    }
    return b.progressPct - a.progressPct;
  });

  return sorted.map((p, idx) => ({
    ...p,
    rank: idx + 1,
  }));
}

export function isArrived(current: LatLng, destination: LatLng): boolean {
  return haversineKm(current, destination) <= ARRIVAL_THRESHOLD_KM;
}
