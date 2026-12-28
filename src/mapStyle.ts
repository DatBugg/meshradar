import type { StyleSpecification } from 'maplibre-gl';

export type MapThemeStyle = 'neon' | 'daylight' | 'dark' | 'sat';

/**
 * Custom MapLibre GL JS vector style inspired by Lab 09 (BA Neon 3D),
 * powered globally by OpenFreeMap planet vector tiles (zero API keys).
 * Uses distinct color-coded layers for water, parks, highways, avenues,
 * local streets, and 3D buildings so RF nodes and links pop with high legibility.
 */
export function buildNeonRfStyle(enable3dBuildings = true): StyleSpecification {
  const layers: StyleSpecification['layers'] = [
    {
      id: 'background',
      type: 'background',
      paint: {
        'background-color': '#07130d',
      },
    },
    {
      id: 'landcover-green',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landcover',
      filter: ['in', ['get', 'class'], ['literal', ['grass', 'wood', 'wetland', 'park']]],
      paint: {
        'fill-color': '#0e2d1d',
        'fill-opacity': 0.85,
      },
    },
    {
      id: 'park-fill',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'park',
      paint: {
        'fill-color': '#113824',
        'fill-opacity': 0.78,
      },
    },
    {
      id: 'water-fill',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'water',
      paint: {
        'fill-color': '#092233',
      },
    },
    {
      id: 'waterway-line',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'waterway',
      paint: {
        'line-color': '#124666',
        'line-width': 1.4,
      },
    },
    {
      id: 'landuse-residential',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landuse',
      filter: ['in', ['get', 'class'], ['literal', ['residential', 'commercial', 'industrial']]],
      paint: {
        'fill-color': '#0b1e14',
        'fill-opacity': 0.55,
      },
    },
    {
      id: 'roads-minor',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      filter: ['in', ['get', 'class'], ['literal', ['minor', 'service', 'track', 'path']]],
      minzoom: 12,
      paint: {
        'line-color': '#183d2b',
        'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.5, 16, 2.2],
      },
    },
    {
      id: 'roads-secondary',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      filter: ['in', ['get', 'class'], ['literal', ['secondary', 'tertiary']]],
      paint: {
        'line-color': '#1f6e56',
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.8, 15, 3.0],
      },
    },
    {
      id: 'roads-primary',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      filter: ['in', ['get', 'class'], ['literal', ['primary', 'trunk']]],
      paint: {
        'line-color': '#2dd4bf',
        'line-opacity': 0.72,
        'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1.0, 14, 3.4],
      },
    },
    {
      id: 'roads-motorway',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      filter: ['==', ['get', 'class'], 'motorway'],
      paint: {
        'line-color': '#ffbe3b',
        'line-opacity': 0.82,
        'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.0, 14, 4.0],
      },
    },
    {
      id: 'boundary-admin',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'boundary',
      filter: ['<=', ['get', 'admin_level'], 6],
      paint: {
        'line-color': '#3ff085',
        'line-opacity': 0.32,
        'line-dasharray': [4, 4],
        'line-width': 1.2,
      },
    },
  ];

  if (enable3dBuildings) {
    layers.push({
      id: 'buildings-3d',
      type: 'fill-extrusion',
      source: 'openmaptiles',
      'source-layer': 'building',
      minzoom: 13,
      paint: {
        'fill-extrusion-color': [
          'interpolate',
          ['linear'],
          ['coalesce', ['to-number', ['get', 'render_height']], 10],
          0,
          '#0f291c',
          25,
          '#174731',
          70,
          '#1f6b4b',
        ],
        'fill-extrusion-height': ['coalesce', ['to-number', ['get', 'render_height']], 10],
        'fill-extrusion-base': ['coalesce', ['to-number', ['get', 'render_min_height']], 0],
        'fill-extrusion-opacity': 0.78,
      },
    });
  }

  layers.push(
    {
      id: 'road-labels',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'transportation_name',
      minzoom: 13,
      layout: {
        'symbol-placement': 'line',
        'text-field': ['coalesce', ['get', 'name:latin'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-size': 10.5,
      },
      paint: {
        'text-color': '#a8d5bc',
        'text-halo-color': '#06110b',
        'text-halo-width': 1.5,
      },
    },
    {
      id: 'place-labels',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'place',
      layout: {
        'text-field': ['coalesce', ['get', 'name:latin'], ['get', 'name']],
        'text-font': ['Noto Sans Bold'],
        'text-size': [
          'match',
          ['get', 'class'],
          'city',
          14,
          'town',
          12.5,
          'suburb',
          11.5,
          10.5,
        ],
      },
      paint: {
        'text-color': '#e6faee',
        'text-halo-color': '#05100a',
        'text-halo-width': 2,
      },
    }
  );

  return {
    version: 8,
    name: 'MeshRadar RF-926 Neon Vector',
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      openmaptiles: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
      },
    },
    layers,
  };
}

export function buildSatelliteStyle(): StyleSpecification {
  return {
    version: 8,
    name: 'Satellite + Vector Labels',
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      esriSat: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        attribution: '&copy; Esri World Imagery',
      },
      openmaptiles: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
      },
    },
    layers: [
      {
        id: 'esri-sat',
        type: 'raster',
        source: 'esriSat',
      },
      {
        id: 'sat-place-labels',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        layout: {
          'text-field': ['coalesce', ['get', 'name:latin'], ['get', 'name']],
          'text-font': ['Noto Sans Bold'],
          'text-size': 12,
        },
        paint: {
          'text-color': '#ffffff',
          'text-halo-color': '#000000',
          'text-halo-width': 2,
        },
      },
    ],
  };
}

export function getMapStyle(
  style: MapThemeStyle,
  enable3dBuildings: boolean
): StyleSpecification | string {
  if (style === 'neon') return buildNeonRfStyle(enable3dBuildings);
  if (style === 'sat') return buildSatelliteStyle();
  if (style === 'daylight') return 'https://tiles.openfreemap.org/styles/liberty';
  return 'https://tiles.openfreemap.org/styles/dark';
}
