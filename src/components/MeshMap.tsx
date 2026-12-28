import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

maplibregl.setWorkerUrl(maplibreWorkerUrl);
import {
  Box,
  Download,
  Layers,
  MapPin,
  Navigation,
  Radio,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { getMapStyle, type MapThemeStyle } from '../mapStyle';
import { aggregateWardriveHexes } from '../rfMath';
import {
  downloadFile,
  exportCoverageToGeoJson,
  exportCoverageToKml,
} from '../storage';
import {
  haversineKm,
  isNodeOnlineByMode,
  type CoverageSample,
  type MeshNode,
  type MeshWaypoint,
  type NeighborEdge,
  type OnlineWindowMode,
} from '../types';
import { FresnelPanel } from './FresnelPanel';

interface MeshMapProps {
  nodes: MeshNode[];
  edges: NeighborEdge[];
  waypoints: MeshWaypoint[];
  wardriveSamples: CoverageSample[];
  myNode?: MeshNode;
  frequencyMhz: number;
  canAct: boolean;
  onlineWindow: OnlineWindowMode;
  wardrivingActive: boolean;
  fresnelPair: { a: number | null; b: number | null };
  onChangeFresnelPair: (a: number | null, b: number | null) => void;
  onSyncBrowserGps: () => Promise<void>;
  onToggleWardriving: () => void;
  onClearWardriving: () => void;
  onCreateWaypoint: (lat: number, lon: number, name: string, desc: string) => void;
  onSelectNode: (node: MeshNode) => void;
}

const EMPTY_FC = {
  type: 'FeatureCollection' as const,
  features: [],
};

function snrColor(snr?: number, isMyNode?: boolean): string {
  if (isMyNode) return '#38e8ff';
  if (snr === undefined) return '#89b89c';
  if (snr >= 5) return '#3ff085';
  if (snr >= -5) return '#ffbe3b';
  return '#ff5d6c';
}

export function MeshMap({
  nodes,
  edges,
  waypoints,
  wardriveSamples,
  myNode,
  frequencyMhz,
  canAct,
  onlineWindow,
  wardrivingActive,
  fresnelPair,
  onChangeFresnelPair,
  onSyncBrowserGps,
  onToggleWardriving,
  onClearWardriving,
  onCreateWaypoint,
  onSelectNode,
}: MeshMapProps) {
  const { t, locale } = useI18n();
  const isEs = locale === 'es';
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const styleLoadedRef = useRef(false);
  const hasFittedRef = useRef(false);
  const centeredOnMyNodeRef = useRef(false);

  const [mapStyle, setMapStyle] = useState<MapThemeStyle>('neon');
  const [mode3d, setMode3d] = useState(true);
  const [showLinks, setShowLinks] = useState(true);
  const [showHexes, setShowHexes] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [onlyOnline, setOnlyOnline] = useState(false);
  const [syncingGps, setSyncingGps] = useState(false);
  const [pickingWaypoint, setPickingWaypoint] = useState(false);
  const [draftWpCoords, setDraftWpCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [draftWpName, setDraftWpName] = useState('Relay Point');
  const [draftWpDesc, setDraftWpDesc] = useState('');
  const [styleReadyTick, setStyleReadyTick] = useState(0);

  const pickingWpRef = useRef(pickingWaypoint);
  pickingWpRef.current = pickingWaypoint;
  const onSelectNodeRef = useRef(onSelectNode);
  onSelectNodeRef.current = onSelectNode;
  const nodesByNumRef = useRef<Map<number, MeshNode>>(new Map());

  const geoNodes = useMemo(() => {
    const now = Date.now();
    return nodes.filter((n) => {
      if (
        n.latitude === undefined ||
        n.longitude === undefined ||
        Math.abs(n.latitude) > 90 ||
        Math.abs(n.longitude) > 180 ||
        (n.latitude === 0 && n.longitude === 0)
      ) {
        return false;
      }
      if (onlyOnline && !isNodeOnlineByMode(n, onlineWindow, now)) {
        return false;
      }
      return true;
    });
  }, [nodes, onlyOnline, onlineWindow]);

  nodesByNumRef.current = useMemo(
    () => new Map(geoNodes.map((n) => [n.num, n])),
    [geoNodes]
  );

  const hexCells = useMemo(
    () => aggregateWardriveHexes(wardriveSamples, 220),
    [wardriveSamples]
  );

  const maxWalkRangeKm = useMemo(() => {
    if (wardriveSamples.length === 0 || myNode?.latitude === undefined || myNode?.longitude === undefined) {
      return null;
    }
    let maxKm = 0;
    for (const s of wardriveSamples) {
      const d = haversineKm(myNode.latitude, myNode.longitude, s.latitude, s.longitude);
      if (d > maxKm) maxKm = d;
    }
    return maxKm > 0.01 ? maxKm : null;
  }, [wardriveSamples, myNode]);

  // Build GeoJSON payloads for GPU-accelerated MapLibre layers
  const geoData = useMemo(() => {
    const byNum = new Map(geoNodes.map((n) => [n.num, n]));

    const hexFc = {
      type: 'FeatureCollection' as const,
      features: showHexes
        ? hexCells.map((cell) => ({
            type: 'Feature' as const,
            properties: {
              color:
                cell.bestSnr >= 5
                  ? '#3ff085'
                  : cell.bestSnr >= -5
                    ? '#ffbe3b'
                    : '#ff5d6c',
              bestSnr: cell.bestSnr,
              samples: cell.sampleCount,
            },
            geometry: {
              type: 'Polygon' as const,
              // aggregateWardriveHexes vertices are [lat, lon] -> MapLibre needs [lon, lat]
              coordinates: [
                [
                  ...cell.vertices.map(([lat, lon]) => [lon, lat]),
                  [cell.vertices[0][1], cell.vertices[0][0]],
                ],
              ],
            },
          }))
        : [],
    };

    const linkFeatures: Array<{
      type: 'Feature';
      properties: { color: string; dashed: number; width: number };
      geometry: { type: 'LineString'; coordinates: number[][] };
    }> = [];

    if (showLinks) {
      for (const e of edges) {
        const a = byNum.get(e.fromNum);
        const b = byNum.get(e.toNum);
        if (!a?.latitude || !a?.longitude || !b?.latitude || !b?.longitude) continue;
        linkFeatures.push({
          type: 'Feature',
          properties: {
            color: e.source === 'traceroute' ? '#38e8ff' : snrColor(e.snr),
            dashed: e.source === 'neighborinfo' ? 1 : 0,
            width: e.source === 'traceroute' ? 2.8 : 1.9,
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [a.longitude, a.latitude],
              [b.longitude, b.latitude],
            ],
          },
        });
      }
    }

    const fresnelFeatures: Array<{
      type: 'Feature';
      properties: Record<string, never>;
      geometry: { type: 'LineString'; coordinates: number[][] };
    }> = [];
    if (fresnelPair.a && fresnelPair.b) {
      const a = byNum.get(fresnelPair.a);
      const b = byNum.get(fresnelPair.b);
      if (a?.latitude && a?.longitude && b?.latitude && b?.longitude) {
        fresnelFeatures.push({
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: [
              [a.longitude, a.latitude],
              [b.longitude, b.latitude],
            ],
          },
        });
      }
    }

    const nodeFc = {
      type: 'FeatureCollection' as const,
      features: geoNodes.map((n) => {
        const distKm =
          myNode?.latitude !== undefined &&
          myNode?.longitude !== undefined &&
          !n.isMyNode
            ? haversineKm(myNode.latitude, myNode.longitude, n.latitude!, n.longitude!)
            : null;
        return {
          type: 'Feature' as const,
          properties: {
            num: n.num,
            shortName: n.shortName,
            longName: n.longName,
            id: n.id,
            role: n.role,
            hwModel: n.hwModel,
            isMyNode: n.isMyNode ? 1 : 0,
            hops: n.hopsAway ?? -1,
            snrText: n.snr !== undefined ? `${n.snr.toFixed(1)} dB` : '—',
            distText: distKm !== null ? `${distKm.toFixed(2)} km` : '',
            color: snrColor(n.snr, n.isMyNode),
            radius: n.isMyNode ? 9 : n.hopsAway === 0 ? 7.5 : 5.8,
          },
          geometry: {
            type: 'Point' as const,
            coordinates: [n.longitude!, n.latitude!],
          },
        };
      }),
    };

    const wpFc = {
      type: 'FeatureCollection' as const,
      features: waypoints.map((wp) => ({
        type: 'Feature' as const,
        properties: {
          name: wp.name,
          description: wp.description,
        },
        geometry: {
          type: 'Point' as const,
          coordinates: [wp.longitude, wp.latitude],
        },
      })),
    };

    return {
      hexFc,
      linksFc: { type: 'FeatureCollection' as const, features: linkFeatures },
      fresnelFc: { type: 'FeatureCollection' as const, features: fresnelFeatures },
      nodeFc,
      wpFc,
    };
  }, [geoNodes, edges, waypoints, hexCells, myNode, fresnelPair, showLinks, showHexes]);

  // Helper to ensure our RF GeoJSON sources & layers exist after any style load
  const ensureRfLayers = (map: maplibregl.Map) => {
    if (!map.getSource('rf-hexes')) {
      map.addSource('rf-hexes', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'rf-hex-fill',
        type: 'fill',
        source: 'rf-hexes',
        paint: {
          'fill-color': ['get', 'color'],
          'fill-opacity': 0.34,
        },
      });
      map.addLayer({
        id: 'rf-hex-outline',
        type: 'line',
        source: 'rf-hexes',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 1.2,
          'line-opacity': 0.7,
        },
      });
    }

    if (!map.getSource('rf-links')) {
      map.addSource('rf-links', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'rf-links-line',
        type: 'line',
        source: 'rf-links',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['get', 'width'],
          'line-opacity': 0.8,
        },
      });
    }

    if (!map.getSource('rf-fresnel')) {
      map.addSource('rf-fresnel', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'rf-fresnel-glow',
        type: 'line',
        source: 'rf-fresnel',
        paint: {
          'line-color': '#38e8ff',
          'line-width': 6,
          'line-opacity': 0.25,
        },
      });
      map.addLayer({
        id: 'rf-fresnel-line',
        type: 'line',
        source: 'rf-fresnel',
        paint: {
          'line-color': '#38e8ff',
          'line-width': 2.6,
          'line-dasharray': [4, 3],
        },
      });
    }

    if (!map.getSource('rf-nodes')) {
      map.addSource('rf-nodes', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'rf-nodes-halo',
        type: 'circle',
        source: 'rf-nodes',
        paint: {
          'circle-radius': ['+', ['get', 'radius'], 5],
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.22,
        },
      });
      map.addLayer({
        id: 'rf-nodes-circle',
        type: 'circle',
        source: 'rf-nodes',
        paint: {
          'circle-radius': ['get', 'radius'],
          'circle-color': ['get', 'color'],
          'circle-stroke-color': '#06130c',
          'circle-stroke-width': 2,
        },
      });
      map.addLayer({
        id: 'rf-nodes-label',
        type: 'symbol',
        source: 'rf-nodes',
        layout: {
          'text-field': ['get', 'shortName'],
          'text-font': ['Noto Sans Bold'],
          'text-size': 11,
          'text-offset': [0, 1.35],
          'text-anchor': 'top',
          'text-allow-overlap': false,
        },
        paint: {
          'text-color': '#e6faee',
          'text-halo-color': '#05100a',
          'text-halo-width': 1.8,
        },
      });
    }

    if (!map.getSource('rf-waypoints')) {
      map.addSource('rf-waypoints', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'rf-waypoints-circle',
        type: 'circle',
        source: 'rf-waypoints',
        paint: {
          'circle-radius': 7,
          'circle-color': '#ffbe3b',
          'circle-stroke-color': '#06130c',
          'circle-stroke-width': 2,
        },
      });
      map.addLayer({
        id: 'rf-waypoints-label',
        type: 'symbol',
        source: 'rf-waypoints',
        layout: {
          'text-field': ['concat', '📍 ', ['get', 'name']],
          'text-font': ['Noto Sans Bold'],
          'text-size': 10.5,
          'text-offset': [0, -1.3],
          'text-anchor': 'bottom',
        },
        paint: {
          'text-color': '#ffbe3b',
          'text-halo-color': '#05100a',
          'text-halo-width': 1.8,
        },
      });
    }
  };

  // Initialize MapLibre GL JS instance once
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapElRef.current,
      style: getMapStyle('neon', true),
      center: [0, 20],
      zoom: 2,
      pitch: 42,
      bearing: 0,
    });

    map.addControl(
      new maplibregl.NavigationControl({ visualizePitch: true }),
      'top-right'
    );

    const popup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 12,
    });
    popupRef.current = popup;

    map.on('style.load', () => {
      styleLoadedRef.current = true;
      ensureRfLayers(map);
      setStyleReadyTick((t) => t + 1);
    });
    map.on('load', () => {
      styleLoadedRef.current = true;
      ensureRfLayers(map);
      setStyleReadyTick((t) => t + 1);
    });

    map.on('click', (ev: maplibregl.MapMouseEvent) => {
      if (pickingWpRef.current) {
        setDraftWpCoords({
          lat: Number(ev.lngLat.lat.toFixed(6)),
          lon: Number(ev.lngLat.lng.toFixed(6)),
        });
        setPickingWaypoint(false);
        return;
      }
      if (!map.getLayer('rf-nodes-circle')) return;
      const feats = map.queryRenderedFeatures(ev.point, {
        layers: ['rf-nodes-circle'],
      });
      const num = feats[0]?.properties?.num;
      if (typeof num === 'number') {
        const node = nodesByNumRef.current.get(num);
        if (node) onSelectNodeRef.current(node);
      }
    });

    map.on('mousemove', (ev: maplibregl.MapMouseEvent) => {
      if (pickingWpRef.current) {
        map.getCanvas().style.cursor = 'crosshair';
        popup.remove();
        return;
      }
      if (!map.getLayer('rf-nodes-circle')) return;
      const feats = map.queryRenderedFeatures(ev.point, {
        layers: ['rf-nodes-circle'],
      });
      if (feats.length > 0) {
        map.getCanvas().style.cursor = 'pointer';
        const p = feats[0].properties as Record<string, string | number>;
        const coords = (feats[0].geometry as GeoJSON.Point).coordinates as [number, number];
        const hopsStr = Number(p.hops) >= 0 ? `${p.hops}-hop` : '';
        popup
          .setLngLat(coords)
          .setHTML(
            `<div style="font-family:var(--font-mono);font-size:11.5px;line-height:1.45;">
              <strong>${p.longName}</strong> <span style="opacity:0.75">${p.id}</span><br/>
              SNR: <strong>${p.snrText}</strong>${hopsStr ? ` · ${hopsStr}` : ''}${p.distText ? ` · ${p.distText}` : ''}<br/>
              <span style="opacity:0.75">${p.hwModel} · ${p.role}</span>
            </div>`
          )
          .addTo(map);
      } else {
        map.getCanvas().style.cursor = '';
        popup.remove();
      }
    });

    mapRef.current = map;

    return () => {
      popup.remove();
      popupRef.current = null;
      map.remove();
      mapRef.current = null;
      styleLoadedRef.current = false;
      hasFittedRef.current = false;
      centeredOnMyNodeRef.current = false;
    };
  }, []);

  // Switch map style / 3D buildings when toggled
  const prevStyleRef = useRef<{ style: MapThemeStyle; mode3d: boolean }>({
    style: 'neon',
    mode3d: true,
  });
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (
      prevStyleRef.current.style !== mapStyle ||
      (mapStyle === 'neon' && prevStyleRef.current.mode3d !== mode3d)
    ) {
      prevStyleRef.current = { style: mapStyle, mode3d };
      styleLoadedRef.current = false;
      map.setStyle(getMapStyle(mapStyle, mode3d));
    }
    map.easeTo({ pitch: mode3d ? 45 : 0, duration: 450 });
  }, [mapStyle, mode3d]);

  // Push GeoJSON updates + label visibility into MapLibre sources (never blocked by isStyleLoaded() tile fetch race!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;
    try {
      ensureRfLayers(map);
    } catch {
      return;
    }

    (map.getSource('rf-hexes') as maplibregl.GeoJSONSource | undefined)?.setData(geoData.hexFc);
    (map.getSource('rf-links') as maplibregl.GeoJSONSource | undefined)?.setData(geoData.linksFc);
    (map.getSource('rf-fresnel') as maplibregl.GeoJSONSource | undefined)?.setData(
      geoData.fresnelFc
    );
    (map.getSource('rf-nodes') as maplibregl.GeoJSONSource | undefined)?.setData(geoData.nodeFc);
    (map.getSource('rf-waypoints') as maplibregl.GeoJSONSource | undefined)?.setData(geoData.wpFc);

    if (map.getLayer('rf-nodes-label')) {
      map.setLayoutProperty('rf-nodes-label', 'visibility', showLabels ? 'visible' : 'none');
    }

    // Priority 1: Zoom straight onto the user's connected radio as soon as it has GPS coordinates!
    if (
      !centeredOnMyNodeRef.current &&
      myNode?.latitude !== undefined &&
      myNode?.longitude !== undefined &&
      !(myNode.latitude === 0 && myNode.longitude === 0)
    ) {
      centeredOnMyNodeRef.current = true;
      hasFittedRef.current = true;
      map.flyTo({
        center: [myNode.longitude, myNode.latitude],
        zoom: 13.2,
        pitch: mode3d ? 45 : 0,
        duration: 750,
      });
      return;
    }

    // Priority 2: If connected radio has no GPS yet, fit bounds to all heard GPS nodes
    if (!hasFittedRef.current && geoNodes.length > 0) {
      hasFittedRef.current = true;
      if (geoNodes.length === 1) {
        map.flyTo({
          center: [geoNodes[0].longitude!, geoNodes[0].latitude!],
          zoom: 13.2,
          pitch: mode3d ? 45 : 0,
          duration: 750,
        });
      } else {
        const bounds = new maplibregl.LngLatBounds();
        for (const n of geoNodes) {
          bounds.extend([n.longitude!, n.latitude!]);
        }
        map.fitBounds(bounds, {
          padding: 55,
          maxZoom: 13.5,
          duration: 750,
        });
      }
    }
  }, [geoData, geoNodes, myNode, showLabels, mode3d, styleReadyTick]);

  const handleConfirmWaypoint = (e: FormEvent) => {
    e.preventDefault();
    if (!draftWpCoords || !draftWpName.trim()) return;
    onCreateWaypoint(
      draftWpCoords.lat,
      draftWpCoords.lon,
      draftWpName.trim(),
      draftWpDesc.trim()
    );
    setDraftWpCoords(null);
    setDraftWpName('Relay Point');
    setDraftWpDesc('');
  };

  return (
    <div className="panel-card">
      <div className="toolbar">
        <div className="toolbar-group">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!canAct || syncingGps}
            onClick={async () => {
              setSyncingGps(true);
              try {
                await onSyncBrowserGps();
              } finally {
                setSyncingGps(false);
              }
            }}
          >
            <Navigation size={13} aria-hidden="true" />
            {syncingGps ? t('syncingGps') : t('syncBrowserGps')}
          </button>

          {myNode?.latitude !== undefined && myNode?.longitude !== undefined && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                mapRef.current?.flyTo({
                  center: [myNode.longitude!, myNode.latitude!],
                  zoom: 13.5,
                  pitch: mode3d ? 45 : 0,
                  duration: 650,
                });
              }}
            >
              🎯 {isEs ? 'Mi Radio' : 'My Radio'}
            </button>
          )}

          <button
            type="button"
            className={`btn btn-sm ${wardrivingActive ? 'btn-danger' : 'btn-cyan'}`}
            onClick={onToggleWardriving}
          >
            <Radio size={13} aria-hidden="true" />
            {wardrivingActive ? t('wardriveStop') : t('wardriveStart')}
            {wardriveSamples.length > 0 && ` (${hexCells.length} hex)`}
          </button>

          {maxWalkRangeKm !== null && (
            <span className="badge badge-good">
              {isEs ? 'Récord:' : 'Max Range:'} {maxWalkRangeKm.toFixed(2)} km
            </span>
          )}

          <button
            type="button"
            className={`btn btn-sm ${pickingWaypoint ? 'btn-cyan' : ''}`}
            disabled={!canAct}
            onClick={() => {
              setPickingWaypoint((v) => !v);
              setDraftWpCoords(null);
            }}
          >
            <MapPin size={13} aria-hidden="true" />
            {pickingWaypoint
              ? isEs
                ? 'Hacé clic en el mapa...'
                : 'Click on the map...'
              : isEs
                ? '+ Marcar Waypoint'
                : '+ Drop Waypoint'}
          </button>

          {hexCells.length > 0 && (
            <>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  downloadFile(
                    `meshradar-coverage-${Date.now()}.geojson`,
                    exportCoverageToGeoJson(hexCells, wardriveSamples),
                    'application/geo+json'
                  )
                }
              >
                <Download size={12} aria-hidden="true" />
                {t('exportGeoJson')}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  downloadFile(
                    `meshradar-coverage-${Date.now()}.kml`,
                    exportCoverageToKml(hexCells),
                    'application/vnd.google-earth.kml+xml'
                  )
                }
              >
                <Download size={12} aria-hidden="true" />
                {t('exportKml')}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                aria-label="Clear wardrive hexes"
                onClick={onClearWardriving}
              >
                <Trash2 size={12} aria-hidden="true" />
              </button>
            </>
          )}
        </div>

        {/* Map Styles + Color Layer Toggles */}
        <div className="toolbar-group">
          <Layers size={13} color="var(--text-secondary)" aria-hidden="true" />
          {(
            [
              ['neon', 'Neon 3D'],
              ['daylight', isEs ? 'Color / Día' : 'Color Day'],
              ['dark', 'Dark'],
              ['sat', isEs ? 'Satélite' : 'Satellite'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`filter-pill ${mapStyle === id ? 'active' : ''}`}
              aria-pressed={mapStyle === id}
              onClick={() => setMapStyle(id)}
            >
              {label}
            </button>
          ))}

          <button
            type="button"
            className={`filter-pill ${mode3d ? 'active' : ''}`}
            aria-pressed={mode3d}
            onClick={() => setMode3d((v) => !v)}
          >
            <Box size={11} aria-hidden="true" />
            3D
          </button>

          <button
            type="button"
            className={`filter-pill ${showLinks ? 'active' : ''}`}
            aria-pressed={showLinks}
            onClick={() => setShowLinks((v) => !v)}
          >
            {isEs ? 'Enlaces' : 'Links'}
          </button>

          <button
            type="button"
            className={`filter-pill ${showHexes ? 'active' : ''}`}
            aria-pressed={showHexes}
            onClick={() => setShowHexes((v) => !v)}
          >
            Hex
          </button>

          <button
            type="button"
            className={`filter-pill ${showLabels ? 'active' : ''}`}
            aria-pressed={showLabels}
            onClick={() => setShowLabels((v) => !v)}
          >
            <Tag size={11} aria-hidden="true" />
            {isEs ? 'Nombres' : 'Labels'}
          </button>

          <button
            type="button"
            className={`filter-pill ${onlyOnline ? 'active' : ''}`}
            aria-pressed={onlyOnline}
            onClick={() => setOnlyOnline((v) => !v)}
          >
            ● {t('filterOnline')} ({geoNodes.length})
          </button>
        </div>
      </div>

      {/* Inline Waypoint Creation Bar */}
      {draftWpCoords && (
        <form
          onSubmit={handleConfirmWaypoint}
          className="info-banner"
          style={{ flexWrap: 'wrap', gap: '0.5rem' }}
        >
          <span className="node-id">
            📍 {draftWpCoords.lat.toFixed(5)}, {draftWpCoords.lon.toFixed(5)}
          </span>
          <input
            type="text"
            className="input"
            style={{ minWidth: 160 }}
            maxLength={30}
            required
            placeholder={isEs ? 'Nombre del Waypoint' : 'Waypoint name'}
            value={draftWpName}
            onChange={(e) => setDraftWpName(e.target.value)}
          />
          <input
            type="text"
            className="input"
            style={{ minWidth: 180, flex: 1 }}
            maxLength={100}
            placeholder={isEs ? 'Notas RF (opcional)' : 'RF notes (optional)'}
            value={draftWpDesc}
            onChange={(e) => setDraftWpDesc(e.target.value)}
          />
          <button type="submit" className="btn btn-primary btn-sm">
            {isEs ? 'Emitir Waypoint' : 'Broadcast Waypoint'}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            aria-label="Cancel waypoint"
            onClick={() => setDraftWpCoords(null)}
          >
            <X size={13} aria-hidden="true" />
          </button>
        </form>
      )}

      {/* Map Color Legend */}
      <div
        className="node-id"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.85rem',
          alignItems: 'center',
          padding: '0.4rem 0.7rem',
          background: 'var(--bg-inset)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-sm)',
        }}
      >
        <span>
          <span style={{ color: '#38e8ff' }}>●</span> {isEs ? 'Tu Radio' : 'Your Radio'}
        </span>
        <span>
          <span style={{ color: '#3ff085' }}>●</span> SNR ≥ +5 dB
        </span>
        <span>
          <span style={{ color: '#ffbe3b' }}>●</span> SNR -5..+5 dB / Autopistas
        </span>
        <span>
          <span style={{ color: '#ff5d6c' }}>●</span> SNR &lt; -5 dB
        </span>
        <span>
          <span style={{ color: '#2dd4bf' }}>━</span> {isEs ? 'Avenidas' : 'Avenues'}
        </span>
        <span style={{ marginLeft: 'auto', opacity: 0.8 }}>
          {isEs
            ? 'Clic derecho + arrastrar = Rotar / Inclinar 3D · Clic en nodo = Ficha'
            : 'Right-drag = Rotate / Tilt 3D · Click node = Inspect'}
        </span>
      </div>

      <div className="map-studio-grid">
        <div
          ref={mapElRef}
          className="map-container"
          aria-label={t('tabMap')}
        />

        <FresnelPanel
          geoNodes={geoNodes}
          myNode={myNode}
          frequencyMhz={frequencyMhz}
          selectedNodeANum={fresnelPair.a}
          selectedNodeBNum={fresnelPair.b}
          onChangePair={onChangeFresnelPair}
        />
      </div>
    </div>
  );
}
