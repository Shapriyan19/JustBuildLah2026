import assert from 'node:assert/strict';
import test from 'node:test';
import { SG_DESTINATIONS, SG_NEIGHBORHOODS } from '../data/singapore.js';
import {
  calculateLeaveByMs,
  estimateTravelMinutes,
  evaluatePlayerFairness,
  haversineKm,
  rankPlayersFairly,
} from './fairness.js';
import type { Player } from '../types.js';

test('haversineKm computes realistic Singapore distance (Tampines to MBS)', () => {
  const tampines = SG_NEIGHBORHOODS.find((n) => n.id === 'tampines')!;
  const mbs = SG_DESTINATIONS.find((d) => d.id === 'mbs')!;
  const dist = haversineKm(tampines, mbs);
  assert.ok(dist > 10 && dist < 16, `Expected ~12km, got ${dist}`);
});

test('calculateLeaveByMs gives further players an earlier Leave By time', () => {
  const mbs = SG_DESTINATIONS.find((d) => d.id === 'mbs')!;
  const woodlands = SG_NEIGHBORHOODS.find((n) => n.id === 'woodlands')!;
  const tiongBahru = SG_NEIGHBORHOODS.find((n) => n.id === 'tiongbahru')!;
  const targetMs = Date.now() + 60 * 60_000;

  const leaveWoodlands = calculateLeaveByMs(woodlands, mbs, targetMs, 'mrt');
  const leaveTiongBahru = calculateLeaveByMs(tiongBahru, mbs, targetMs, 'mrt');

  assert.ok(
    leaveWoodlands < leaveTiongBahru,
    'Woodlands player should have an earlier Leave By time than Tiong Bahru player'
  );
  assert.ok(estimateTravelMinutes(12, 'taxi') < estimateTravelMinutes(12, 'bus'));
});

test('fairness ranking rewards on-time progress over raw proximity', () => {
  const mbs = SG_DESTINATIONS.find((d) => d.id === 'mbs')!;
  const nowMs = Date.now();
  const targetMs = nowMs + 15 * 60_000;

  const farPlayerMoving: Player = evaluatePlayerFairness(
    {
      id: 'p1',
      name: 'Far & Punctual',
      kart: 'mrt',
      avatar: 'cap',
      transportMode: 'mrt',
      startLocation: { lat: 1.3526, lng: 103.9447 },
      currentLocation: { lat: 1.3007, lng: 103.8817 }, // ~75% of the way to MBS
      startAreaName: 'Blk 412 Tampines St 41',
      corridor: 'PIE',
      routePath: [{ lat: 1.3526, lng: 103.9447 }, { lat: 1.2834, lng: 103.8607 }],
      routeProgress: 0.75,
      initialDistanceKm: 12.1,
      remainingDistanceKm: 3.0,
      leaveByMs: nowMs - 10 * 60_000,
      playerState: 'racing',
      progressPct: 0,
      fairnessScore: 0,
      minutesDelta: 0,
      etaMinutes: 0,
      statusBadge: '',
      hasDeparted: true,
      rank: 2,
    },
    mbs,
    targetMs,
    nowMs
  );

  const nearPlayerStillAtHome: Player = evaluatePlayerFairness(
    {
      id: 'p2',
      name: 'Near & Late',
      kart: 'bus',
      avatar: 'visor',
      transportMode: 'bus',
      startLocation: { lat: 1.2862, lng: 103.8271 },
      currentLocation: { lat: 1.2862, lng: 103.8271 }, // Still at home!
      startAreaName: 'Blk 55 Tiong Bahru Rd',
      corridor: 'Central',
      routePath: [{ lat: 1.2862, lng: 103.8271 }, { lat: 1.2834, lng: 103.8607 }],
      routeProgress: 0,
      initialDistanceKm: 3.7,
      remainingDistanceKm: 3.7,
      leaveByMs: nowMs - 5 * 60_000, // Past Leave By time
      playerState: 'racing',
      progressPct: 0,
      fairnessScore: 0,
      minutesDelta: 0,
      etaMinutes: 0,
      statusBadge: '',
      hasDeparted: false,
      rank: 1,
    },
    mbs,
    targetMs,
    nowMs
  );

  const ranked = rankPlayersFairly([nearPlayerStillAtHome, farPlayerMoving]);
  assert.equal(ranked[0].id, 'p1', 'Far player who is 75% done should beat nearby player still at home');
  assert.match(ranked[1].statusBadge, /Still at home/i);
});
