import type maplibregl from 'maplibre-gl';

export type MapThemeId = 'sunny' | 'night';

interface ThemePalette {
  background: string;
  landuse: string;
  park: string;
  water: string;
  waterway: string;
  motorway: string;
  motorwayCasing: string;
  primaryRoad: string;
  minorRoad: string;
  rail: string;
  buildingFlat: string;
  building3dStops: [number, string, number, string, number, string, number, string];
  textColor: string;
  textHalo: string;
  mrtLabelColor: string;
  mrtLabelHalo: string;
}

const PALETTES: Record<MapThemeId, ThemePalette> = {
  sunny: {
    background: '#f5f2e6',
    landuse: '#ece7d5',
    park: '#86efac',
    water: '#38bdf8',
    waterway: '#7dd3fc',
    motorway: '#f59e0b',
    motorwayCasing: '#78716c',
    primaryRoad: '#94a3b8',
    minorRoad: '#cbd5e1',
    rail: '#10b981',
    buildingFlat: '#e2d9c5',
    building3dStops: [0, '#fef08a', 20, '#fb923c', 60, '#38bdf8', 120, '#f472b6'],
    textColor: '#1e293b',
    textHalo: '#ffffff',
    mrtLabelColor: '#0f172a',
    mrtLabelHalo: '#ffffff',
  },
  night: {
    background: '#0d1117',
    landuse: '#131922',
    park: '#0d261e',
    water: '#0a1f33',
    waterway: '#10314f',
    motorway: '#c27824',
    motorwayCasing: '#291c0e',
    primaryRoad: '#24344d',
    minorRoad: '#18202c',
    rail: '#1f6f54',
    buildingFlat: '#18202c',
    building3dStops: [0, '#1e293b', 20, '#312e81', 60, '#0e7490', 120, '#7c3aed'],
    textColor: '#cbd5e1',
    textHalo: '#0d1117',
    mrtLabelColor: '#f4f4f5',
    mrtLabelHalo: '#0d1117',
  },
};

function safeSetPaint(
  map: maplibregl.Map,
  layerId: string,
  prop: string,
  value: unknown
): void {
  try {
    map.setPaintProperty(layerId, prop, value);
  } catch {
    // Skip unsupported properties
  }
}

function safeSetVisibility(
  map: maplibregl.Map,
  layerId: string,
  visibility: 'visible' | 'none'
): void {
  try {
    map.setLayoutProperty(layerId, 'visibility', visibility);
  } catch {
    // Skip
  }
}

function findBuildingSource(style: maplibregl.StyleSpecification): {
  sourceId?: string;
  sourceLayer: string;
} {
  for (const layer of style.layers ?? []) {
    const id = layer.id.toLowerCase();
    if (id.includes('building') && 'source' in layer && typeof layer.source === 'string') {
      const sl =
        'source-layer' in layer && typeof layer['source-layer'] === 'string'
          ? layer['source-layer']
          : 'building';
      return { sourceId: layer.source, sourceLayer: sl };
    }
  }
  const firstVectorSource = Object.keys(style.sources ?? {}).find(
    (k) => style.sources?.[k]?.type === 'vector'
  );
  return { sourceId: firstVectorSource, sourceLayer: 'building' };
}

/**
 * Lightweight, clean Singapore map theme:
 * - Strips visual clutter (POIs, shields, minor icons, aerodromes) so racer routes stand out clearly
 * - Keeps zoomed-out view fast & flat; only renders 3D extruded buildings when zoomed in (>= 14.5)
 */
