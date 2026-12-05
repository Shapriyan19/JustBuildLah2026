import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeTransportRoute,
  getAllMrtStations,
  pointAlongPath,
  searchSingaporePlaces,
} from './sgGeoService.js';

test('getAllMrtStations covers all 6 major Singapore MRT lines', () => {
  const stations = getAllMrtStations();
  const lines = new Set(stations.map((s) => s.line));
  assert.ok(stations.length >= 45);
  for (const line of ['NSL', 'EWL', 'NEL', 'CCL', 'DTL', 'TEL']) {
    assert.ok(lines.has(line as 'NSL'), `Missing MRT line ${line}`);
  }
});

test('computeTransportRoute builds smooth multi-point path for MRT and interpolates cleanly', async () => {
  const route = await computeTransportRoute(
    { lat: 1.3586, lng: 103.9462 }, // Tampines house
    { lat: 1.2834, lng: 103.8607 }, // MBS
    'mrt'
  );
  assert.equal(route.source, 'mrt_graph');
  assert.ok(route.path.length >= 20, 'Route should have enough points for smooth animation');

  const startPt = pointAlongPath(route.path, 0);
  const midPt = pointAlongPath(route.path, 0.5);
  const endPt = pointAlongPath(route.path, 1);

  assert.equal(startPt.lat, route.path[0].lat);
  assert.equal(endPt.lat, route.path[route.path.length - 1].lat);
  assert.ok(midPt.lat > 1.27 && midPt.lat < 1.37);
});

test('searchSingaporePlaces returns MRT/landmark matches even offline', async () => {
  const results = await searchSingaporePlaces('Bugis');
  assert.ok(results.length > 0);
  assert.ok(results.some((r) => r.name.toLowerCase().includes('bugis')));
});
