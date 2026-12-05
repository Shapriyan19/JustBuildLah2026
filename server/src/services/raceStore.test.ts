import assert from 'node:assert/strict';
import test from 'node:test';
import { RaceStore } from './raceStore.js';

test('RaceStore creates room, joins players, tracks finish & leaderboard', () => {
  const store = new RaceStore();
  const room = store.createRoom({ destinationId: 'bugis', targetMinutesFromNow: 20 });

  assert.equal(room.code.length, 5);
  assert.equal(room.destination.id, 'bugis');

  const { player: p1 } = store.joinRoom(room.code, {
    name: 'Priyan',
    kart: 'mrt',
    neighborhoodId: 'tampines',
  });
  const { player: p2 } = store.joinRoom(room.code, {
    name: 'Alex',
    kart: 'bus',
    neighborhoodId: 'jurong',
  });

  store.startRace(room.code);
  assert.equal(store.getRoom(room.code)?.status, 'racing');

  // Move p1 to Bugis finish line
  const res1 = store.updatePlayerLocation(room.code, p1.id, {
    lat: room.destination.lat,
    lng: room.destination.lng,
  });
  assert.equal(res1.justFinished, true);
  assert.equal(res1.raceJustCompleted, false);

  // Move p2 to Bugis finish line
  const res2 = store.updatePlayerLocation(room.code, p2.id, {
    lat: room.destination.lat,
    lng: room.destination.lng,
  });
  assert.equal(res2.justFinished, true);
  assert.equal(res2.raceJustCompleted, true);
  assert.equal(store.getRoom(room.code)?.status, 'finished');

  const board = store.getLeaderboard();
  assert.equal(board.length, 2);
  assert.equal(board[0].name, 'Priyan');
  assert.ok(board[0].totalPoints > board[1].totalPoints);
  assert.equal(board[1].lastPlaceCount, 1);
});

test('Staggered individual start times trigger notification and start ONLY that individual', () => {
  const store = new RaceStore();
  // Target arrival 90 minutes from now so both players start in waiting_to_leave
  const targetArrivalMs = Date.now() + 90 * 60_000;
  const room = store.createRoom({ destinationId: 'mbs', targetArrivalMs });

  const { player: farBus } = store.joinRoom(room.code, {
    name: 'Afiq',
    kart: 'bus',
    avatar: 'helmet',
    transportMode: 'bus',
    startAddress: 'Blk 731 Woodlands Circle',
    location: { lat: 1.4435, lng: 103.7981 },
  });

  const { player: nearCab } = store.joinRoom(room.code, {
    name: 'Priyan',
    kart: 'taxi',
    avatar: 'cap',
    transportMode: 'cab',
    startAddress: 'Blk 18 Tiong Bahru Rd',
    location: { lat: 1.2862, lng: 103.8271 },
  });

  assert.equal(farBus.playerState, 'waiting_to_leave');
  assert.equal(nearCab.playerState, 'waiting_to_leave');
  assert.ok(
    farBus.leaveByMs < nearCab.leaveByMs,
    'Woodlands bus commuter must have an earlier Leave-By start time than Tiong Bahru cab'
  );

  // Fast-forward clock to just past Afiq's Leave-By time (but still before Priyan's)
  const triggered = store.triggerDueDepartures(farBus.leaveByMs + 1000);
  assert.equal(triggered.length, 1);
  assert.equal(triggered[0].player.name, 'Afiq');
  assert.equal(triggered[0].player.playerState, 'racing');

  // Priyan should still be waiting_to_leave until his personal start time!
  const updatedPriyan = store.getRoom(room.code)!.players.find((p) => p.name === 'Priyan')!;
  assert.equal(updatedPriyan.playerState, 'waiting_to_leave');

  // Changing Priyan's start location to Jurong East updates his Leave-By time earlier
  const prevLeaveBy = updatedPriyan.leaveByMs;
  const moved = store.updatePlayerStartLocation(room.code, updatedPriyan.id, {
    location: { lat: 1.3396, lng: 103.7392 },
    startAddress: 'Blk 215 Jurong East St 21',
    transportMode: 'mrt',
  });
  assert.ok(moved.player.leaveByMs < prevLeaveBy, 'Moving further away should update Leave-By earlier');
});
