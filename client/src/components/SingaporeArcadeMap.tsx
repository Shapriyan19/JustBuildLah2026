import React, { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { Compass, Eye, Flag, Moon, Sun, Train } from 'lucide-react';
import type { Player, SGBusStop, SGDestination, SGMrtStation, TransportMode } from '../types';
import { applySingaporeArcadeTheme, type MapThemeId } from '../utils/mapThemes';
import { getKartSvgMarkup, KART_COLORS } from './KartSprites';

interface Props {
  destination: SGDestination;
  players: Player[];
  currentPlayerId?: string;
}

const SINGAPORE_CENTER: [number, number] = [103.8198, 1.3521];
const ARCADE_MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

const TRANSPORT_META: Record<TransportMode, { emoji: string; label: string; color: string }> = {
  mrt: { emoji: '🚆', label: 'MRT', color: '#00E5A0' },
  bus: { emoji: '🚌', label: 'BUS', color: '#FF3D5A' },
  cab: { emoji: '🚕', label: 'CAB', color: '#00B2FF' },
  walk: { emoji: '🚶', label: 'WALK', color: '#FFD23F' },
};

function rankOrdinal(rank: number): string {
  if (rank === 1) return '1ST';
  if (rank === 2) return '2ND';
  if (rank === 3) return '3RD';
  return `${rank}TH`;
}

export const SingaporeArcadeMap: React.FC<Props> = ({
  destination,
  players,
  currentPlayerId,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const homeMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const finishMarkerRef = useRef<maplibregl.Marker | null>(null);

  // Smooth 60fps continuous interpolation targets & current visual positions
  const targetCoordsRef = useRef<Map<string, [number, number]>>(new Map());
  const visualCoordsRef = useRef<Map<string, [number, number]>>(new Map());

  const [cameraMode, setCameraMode] = useState<'3d' | 'overview'>('3d');
  const [mapTheme, setMapTheme] = useState<MapThemeId>('night');
  const [showTransit, setShowTransit] = useState(true);
  const [mapReady, setMapReady] = useState(false);

  // 1. Initialize MapLibre 3D Singapore Map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: ARCADE_MAP_STYLE,
      center: [destination.lng || SINGAPORE_CENTER[0], destination.lat || SINGAPORE_CENTER[1]],
      zoom: 14.2,
      pitch: 62,
      bearing: -18,
      attributionControl: { compact: true },
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'bottom-right');

    map.on('load', () => {
      // Real Road / MRT / Walk Route Polylines
      map.addSource('race-routes', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'race-routes-glow',
        type: 'line',
        source: 'race-routes',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 7,
          'line-opacity': 0.28,
          'line-blur': 4,
        },
      });

      map.addLayer({
        id: 'race-routes-line',
        type: 'line',
        source: 'race-routes',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 3.2,
          'line-opacity': 0.92,
        },
      });

      // Singapore MRT Stations Layer
      map.addSource('sg-mrt', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'sg-mrt-dots',
        type: 'circle',
        source: 'sg-mrt',
        paint: {
          'circle-radius': 5.5,
          'circle-color': ['get', 'color'],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
        },
      });

      map.addLayer({
        id: 'sg-mrt-labels',
        type: 'symbol',
        source: 'sg-mrt',
        minzoom: 11.2,
        layout: {
          'text-field': ['concat', ['get', 'code'], ' ', ['get', 'shortName']],
          'text-size': 10,
          'text-offset': [0, 1.15],
          'text-anchor': 'top',
        },
        paint: {
          'text-color': '#f8fafc',
          'text-halo-color': '#0f172a',
          'text-halo-width': 1.5,
        },
      });

      // Singapore Bus Stops Layer
      map.addSource('sg-bus-stops', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'sg-bus-dots',
        type: 'circle',
        source: 'sg-bus-stops',
        minzoom: 12,
        paint: {
          'circle-radius': 3.5,
          'circle-color': '#fb7185',
          'circle-stroke-width': 1.2,
          'circle-stroke-color': '#0f172a',
        },
      });

      setMapReady(true);
    });

    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current.clear();
      homeMarkersRef.current.forEach((m) => m.remove());
      homeMarkersRef.current.clear();
      finishMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // 2. Load Singapore MRT Stations & Nearby Bus Stops
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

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
  }, [destination.lat, destination.lng, mapReady]);

  // Apply Sunny Arcade Circuit or Marina Bay Night GP theme + 3D Singapore buildings
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    applySingaporeArcadeTheme(map, mapTheme);
  }, [mapTheme, mapReady]);

  // Toggle MRT & Bus Stop layer visibility
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const vis = showTransit ? 'visible' : 'none';
    for (const id of ['sg-mrt-dots', 'sg-mrt-labels', 'sg-bus-dots']) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis);
    }
  }, [showTransit, mapReady]);

  // 3. 60fps Continuous Animation Loop (smoothly glides karts between server ticks)
  useEffect(() => {
    let rafId = 0;

    const animate = () => {
      for (const [id, target] of targetCoordsRef.current.entries()) {
        const marker = markersRef.current.get(id);
        if (!marker) continue;

        const current = visualCoordsRef.current.get(id) ?? target;
        const nextLng = current[0] + (target[0] - current[0]) * 0.14;
        const nextLat = current[1] + (target[1] - current[1]) * 0.14;

        visualCoordsRef.current.set(id, [nextLng, nextLat]);
        marker.setLngLat([nextLng, nextLat]);
      }

      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // 4. Update Finish Line marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    finishMarkerRef.current?.remove();

    const el = document.createElement('div');
    el.className = 'flex flex-col items-center pointer-events-none';
    el.innerHTML = `
      <div class="px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 font-arcade font-bold text-xs shadow-lg border-2 border-slate-950 whitespace-nowrap flex items-center gap-1">
        <span>🏁</span>
        <span>${destination.name}</span>
      </div>
      <div class="w-8 h-3 bg-checkered border-2 border-slate-950 rounded-sm mt-1 shadow-md"></div>
      <div class="w-1 h-4 bg-slate-950"></div>
    `;

    finishMarkerRef.current = new maplibregl.Marker({ element: el, anchor: 'bottom' })
      .setLngLat([destination.lng, destination.lat])
      .addTo(map);
  }, [destination]);

  // 5. Sync Player Markers, Home Start Pins, Target Coordinates, and Real Route Polylines
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const activeIds = new Set(players.map((p) => p.id));

    for (const [id, marker] of markersRef.current.entries()) {
      if (!activeIds.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
        targetCoordsRef.current.delete(id);
        visualCoordsRef.current.delete(id);
      }
    }

    for (const [id, homeMarker] of homeMarkersRef.current.entries()) {
      if (!activeIds.has(id)) {
        homeMarker.remove();
        homeMarkersRef.current.delete(id);
      }
    }

    for (const player of players) {
      const isMe = player.id === currentPlayerId;
      const palette = KART_COLORS[player.kart];
      const mode = TRANSPORT_META[player.transportMode ?? 'mrt'];
      const rankBg =
        player.rank === 1
          ? 'bg-amber-400 text-slate-950'
          : player.rank === 2
            ? 'bg-slate-200 text-slate-950'
            : player.rank === 3
              ? 'bg-orange-400 text-slate-950'
              : 'bg-rose-500 text-white';

      const isRacing = player.playerState === 'racing';
      const isWaiting = player.playerState === 'waiting_to_leave';
      const markerHtml = `
        <div class="flex flex-col items-center select-none ${isMe ? 'scale-110 z-20' : 'z-10'}">
          <div class="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-arcade font-bold shadow-lg border border-slate-950 ${rankBg} whitespace-nowrap">
            <span>${isWaiting ? '⏱ WAIT' : rankOrdinal(player.rank)}</span>
            <span>${player.name}${isMe ? ' (YOU)' : ''}</span>
            <span class="px-1 rounded bg-slate-950/85 text-white text-[9px]">${mode.emoji} ${mode.label}</span>
          </div>
          <div class="${isRacing ? 'animate-kart' : 'opacity-85'} drop-shadow-[0_6px_6px_rgba(0,0,0,0.72)]">
            ${getKartSvgMarkup(player.kart, 56, player.avatar ?? 'cap', isRacing)}
          </div>
          <div class="w-10 h-2 rounded-full opacity-75 blur-[2px] -mt-1" style="background:${palette.primary}"></div>
        </div>
      `;

      const targetCoord: [number, number] = [
        player.currentLocation.lng,
        player.currentLocation.lat,
      ];
      targetCoordsRef.current.set(player.id, targetCoord);

      let marker = markersRef.current.get(player.id);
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

      // Add a small Home Start pin at the player's exact house location
      if (!homeMarkersRef.current.has(player.id)) {
        const homeEl = document.createElement('div');
        homeEl.className = 'pointer-events-none';
        homeEl.innerHTML = `
          <div class="px-1.5 py-0.5 rounded-md bg-slate-950/85 border border-slate-600 text-[9px] text-slate-200 whitespace-nowrap shadow">
            🏠 ${player.name}'s Home
          </div>
        `;
        const hm = new maplibregl.Marker({ element: homeEl, anchor: 'center' })
          .setLngLat([player.startLocation.lng, player.startLocation.lat])
          .addTo(map);
        homeMarkersRef.current.set(player.id, hm);
      }
    }

    // Draw real road / MRT / walk route polylines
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
    }
  }, [players, destination, currentPlayerId, mapReady]);

  const toggleCamera = () => {
    const map = mapRef.current;
    if (!map) return;

    if (cameraMode === '3d') {
      setCameraMode('overview');
      map.easeTo({
        center: SINGAPORE_CENTER,
        zoom: 10.8,
        pitch: 0,
        bearing: 0,
        duration: 700,
      });
    } else {
      setCameraMode('3d');
      map.easeTo({
        center: [destination.lng, destination.lat],
        zoom: 14.5,
        pitch: 62,
        bearing: -18,
        duration: 700,
      });
    }
  };

  const focusFinish = () => {
    mapRef.current?.easeTo({
      center: [destination.lng, destination.lat],
      zoom: 15.2,
      pitch: 64,
      bearing: -20,
      duration: 600,
    });
  };

  return (
    <div className="relative w-full h-full min-h-[360px] rounded-2xl overflow-hidden border border-[#2C3038] shadow-xl bg-[#14161A]">
      <div ref={containerRef} className="w-full h-full" />

      {/* Natural Matte Map Controls */}
      <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 z-10">
        <div className="flex rounded-full bg-[#14161A]/90 border border-[#323640] p-0.5 backdrop-blur-md shadow-md">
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
            Night GP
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
          onClick={toggleCamera}
          className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#14161A]/90 hover:bg-[#1E2128] border border-[#323640] text-zinc-200 text-[11px] font-medium backdrop-blur-md shadow-md cursor-pointer transition-colors"
        >
          {cameraMode === '3d' ? <Compass className="w-3 h-3 text-zinc-400" /> : <Eye className="w-3 h-3 text-zinc-400" />}
          {cameraMode === '3d' ? 'Overview' : '3D Cam'}
        </button>

        <button
          onClick={focusFinish}
          className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#14161A]/90 hover:bg-[#1E2128] border border-[#323640] text-zinc-200 text-[11px] font-medium backdrop-blur-md shadow-md cursor-pointer transition-colors"
        >
          <Flag className="w-3 h-3 text-[#D4A039]" />
          Finish
        </button>

        <button
          onClick={() => setShowTransit(!showTransit)}
          className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium backdrop-blur-md shadow-md cursor-pointer border transition-colors ${
            showTransit
              ? 'bg-[#162B22]/90 border-[#2B5944] text-[#4BCE97]'
              : 'bg-[#14161A]/90 border-[#323640] text-zinc-400'
          }`}
        >
          <Train className="w-3 h-3" />
          MRT/Bus {showTransit ? 'On' : 'Off'}
        </button>
      </div>

      {/* Subtle Transport Legend */}
      <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-2.5 px-3 py-1.5 rounded-full bg-[#14161A]/85 border border-[#2C3038] text-[10px] font-medium text-zinc-300 backdrop-blur-md pointer-events-none">
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#00E5A0]" />MRT</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#FF3D5A]" />Bus</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#00B2FF]" />Cab</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#FFD23F]" />Walk</span>
      </div>
    </div>
  );
};
