import { SG_DESTINATIONS, SG_NEIGHBORHOODS } from '../data/singapore.js';
import {
  FALLBACK_SG_BUS_STOPS,
  SG_MRT_STATIONS,
  type SGBusStop,
  type SGMrtStation,
} from '../data/sgMrtStations.js';
import type { LatLng, TransportMode } from '../types.js';
import { haversineKm } from './fairness.js';

export interface SGSearchResult {
  id: string;
  name: string;
  address: string;
  postalCode?: string;
  lat: number;
  lng: number;
  category: 'address' | 'mrt' | 'bus_stop' | 'landmark';
}

export interface RouteGeometryResult {
  path: LatLng[];
  distanceKm: number;
  durationMinutes: number;
  source: 'osrm' | 'mrt_graph' | 'interpolated';
}

const busStopCache = new Map<string, { ts: number; stops: SGBusStop[] }>();

/**
 * Searches ANY address, 6-digit postal code, HDB block, condo, MRT station, bus stop, or landmark
 * in Singapore using the official public OneMap SG Search API (no API key required),
 * combined with our local MRT/bus stop/landmark fallback.
 */
export async function searchSingaporePlaces(query: string): Promise<SGSearchResult[]> {
  const q = query.trim();
  if (!q) return [];

  const localMatches = searchLocalFallback(q);

  try {
    const url = `https://www.onemap.gov.sg/api/common/elastic/search?searchVal=${encodeURIComponent(q)}&returnGeom=Y&getAddrDetails=Y&pageNum=1`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (!res.ok) return localMatches;

    const data = (await res.json()) as {
      results?: Array<{
        SEARCHVAL?: string;
        BLK_NO?: string;
        ROAD_NAME?: string;
        BUILDING?: string;
        ADDRESS?: string;
        POSTAL?: string;
        LATITUDE?: string;
        LONGITUDE?: string;
      }>;
    };

    const oneMapResults: SGSearchResult[] = (data.results ?? [])
      .slice(0, 8)
      .filter((r) => r.LATITUDE && r.LONGITUDE)
      .map((r, idx) => {
        const name =
          r.BUILDING && r.BUILDING !== 'NIL'
            ? r.BUILDING
            : r.SEARCHVAL || `${r.BLK_NO ?? ''} ${r.ROAD_NAME ?? ''}`.trim();
        const lower = name.toLowerCase();
        const category: SGSearchResult['category'] = lower.includes('mrt')
          ? 'mrt'
          : lower.includes('bus')
            ? 'bus_stop'
            : 'address';

        return {
          id: `om_${idx}_${r.POSTAL || idx}`,
          name,
          address: r.ADDRESS || name,
          postalCode: r.POSTAL && r.POSTAL !== 'NIL' ? r.POSTAL : undefined,
          lat: Number(r.LATITUDE),
          lng: Number(r.LONGITUDE),
          category,
        };
      });

    if (oneMapResults.length > 0) {
      // Deduplicate with local MRT/landmark matches prioritized if exact
      const combined = [...localMatches.slice(0, 2), ...oneMapResults];
      const seen = new Set<string>();
      return combined
        .filter((item) => {
          const key = `${item.name.toLowerCase()}_${item.lat.toFixed(3)}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .slice(0, 10);
    }
  } catch {
    // Offline or timeout: seamlessly return local matches
  }

  return localMatches;
}

function searchLocalFallback(query: string): SGSearchResult[] {
  const lower = query.toLowerCase();
  const results: SGSearchResult[] = [];

  for (const d of SG_DESTINATIONS) {
    if (d.name.toLowerCase().includes(lower) || d.area.toLowerCase().includes(lower)) {
      results.push({
        id: `dest_${d.id}`,
        name: d.name,
        address: `${d.name}, ${d.area}, Singapore`,
        lat: d.lat,
        lng: d.lng,
        category: 'landmark',
      });
    }
  }

  for (const m of SG_MRT_STATIONS) {
    if (m.name.toLowerCase().includes(lower) || m.code.toLowerCase().includes(lower)) {
      results.push({
        id: `mrt_${m.code}`,
        name: `${m.name} (${m.code})`,
        address: `${m.name} — ${m.line} Line, Singapore`,
        lat: m.lat,
        lng: m.lng,
        category: 'mrt',
      });
    }
  }

  for (const b of FALLBACK_SG_BUS_STOPS) {
    if (b.name.toLowerCase().includes(lower) || b.code.includes(lower)) {
      results.push({
        id: `bus_${b.code}`,
        name: `${b.name} (Bus Stop ${b.code})`,
        address: `${b.road ?? 'Singapore'} — Stop ${b.code}`,
        lat: b.lat,
        lng: b.lng,
        category: 'bus_stop',
      });
    }
  }

  for (const n of SG_NEIGHBORHOODS) {
    if (n.name.toLowerCase().includes(lower)) {
      results.push({
        id: `nb_${n.id}`,
        name: `${n.name} Residential Area`,
        address: `${n.name}, ${n.corridor}, Singapore`,
        lat: n.lat,
        lng: n.lng,
        category: 'address',
      });
    }
  }

  return results.slice(0, 8);
}

/**
 * Fetches nearby Singapore bus stops via OpenStreetMap Overpass API (no API key needed)
 * with caching and instant fallback to curated SG bus stops.
 */
export async function getNearbyBusStops(center: LatLng, radiusMeters = 1800): Promise<SGBusStop[]> {
  const cacheKey = `${center.lat.toFixed(2)}_${center.lng.toFixed(2)}`;
  const cached = busStopCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 10 * 60_000) {
    return cached.stops;
  }

  try {
    const query = `[out:json][timeout:4];node["highway"="bus_stop"](around:${radiusMeters},${center.lat},${center.lng});out body 45;`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (res.ok) {
      const data = (await res.json()) as {
        elements?: Array<{
          id: number;
          lat: number;
          lon: number;
          tags?: { name?: string; ref?: string; 'asset_ref'?: string };
        }>;
      };

      const stops: SGBusStop[] = (data.elements ?? [])
        .filter((e) => e.lat && e.lon)
        .map((e) => ({
          code: e.tags?.ref || e.tags?.asset_ref || String(e.id).slice(-5),
          name: e.tags?.name || 'SG Bus Stop',
          lat: e.lat,
          lng: e.lon,
        }));

      if (stops.length > 0) {
        busStopCache.set(cacheKey, { ts: Date.now(), stops });
        return stops;
      }
    }
  } catch {
    // Fallback below
  }

  return FALLBACK_SG_BUS_STOPS;
}

export function getAllMrtStations(): SGMrtStation[] {
  return SG_MRT_STATIONS;
}

/**
 * Computes a realistic multi-point Singapore route polyline for smooth 60fps kart movement:
 * - For `cab`, `bus`, and `walk`: queries OSRM road/foot routing for real Singapore streets.
 * - For `mrt`: builds a smooth path connecting Home -> nearest MRT station -> intermediate MRT hub -> destination MRT -> Finish!
 * - Always falls back to a smooth multi-point curved path if offline.
 */
export async function computeTransportRoute(
  start: LatLng,
  destination: LatLng,
  mode: TransportMode
): Promise<RouteGeometryResult> {
  // MRT mode: route via nearest MRT stations for authentic SG rail feel
  if (mode === 'mrt') {
    const startMrt = findNearestMrt(start);
    const endMrt = findNearestMrt(destination);
    const waypoints: LatLng[] = [start];

    if (startMrt && haversineKm(start, startMrt) < 4) {
      waypoints.push({ lat: startMrt.lat, lng: startMrt.lng });
    }
    // Add an intermediate interchange station if start & end are far apart
    const midLat = (start.lat + destination.lat) / 2;
    const midLng = (start.lng + destination.lng) / 2;
    const midMrt = findNearestMrt({ lat: midLat, lng: midLng });
    if (
      midMrt &&
      midMrt.code !== startMrt?.code &&
      midMrt.code !== endMrt?.code &&
      haversineKm(start, destination) > 5
    ) {
      waypoints.push({ lat: midMrt.lat, lng: midMrt.lng });
    }
    if (endMrt && endMrt.code !== startMrt?.code && haversineKm(destination, endMrt) < 4) {
      waypoints.push({ lat: endMrt.lat, lng: endMrt.lng });
    }
    waypoints.push(destination);

    const smoothPath = densifyPath(waypoints, 40);
    const distKm = computePolylineKm(smoothPath);
    const durationMinutes = Math.max(3, Math.round((distKm / 36) * 60) + 4); // +4m platform wait
    return { path: smoothPath, distanceKm: distKm, durationMinutes, source: 'mrt_graph' };
  }

  // Cab / Bus / Walk: try OSRM real Singapore road/foot geometry
  try {
    const profile = mode === 'walk' ? 'foot' : 'driving';
    const url = `https://router.project-osrm.org/route/v1/${profile}/${start.lng},${start.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3200);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (res.ok) {
      const data = (await res.json()) as {
        routes?: Array<{
          distance: number;
          duration: number;
          geometry?: { coordinates: [number, number][] };
        }>;
      };
      const route = data.routes?.[0];
      if (route?.geometry?.coordinates && route.geometry.coordinates.length >= 2) {
        const rawPoints = route.geometry.coordinates.map(([lng, lat]) => ({ lat, lng }));
        const path = samplePath(rawPoints, 60);
        const distanceKm = Number((route.distance / 1000).toFixed(2));
        // Bus is slower than cab due to SG bus stops; walk uses OSRM foot duration
        const multiplier = mode === 'bus' ? 1.55 : mode === 'walk' ? 1.0 : 1.05;
        const durationMinutes = Math.max(1, Math.round((route.duration / 60) * multiplier));
        return { path, distanceKm, durationMinutes, source: 'osrm' };
      }
    }
  } catch {
    // Fall back to smooth curved path
  }

  const fallbackPath = buildSmoothFallbackPath(start, destination, 40);
  const distKm = computePolylineKm(fallbackPath);
  const speedByMode: Record<TransportMode, number> = {
    cab: 44,
    mrt: 36,
    bus: 22,
    walk: 5,
  };
  const durationMinutes = Math.max(1, Math.round((distKm / speedByMode[mode]) * 60));
  return { path: fallbackPath, distanceKm: distKm, durationMinutes, source: 'interpolated' };
}

function findNearestMrt(point: LatLng): SGMrtStation | undefined {
  let best: SGMrtStation | undefined;
  let bestDist = Infinity;
  for (const st of SG_MRT_STATIONS) {
    const d = haversineKm(point, st);
    if (d < bestDist) {
      bestDist = d;
      best = st;
    }
  }
  return best;
}

function densifyPath(waypoints: LatLng[], totalPoints: number): LatLng[] {
  if (waypoints.length < 2) return waypoints;
  const result: LatLng[] = [];
  const segCount = waypoints.length - 1;
  const ptsPerSeg = Math.max(4, Math.floor(totalPoints / segCount));

  for (let s = 0; s < segCount; s++) {
    const a = waypoints[s];
    const b = waypoints[s + 1];
    for (let i = 0; i < ptsPerSeg; i++) {
      const t = i / ptsPerSeg;
      result.push({
        lat: a.lat + (b.lat - a.lat) * t,
        lng: a.lng + (b.lng - a.lng) * t,
      });
    }
  }
  result.push(waypoints[waypoints.length - 1]);
  return result;
}

function samplePath(points: LatLng[], maxPoints: number): LatLng[] {
  if (points.length <= maxPoints) return points;
  const out: LatLng[] = [];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i++) {
    out.push(points[Math.round(i * step)]);
  }
  return out;
}

function buildSmoothFallbackPath(start: LatLng, end: LatLng, steps: number): LatLng[] {
  const out: LatLng[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const curve = Math.sin(t * Math.PI) * 0.004;
    out.push({
      lat: start.lat + (end.lat - start.lat) * t + curve * 0.4,
      lng: start.lng + (end.lng - start.lng) * t - curve * 0.3,
    });
  }
  return out;
}

export function computePolylineKm(points: LatLng[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineKm(points[i - 1], points[i]);
  }
  return Number(total.toFixed(2));
}

/**
 * Returns the exact interpolated LatLng at progress fraction `t` (0..1) along a route polyline.
 */
export function pointAlongPath(path: LatLng[], t: number): LatLng {
  if (path.length === 0) return { lat: 1.3521, lng: 103.8198 };
  if (path.length === 1 || t <= 0) return path[0];
  if (t >= 1) return path[path.length - 1];

  const exactIdx = t * (path.length - 1);
  const idx = Math.floor(exactIdx);
  const frac = exactIdx - idx;
  const a = path[idx];
  const b = path[Math.min(path.length - 1, idx + 1)];

  return {
    lat: a.lat + (b.lat - a.lat) * frac,
    lng: a.lng + (b.lng - a.lng) * frac,
  };
}
