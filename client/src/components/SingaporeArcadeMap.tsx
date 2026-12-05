import React, { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { Compass, Flag, Home, Moon, SlidersHorizontal, Sun, Train } from 'lucide-react';
import type { Player, SGBusStop, SGDestination, SGMrtStation, TransportMode } from '../types';
import { applySingaporeArcadeTheme, type MapThemeId } from '../utils/mapThemes';
import { getKartSvgMarkup } from './KartSprites';

interface Props {
  destination: SGDestination;
  players: Player[];
  currentPlayerId?: string;
}

const SINGAPORE_CENTER: [number, number] = [103.8198, 1.345];
const ARCADE_MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

const TRANSPORT_META: Record<TransportMode, { emoji: string; label: string; color: string }> = {
  mrt: { emoji: '🚆', label: 'MRT', color: '#22C55E' },
  bus: { emoji: '🚌', label: 'BUS', color: '#EF4444' },
  cab: { emoji: '🚕', label: 'CAB', color: '#38BDF8' },
  walk: { emoji: '🚶', label: 'WALK', color: '#F59E0B' },
};

function rankOrdinal(rank: number): string {
  if (rank === 1) return '1ST';
  if (rank === 2) return '2ND';
  if (rank === 3) return '3RD';
  return `${rank}TH`;
}

function shortName(name: string): string {
  const clean = name.trim();
  return clean.length > 10 ? `${clean.slice(0, 9)}…` : clean;
}

export const SingaporeArcadeMap: React.FC<Props> = ({
  destination,
  players,
  currentPlayerId,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const markerSigRef = useRef<Map<string, string>>(new Map());
  const homeMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const finishMarkerRef = useRef<maplibregl.Marker | null>(null);
  const hasFittedBoundsRef = useRef(false);

  // 60fps continuous interpolation refs
  const targetCoordsRef = useRef<Map<string, [number, number]>>(new Map());
  const visualCoordsRef = useRef<Map<string, [number, number]>>(new Map());

  const [mapTheme, setMapTheme] = useState<MapThemeId>('night');
  // Off by default so routes and karts are clean & uncluttered; toggleable via Filter pill!
  const [showMrt, setShowMrt] = useState(false);
  const [showBusStops, setShowBusStops] = useState(false);
  const [showHomes, setShowHomes] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  // 1. Initialize Lightweight MapLibre Singapore Map (Starts Zoomed Out showing full paths!)
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: ARCADE_MAP_STYLE,
      center: SINGAPORE_CENTER,
      zoom: 11.1,
      pitch: 20,
      bearing: 0,
      maxPitch: 60,
      fadeDuration: 150,
      attributionControl: { compact: true },
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'bottom-right');

    map.on('load', () => {
      // Crisp, lightweight 2-pass route polylines (no heavy GPU line-blur)
      map.addSource('race-routes', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'race-routes-casing',
        type: 'line',
        source: 'race-routes',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#090b0f',
          'line-width': 6.5,
          'line-opacity': 0.85,
        },
      });

      map.addLayer({
        id: 'race-routes-line',
        type: 'line',
        source: 'race-routes',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 3.5,
          'line-opacity': 0.95,
        },
      });

      // Optional Singapore MRT Stations Layer (hidden by default until toggled ON)
      map.addSource('sg-mrt', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'sg-mrt-dots',
        type: 'circle',
        source: 'sg-mrt',
        layout: { visibility: 'none' },
        paint: {
          'circle-radius': 4.5,
          'circle-color': ['get', 'color'],
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#ffffff',
        },
      });

      map.addLayer({
        id: 'sg-mrt-labels',
        type: 'symbol',
        source: 'sg-mrt',
        minzoom: 12,
        layout: {
          visibility: 'none',
          'text-field': ['concat', ['get', 'code'], ' ', ['get', 'shortName']],
          'text-size': 10,
          'text-offset': [0, 1.1],
          'text-anchor': 'top',
        },
        paint: {
          'text-color': '#f4f4f5',
          'text-halo-color': '#0d1117',
          'text-halo-width': 1.2,
        },
      });

      // Optional Singapore Bus Stops Layer (hidden by default until toggled ON)
      map.addSource('sg-bus-stops', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'sg-bus-dots',
        type: 'circle',
        source: 'sg-bus-stops',
        minzoom: 12.5,
        layout: { visibility: 'none' },
        paint: {
          'circle-radius': 3.2,
          'circle-color': '#f43f5e',
          'circle-stroke-width': 1,
          'circle-stroke-color': '#0d1117',
        },
      });

      setMapReady(true);
    });

    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current.clear();
      markerSigRef.current.clear();
      homeMarkersRef.current.forEach((m) => m.remove());
      homeMarkersRef.current.clear();
      finishMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // 2. Apply Clean Lightweight Theme (3D buildings appear automatically when zoomed in >= 14.5)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    applySingaporeArcadeTheme(map, mapTheme);
  }, [mapTheme, mapReady]);

  // 3. Lazy-load Transit Data ONLY when user turns MRT or Bus Stops filter ON
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const mrtVis = showMrt ? 'visible' : 'none';
    const busVis = showBusStops ? 'visible' : 'none';
    if (map.getLayer('sg-mrt-dots')) map.setLayoutProperty('sg-mrt-dots', 'visibility', mrtVis);
    if (map.getLayer('sg-mrt-labels')) map.setLayoutProperty('sg-mrt-labels', 'visibility', mrtVis);
    if (map.getLayer('sg-bus-dots')) map.setLayoutProperty('sg-bus-dots', 'visibility', busVis);

    if (!showMrt && !showBusStops) return;

    void fetch(`/api/sg/transit?lat=${destination.lat}&lng=${destination.lng}&radius=2200`)
      .then((r) => r.json())
      .then((data: { mrtStations: SGMrtStation[]; busStops: SGBusStop[] }) => {
        const mrtSource = map.getSource('sg-mrt') as maplibregl.GeoJSONSource | undefined;
        if (mrtSource) {
          mrtSource.setData({
            type: 'FeatureCollection',
            features: (data.mrtStations ?? []).map((s) => ({
              type: 'Feature',
              properties: {
                code: s.code,
                shortName: s.name.replace(' MRT', ''),
                color: s.color,
              },
              geometry: { type: 'Point', coordinates: [s.lng, s.lat] },
            })),
          });
        }

        const busSource = map.getSource('sg-bus-stops') as maplibregl.GeoJSONSource | undefined;
        if (busSource) {
          busSource.setData({
            type: 'FeatureCollection',
            features: (data.busStops ?? []).map((b) => ({
              type: 'Feature',
              properties: { code: b.code, name: b.name },
              geometry: { type: 'Point', coordinates: [b.lng, b.lat] },
            })),
          });
        }
      })
      .catch(() => {});
  }, [showMrt, showBusStops, destination.lat, destination.lng, mapReady]);

  // 4. Lightweight 60fps Continuous Kart Glide
  useEffect(() => {
    let rafId = 0;

    const animate = () => {
      for (const [id, target] of targetCoordsRef.current.entries()) {
        const marker = markersRef.current.get(id);
        if (!marker) continue;

        const current = visualCoordsRef.current.get(id) ?? target;
        const dLng = target[0] - current[0];
        const dLat = target[1] - current[1];
        if (Math.abs(dLng) < 1e-6 && Math.abs(dLat) < 1e-6) continue;

        const nextLng = current[0] + dLng * 0.16;
        const nextLat = current[1] + dLat * 0.16;

        visualCoordsRef.current.set(id, [nextLng, nextLat]);
        marker.setLngLat([nextLng, nextLat]);
      }

      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // 5. Finish Line Marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    finishMarkerRef.current?.remove();

    const el = document.createElement('div');
    el.className = 'flex flex-col items-center pointer-events-none';
    el.innerHTML = `
      <div class="px-2.5 py-1 rounded-full bg-[#D4A039] text-[#111214] font-arcade font-bold text-[11px] shadow-md border border-[#111214] whitespace-nowrap flex items-center gap-1">
        <span>🏁</span>
        <span>${destination.name}</span>
      </div>
      <div class="w-6 h-2.5 bg-checkered border border-[#111214] rounded-sm mt-0.5"></div>
    `;

    finishMarkerRef.current = new maplibregl.Marker({ element: el, anchor: 'bottom' })
      .setLngLat([destination.lng, destination.lat])
      .addTo(map);
  }, [destination]);

  // 6. Sync Karts, Route Polylines, Optional Home Pins, and Auto-Fit Zoomed-Out Route Overview
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const activeIds = new Set(players.map((p) => p.id));

    for (const [id, marker] of markersRef.current.entries()) {
      if (!activeIds.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
        markerSigRef.current.delete(id);
        targetCoordsRef.current.delete(id);
        visualCoordsRef.current.delete(id);
      }
    }

    // Manage optional Home Start pins
    if (!showHomes) {
      homeMarkersRef.current.forEach((m) => m.remove());
      homeMarkersRef.current.clear();
    } else {
      for (const [id, hm] of homeMarkersRef.current.entries()) {
        if (!activeIds.has(id)) {
          hm.remove();
          homeMarkersRef.current.delete(id);
        }
      }
    }

    for (const player of players) {
      const isMe = player.id === currentPlayerId;
      const mode = TRANSPORT_META[player.transportMode ?? 'mrt'];
      const isRacing = player.playerState === 'racing';
      const isWaiting = player.playerState === 'waiting_to_leave';

      const targetCoord: [number, number] = [
        player.currentLocation.lng,
        player.currentLocation.lat,
      ];
      targetCoordsRef.current.set(player.id, targetCoord);

      // Only rebuild marker HTML when rank/state/mode actually changes (huge mobile perf win!)
      const sig = `${player.rank}|${player.name}|${player.kart}|${player.avatar}|${player.transportMode}|${player.playerState}|${isMe}`;
      const prevSig = markerSigRef.current.get(player.id);

      let marker = markersRef.current.get(player.id);
      if (!marker || prevSig !== sig) {
        const rankBg = isMe
          ? 'bg-[#D93829] text-white'
          : player.rank === 1
            ? 'bg-[#D4A039] text-[#111214]'
            : 'bg-[#181A1E]/95 text-zinc-100';

        const markerHtml = `
          <div class="flex flex-col items-center select-none ${isMe ? 'z-20' : 'z-10'}">
            <div class="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-arcade font-bold border border-black/80 ${rankBg} whitespace-nowrap shadow">
              <span>${isWaiting ? '⏱' : rankOrdinal(player.rank)}</span>
              <span>${shortName(player.name)}</span>
              <span class="opacity-80">${mode.emoji}</span>
            </div>
            <div class="${isRacing ? 'animate-kart' : 'opacity-80'}">
              ${getKartSvgMarkup(player.kart, isMe ? 50 : 42, player.avatar ?? 'cap', isRacing)}
            </div>
          </div>
        `;

        markerSigRef.current.set(player.id, sig);
        if (!marker) {
          const el = document.createElement('div');
          el.innerHTML = markerHtml;
          visualCoordsRef.current.set(player.id, targetCoord);
          marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
            .setLngLat(targetCoord)
            .addTo(map);
          markersRef.current.set(player.id, marker);
        } else {
          marker.getElement().innerHTML = markerHtml;
        }
      }

      if (showHomes && !homeMarkersRef.current.has(player.id)) {
        const homeEl = document.createElement('div');
        homeEl.className = 'pointer-events-none';
        homeEl.innerHTML = `
          <div class="px-1.5 py-0.5 rounded bg-[#14161A]/90 border border-[#323640] text-[9px] text-zinc-300 whitespace-nowrap">
            🏠 ${shortName(player.name)}
          </div>
        `;
        const hm = new maplibregl.Marker({ element: homeEl, anchor: 'center' })
          .setLngLat([player.startLocation.lng, player.startLocation.lat])
          .addTo(map);
        homeMarkersRef.current.set(player.id, hm);
      }
    }

    // Update clean route polylines
    if (mapReady && map.getSource('race-routes')) {
      const features = players.map((p) => {
        const coords =
          p.routePath && p.routePath.length >= 2
            ? p.routePath.map((pt) => [pt.lng, pt.lat])
            : [
                [p.currentLocation.lng, p.currentLocation.lat],
                [destination.lng, destination.lat],
              ];
        return {
          type: 'Feature' as const,
          properties: {
            color: TRANSPORT_META[p.transportMode ?? 'mrt'].color,
          },
          geometry: {
            type: 'LineString' as const,
            coordinates: coords,
          },
        };
      });

      (map.getSource('race-routes') as maplibregl.GeoJSONSource).setData({
        type: 'FeatureCollection',
        features,
      });

      // Auto-fit once so user immediately sees EVERY player's complete route path in zoomed-out view!
      if (!hasFittedBoundsRef.current && players.length > 0) {
        hasFittedBoundsRef.current = true;
        const bounds = new maplibregl.LngLatBounds();
        bounds.extend([destination.lng, destination.lat]);
        for (const p of players) {
          bounds.extend([p.startLocation.lng, p.startLocation.lat]);
          bounds.extend([p.currentLocation.lng, p.currentLocation.lat]);
        }
        map.fitBounds(bounds, {
          padding: { top: 135, bottom: 95, left: 40, right: 40 },
          maxZoom: 13.2,
          pitch: 20,
          duration: 600,
        });
      }
    }
  }, [players, destination, currentPlayerId, mapReady, showHomes]);

  const fitAllRoutes = () => {
    const map = mapRef.current;
    if (!map) return;
    const bounds = new maplibregl.LngLatBounds();
    bounds.extend([destination.lng, destination.lat]);
    for (const p of players) {
      bounds.extend([p.currentLocation.lng, p.currentLocation.lat]);
      bounds.extend([p.startLocation.lng, p.startLocation.lat]);
    }
    map.fitBounds(bounds, {
      padding: { top: 135, bottom: 95, left: 40, right: 40 },
      maxZoom: 13.2,
      pitch: 15,
      bearing: 0,
      duration: 600,
    });
  };

  // Zooming into Finish Line (>= 15.2) smoothly reveals themed 3D Singapore buildings!
  const zoomTo3dFinish = () => {
    mapRef.current?.easeTo({
      center: [destination.lng, destination.lat],
      zoom: 15.4,
      pitch: 58,
      bearing: -15,
      duration: 700,
    });
  };

  const activeFiltersCount = (showMrt ? 1 : 0) + (showBusStops ? 1 : 0) + (showHomes ? 1 : 0);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0d1117]">
      <div ref={containerRef} className="w-full h-full" />

      {/* Clean Single-Row Map Controls Bar (Positioned safely below Floating Top Header) */}
      <div className="absolute top-[74px] left-3 right-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-1.5 flex-wrap pointer-events-auto">
          <div className="flex rounded-full bg-[#14161A]/90 border border-[#323640] p-0.5 backdrop-blur-md shadow">
            <button
              type="button"
              onClick={() => setMapTheme('night')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
                mapTheme === 'night'
                  ? 'bg-zinc-100 text-[#111214]'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Moon className="w-3 h-3" />
              Night
            </button>
            <button
              type="button"
              onClick={() => setMapTheme('sunny')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
                mapTheme === 'sunny'
                  ? 'bg-zinc-100 text-[#111214]'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Sun className="w-3 h-3" />
              Sunny
            </button>
          </div>

          <button
            type="button"
            onClick={fitAllRoutes}
            className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#14161A]/90 hover:bg-[#1E2128] border border-[#323640] text-zinc-200 text-[11px] font-medium backdrop-blur-md shadow cursor-pointer"
          >
            <Compass className="w-3 h-3 text-zinc-400" />
            Routes
          </button>

          <button
            type="button"
            onClick={zoomTo3dFinish}
            className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#14161A]/90 hover:bg-[#1E2128] border border-[#323640] text-zinc-200 text-[11px] font-medium backdrop-blur-md shadow cursor-pointer"
          >
            <Flag className="w-3 h-3 text-[#D4A039]" />
            3D Finish
          </button>

          {/* Compact Layer Filter Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setFilterOpen(!filterOpen)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium backdrop-blur-md shadow cursor-pointer border transition-colors ${
                activeFiltersCount > 0 || filterOpen
                  ? 'bg-zinc-100 border-zinc-100 text-[#111214]'
                  : 'bg-[#14161A]/90 border-[#323640] text-zinc-200 hover:bg-[#1E2128]'
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" />
              Layers{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}
            </button>

            {filterOpen && (
              <div className="absolute left-0 mt-1.5 w-44 rounded-xl bg-[#181A1E]/95 backdrop-blur-md border border-[#323640] p-2 shadow-2xl space-y-1">
                <button
                  type="button"
                  onClick={() => setShowMrt(!showMrt)}
                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[#22252B] flex items-center justify-between text-xs text-zinc-200 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Train className="w-3.5 h-3.5 text-[#4BCE97]" />
                    MRT Stations
                  </span>
                  <span className={`text-[10px] font-semibold ${showMrt ? 'text-[#4BCE97]' : 'text-zinc-500'}`}>
                    {showMrt ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowBusStops(!showBusStops)}
                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[#22252B] flex items-center justify-between text-xs text-zinc-200 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#f43f5e] inline-block ml-0.5" />
                    Bus Stops
                  </span>
                  <span className={`text-[10px] font-semibold ${showBusStops ? 'text-[#4BCE97]' : 'text-zinc-500'}`}>
                    {showBusStops ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowHomes(!showHomes)}
                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[#22252B] flex items-center justify-between text-xs text-zinc-200 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Home className="w-3.5 h-3.5 text-zinc-400" />
                    Home Pins
                  </span>
                  <span className={`text-[10px] font-semibold ${showHomes ? 'text-[#4BCE97]' : 'text-zinc-500'}`}>
                    {showHomes ? 'ON' : 'OFF'}
                  </span>
                </button>

                <p className="px-2 pt-1 text-[10px] text-zinc-500 border-t border-[#262932]">
                  Zoom in or tap 3D Finish to see 3D buildings.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