export function applySingaporeArcadeTheme(map: maplibregl.Map, theme: MapThemeId): void {
  const p = PALETTES[theme];
  const style = map.getStyle();
  if (!style?.layers) return;

  const buildingHeightExpr = [
    'max',
    12,
    ['coalesce', ['get', 'render_height'], ['get', 'height'], 16],
  ];

  const buildingColorExpr = [
    'interpolate',
    ['linear'],
    buildingHeightExpr,
    ...p.building3dStops,
  ];

  let styledExisting3d = false;

  for (const layer of style.layers) {
    const id = layer.id.toLowerCase();

    if (
      id.startsWith('race-routes') ||
      id.startsWith('sg-mrt') ||
      id.startsWith('sg-bus') ||
      id === 'sg-arcade-3d-buildings'
    ) {
      continue;
    }

    // Hide unnecessary map clutter (POI icons, highway shields, house numbers, runways, transit noise)
    if (
      id.includes('poi') ||
      id.includes('shield') ||
      id.includes('housenumber') ||
      id.includes('aeroway') ||
      id.includes('aerodrome') ||
      id.includes('ferry') ||
      id.includes('cable') ||
      id.includes('barrier')
    ) {
      safeSetVisibility(map, layer.id, 'none');
      continue;
    }

    if (layer.type === 'background') {
      safeSetPaint(map, layer.id, 'background-color', p.background);
      continue;
    }

    if (layer.type === 'fill-extrusion') {
      if (id.includes('building')) {
        styledExisting3d = true;
        // Only render 3D buildings when zoomed in (>= 14.5) for fast mobile rendering
        try {
          map.setLayerZoomRange(layer.id, 14.5, 24);
          map.setLayoutProperty(layer.id, 'visibility', 'visible');
        } catch {
          // Ignore
        }
        safeSetPaint(map, layer.id, 'fill-extrusion-color', buildingColorExpr);
        safeSetPaint(map, layer.id, 'fill-extrusion-height', buildingHeightExpr);
        safeSetPaint(map, layer.id, 'fill-extrusion-base', [
          'coalesce',
          ['get', 'render_min_height'],
          0,
        ]);
        safeSetPaint(map, layer.id, 'fill-extrusion-opacity', 0.88);
      }
      continue;
    }

    if (layer.type === 'fill') {
      if (id.includes('water')) {
        safeSetPaint(map, layer.id, 'fill-color', p.water);
      } else if (
        id.includes('park') ||
        id.includes('grass') ||
        id.includes('wood') ||
        id.includes('forest') ||
        id.includes('green') ||
        id.includes('meadow')
      ) {
        safeSetPaint(map, layer.id, 'fill-color', p.park);
      } else if (id.includes('building')) {
        safeSetPaint(map, layer.id, 'fill-color', p.buildingFlat);
        safeSetPaint(map, layer.id, 'fill-opacity', 0.55);
      } else if (id.includes('landuse') || id.includes('landcover') || id.includes('residential')) {
        safeSetPaint(map, layer.id, 'fill-color', p.landuse);
      }
      continue;
    }

    if (layer.type === 'line') {
      if (id.includes('waterway') || id.includes('river')) {
        safeSetPaint(map, layer.id, 'line-color', p.waterway);
      } else if (id.includes('motorway') || id.includes('trunk') || id.includes('expressway')) {
        if (id.includes('casing') || id.includes('outline')) {
          safeSetPaint(map, layer.id, 'line-color', p.motorwayCasing);
        } else {
          safeSetPaint(map, layer.id, 'line-color', p.motorway);
          safeSetPaint(map, layer.id, 'line-opacity', 0.72);
        }
      } else if (id.includes('primary') || id.includes('secondary')) {
        if (!id.includes('casing')) {
          safeSetPaint(map, layer.id, 'line-color', p.primaryRoad);
        } else {
          safeSetPaint(map, layer.id, 'line-color', p.background);
        }
      } else if (
        id.includes('road') ||
        id.includes('street') ||
        id.includes('tertiary') ||
        id.includes('minor') ||
        id.includes('service') ||
        id.includes('highway')
      ) {
        safeSetPaint(map, layer.id, 'line-color', p.minorRoad);
      } else if (id.includes('rail') || id.includes('transit') || id.includes('subway')) {
        safeSetPaint(map, layer.id, 'line-color', p.rail);
        safeSetPaint(map, layer.id, 'line-opacity', 0.45);
      }
      continue;
    }

    if (layer.type === 'symbol') {
      // Keep Singapore areas, localities, towns, suburbs, and major roads crisp & readable
      const isAreaOrPlace =
        id.includes('place') ||
        id.includes('suburb') ||
        id.includes('neighbourhood') ||
        id.includes('town') ||
        id.includes('city') ||
        id.includes('village') ||
        id.includes('label_city') ||
        id.includes('label_town') ||
        id.includes('label_village') ||
        id.includes('label_other');

      safeSetVisibility(map, layer.id, 'visible');
      safeSetPaint(map, layer.id, 'text-color', isAreaOrPlace ? (theme === 'night' ? '#f4f4f5' : '#0f172a') : p.textColor);
      safeSetPaint(map, layer.id, 'text-halo-color', p.textHalo);
      safeSetPaint(map, layer.id, 'text-halo-width', isAreaOrPlace ? 1.8 : 1.2);
      safeSetPaint(map, layer.id, 'text-opacity', isAreaOrPlace ? 0.96 : 0.72);
    }
  }

  // Fallback 3D building layer only when zoomed in (>= 14.5)
  if (!styledExisting3d) {
    const { sourceId, sourceLayer } = findBuildingSource(style);
    if (sourceId && !map.getLayer('sg-arcade-3d-buildings')) {
      try {
        map.addLayer(
          {
            id: 'sg-arcade-3d-buildings',
            source: sourceId,
            'source-layer': sourceLayer,
            type: 'fill-extrusion',
            minzoom: 14.5,
            paint: {
              'fill-extrusion-color': buildingColorExpr as unknown as string,
              'fill-extrusion-height': buildingHeightExpr as unknown as number,
              'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0] as unknown as number,
              'fill-extrusion-opacity': 0.88,
            },
          },
          map.getLayer('race-routes-casing') ? 'race-routes-casing' : undefined
        );
      } catch {
        // Ignore
      }
    } else if (map.getLayer('sg-arcade-3d-buildings')) {
      safeSetPaint(map, 'sg-arcade-3d-buildings', 'fill-extrusion-color', buildingColorExpr);
      safeSetPaint(map, 'sg-arcade-3d-buildings', 'fill-extrusion-height', buildingHeightExpr);
    }
  }

  if (map.getLayer('sg-mrt-labels')) {
    safeSetPaint(map, 'sg-mrt-labels', 'text-color', p.mrtLabelColor);
    safeSetPaint(map, 'sg-mrt-labels', 'text-halo-color', p.mrtLabelHalo);
  }
}
