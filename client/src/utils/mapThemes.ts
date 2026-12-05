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
  buildingOutline: string;
  building3dStops: [number, string, number, string, number, string, number, string];
  landmarkAccent: string;
  lightColor: string;
  lightIntensity: number;
  textColor: string;
  textHalo: string;
  mrtLabelColor: string;
  mrtLabelHalo: string;
}

const PALETTES: Record<MapThemeId, ThemePalette> = {
  sunny: {
    background: '#f7f3df',
    landuse: '#efe8c8',
    park: '#34d399',
    water: '#06b6d4',
    waterway: '#22d3ee',
    motorway: '#facc15',
    motorwayCasing: '#334155',
    primaryRoad: '#475569',
    minorRoad: '#cbd5e1',
    rail: '#10b981',
    buildingFlat: '#fde68a',
    buildingOutline: '#f59e0b',
    // Vibrant Mario-Kart sunlit toy-city 3D building heights (HDBs -> condos -> CBD/MBS towers)
    building3dStops: [0, '#fef08a', 20, '#fb923c', 60, '#38bdf8', 120, '#f472b6'],
    landmarkAccent: '#fbbf24',
    lightColor: '#fffbeb',
    lightIntensity: 0.55,
    textColor: '#0f172a',
    textHalo: '#ffffff',
    mrtLabelColor: '#0f172a',
    mrtLabelHalo: '#ffffff',
  },
  night: {
    background: '#0b1120',
    landuse: '#111c33',
    park: '#064e3b',
    water: '#082f49',
    waterway: '#0369a1',
    motorway: '#f59e0b',
    motorwayCasing: '#78350f',
    primaryRoad: '#1d4ed8',
    minorRoad: '#1e293b',
    rail: '#10b981',
    buildingFlat: '#1e293b',
    buildingOutline: '#38bdf8',
    // Glowing Singapore F1 Marina Bay Night skyline 3D building heights
    building3dStops: [0, '#1e3a5f', 20, '#4338ca', 60, '#0891b2', 120, '#c026d3'],
    landmarkAccent: '#38bdf8',
    lightColor: '#67e8f9',
    lightIntensity: 0.65,
    textColor: '#f8fafc',
    textHalo: '#020617',
    mrtLabelColor: '#f8fafc',
    mrtLabelHalo: '#020617',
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
    // Skip properties not supported on a specific layer
  }
}

/**
 * Finds the vector tile source that contains the `building` source-layer in OpenFreeMap Liberty.
 */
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
 * Restyles all real OpenFreeMap vector layers into either "Sunny Arcade Circuit"
 * or "Marina Bay Night GP" AND guarantees crisp, height-colored 3D extruded Singapore
 * buildings are always visible and themed from zoom 12+ (with directional 3D lighting).
 */
export function applySingaporeArcadeTheme(map: maplibregl.Map, theme: MapThemeId): void {
  const p = PALETTES[theme];
  const style = map.getStyle();
  if (!style?.layers) return;

  // Directional 3D lighting so extruded building faces have sharp arcade contrast
  try {
    map.setLight({
      anchor: 'viewport',
      color: p.lightColor,
      intensity: p.lightIntensity,
      position: [1.5, 210, 35],
    });
  } catch {
    // Ignore if unsupported
  }

  const buildingHeightExpr = [
    'max',
    12,
    ['coalesce', ['get', 'render_height'], ['get', 'height'], 18],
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

    // Keep our custom race route and transit layers untouched
    if (
      id.startsWith('race-routes') ||
      id.startsWith('sg-mrt') ||
      id.startsWith('sg-bus') ||
      id === 'sg-arcade-3d-buildings'
    ) {
      continue;
    }

    if (layer.type === 'background') {
      safeSetPaint(map, layer.id, 'background-color', p.background);
      continue;
    }

    if (layer.type === 'fill-extrusion') {
      if (id.includes('building')) {
        styledExisting3d = true;
        // Lower minzoom so 3D buildings appear immediately around Singapore!
        try {
          map.setLayerZoomRange(layer.id, 12, 24);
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
        safeSetPaint(map, layer.id, 'fill-extrusion-opacity', theme === 'night' ? 0.92 : 0.95);
        safeSetPaint(map, layer.id, 'fill-extrusion-vertical-gradient', true);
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
        safeSetPaint(map, layer.id, 'fill-outline-color', p.buildingOutline);
        safeSetPaint(map, layer.id, 'fill-opacity', 0.85);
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
      }
      continue;
    }

    if (layer.type === 'symbol') {
      safeSetPaint(map, layer.id, 'text-color', p.textColor);
      safeSetPaint(map, layer.id, 'text-halo-color', p.textHalo);
      safeSetPaint(map, layer.id, 'text-halo-width', 1.6);
    }
  }

  // Always ensure a dedicated themed 3D building layer exists (in case base style has none or hides it)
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
            minzoom: 12,
            paint: {
              'fill-extrusion-color': buildingColorExpr as unknown as string,
              'fill-extrusion-height': buildingHeightExpr as unknown as number,
              'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0] as unknown as number,
              'fill-extrusion-opacity': theme === 'night' ? 0.92 : 0.95,
              'fill-extrusion-vertical-gradient': true,
            },
          },
          map.getLayer('race-routes-glow') ? 'race-routes-glow' : undefined
        );
      } catch {
        // Ignore if source schema differs
      }
    } else if (map.getLayer('sg-arcade-3d-buildings')) {
      safeSetPaint(map, 'sg-arcade-3d-buildings', 'fill-extrusion-color', buildingColorExpr);
      safeSetPaint(map, 'sg-arcade-3d-buildings', 'fill-extrusion-height', buildingHeightExpr);
      safeSetPaint(map, 'sg-arcade-3d-buildings', 'fill-extrusion-opacity', theme === 'night' ? 0.92 : 0.95);
      safeSetPaint(map, 'sg-arcade-3d-buildings', 'fill-extrusion-vertical-gradient', true);
    }
  }

  // Keep MRT station labels crisp in both Sunny and Night themes
  if (map.getLayer('sg-mrt-labels')) {
    safeSetPaint(map, 'sg-mrt-labels', 'text-color', p.mrtLabelColor);
    safeSetPaint(map, 'sg-mrt-labels', 'text-halo-color', p.mrtLabelHalo);
  }
}
