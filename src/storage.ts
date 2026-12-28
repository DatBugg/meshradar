import type {
  CapturedPacket,
  ChatMessage,
  CoverageSample,
  HexCoverageCell,
  MeshNode,
  MeshWaypoint,
  NeighborEdge,
  RadioStatus,
  SessionSnapshot,
  TraceRouteResult,
} from './types';

const DB_NAME = 'meshradar_db';
const DB_VERSION = 2;
const STORES = [
  'nodes',
  'packets',
  'traces',
  'edges',
  'messages',
  'waypoints',
  'wardrive',
] as const;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('nodes')) {
        db.createObjectStore('nodes', { keyPath: 'num' });
      }
      if (!db.objectStoreNames.contains('packets')) {
        db.createObjectStore('packets', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('traces')) {
        db.createObjectStore('traces', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('edges')) {
        db.createObjectStore('edges', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('messages')) {
        db.createObjectStore('messages', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('waypoints')) {
        db.createObjectStore('waypoints', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('wardrive')) {
        db.createObjectStore('wardrive', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

async function getAll<T>(storeName: (typeof STORES)[number]): Promise<T[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result as T[]);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

async function putItem<T>(storeName: (typeof STORES)[number], item: T): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore quota/storage errors in private browsing
  }
}

let packetWritesSincePrune = 0;

async function prunePacketsIfNeeded(maxCount = 1500): Promise<void> {
  packetWritesSincePrune += 1;
  if (packetWritesSincePrune < 150) return;
  packetWritesSincePrune = 0;
  try {
    const all = await getAll<CapturedPacket>('packets');
    if (all.length <= maxCount) return;
    all.sort((a, b) => b.timestamp - a.timestamp);
    const toDelete = all.slice(maxCount);
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('packets', 'readwrite');
      const store = tx.objectStore('packets');
      for (const p of toDelete) store.delete(p.id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

const LEGACY_DEMO_NODE_NAMES = new Set<string>();

const LEGACY_DEMO_NODE_NUMS = new Set([
  2077244280,
  2740610024,
  851501234,
  3507356324,
  1983596447,
  1983600543,
  3021942289,
]);

export async function loadPersistedState(): Promise<{
  nodes: MeshNode[];
  packets: CapturedPacket[];
  traces: TraceRouteResult[];
  edges: NeighborEdge[];
  messages: ChatMessage[];
  waypoints: MeshWaypoint[];
  wardrive: CoverageSample[];
}> {
  const [rawNodes, rawPackets, rawTraces, rawEdges, rawMessages, rawWaypoints, rawWardrive] =
    await Promise.all([
      getAll<MeshNode>('nodes'),
      getAll<CapturedPacket>('packets'),
      getAll<TraceRouteResult>('traces'),
      getAll<NeighborEdge>('edges'),
      getAll<ChatMessage>('messages'),
      getAll<MeshWaypoint>('waypoints'),
      getAll<CoverageSample>('wardrive'),
    ]);

  // Auto-purge any legacy Demo Mode records that were previously saved into IndexedDB
  const staleDemoNodes = rawNodes.filter((n) => LEGACY_DEMO_NODE_NAMES.has(n.longName));
  const staleDemoPackets = rawPackets.filter(
    (p) => p.id.startsWith('demo-') || LEGACY_DEMO_NODE_NAMES.has(p.fromName)
  );
  const staleDemoTraces = rawTraces.filter((tr) => LEGACY_DEMO_NODE_NAMES.has(tr.targetName));
  const staleDemoEdges = rawEdges.filter(
    (e) => LEGACY_DEMO_NODE_NUMS.has(e.fromNum) || LEGACY_DEMO_NODE_NUMS.has(e.toNum)
  );
  const staleDemoMessages = rawMessages.filter(
    (m) => m.id.startsWith('demo-') || LEGACY_DEMO_NODE_NAMES.has(m.fromName)
  );
  const staleDemoWaypoints = rawWaypoints.filter(
    (w) => w.name === 'Chacarita Relay Test' || LEGACY_DEMO_NODE_NUMS.has(w.fromNum)
  );
  const staleDemoWardrive = rawWardrive.filter(
    (s) => s.id.startsWith('demo-') || LEGACY_DEMO_NODE_NAMES.has(s.fromName)
  );

  const purgeBatch: Array<[(typeof STORES)[number], Array<string | number>]> = [
    ['nodes', staleDemoNodes.map((n) => n.num)],
    ['packets', staleDemoPackets.map((p) => p.id)],
    ['traces', staleDemoTraces.map((tr) => tr.id)],
    ['edges', staleDemoEdges.map((e) => e.id)],
    ['messages', staleDemoMessages.map((m) => m.id)],
    ['waypoints', staleDemoWaypoints.map((w) => w.id)],
    ['wardrive', staleDemoWardrive.map((s) => s.id)],
  ];
  if (purgeBatch.some(([, ids]) => ids.length > 0)) {
    try {
      const db = await openDb();
      for (const [storeName, ids] of purgeBatch) {
        if (ids.length === 0) continue;
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        for (const id of ids) store.delete(id);
      }
    } catch {
      // ignore
    }
  }

  const nodes = rawNodes.filter((n) => !LEGACY_DEMO_NODE_NAMES.has(n.longName));
  const packets = rawPackets.filter(
    (p) => !p.id.startsWith('demo-') && !LEGACY_DEMO_NODE_NAMES.has(p.fromName)
  );
  const traces = rawTraces.filter((tr) => !LEGACY_DEMO_NODE_NAMES.has(tr.targetName));
  const edges = rawEdges.filter(
    (e) => !LEGACY_DEMO_NODE_NUMS.has(e.fromNum) && !LEGACY_DEMO_NODE_NUMS.has(e.toNum)
  );
  const messages = rawMessages.filter(
    (m) => !m.id.startsWith('demo-') && !LEGACY_DEMO_NODE_NAMES.has(m.fromName)
  );
  const waypoints = rawWaypoints.filter(
    (w) => w.name !== 'Chacarita Relay Test' && !LEGACY_DEMO_NODE_NUMS.has(w.fromNum)
  );
  const wardrive = rawWardrive.filter(
    (s) => !s.id.startsWith('demo-') && !LEGACY_DEMO_NODE_NAMES.has(s.fromName)
  );
  packets.sort((a, b) => b.timestamp - a.timestamp);
  traces.sort((a, b) => b.timestamp - a.timestamp);
  messages.sort((a, b) => a.timestamp - b.timestamp);
  wardrive.sort((a, b) => a.timestamp - b.timestamp);

  // Normalize legacy v1 nodes that lacked history arrays
  const normalizedNodes = nodes.map((n) => ({
    ...n,
    airtimeMsTotal: n.airtimeMsTotal ?? 0,
    snrHistory: n.snrHistory ?? [],
    rssiHistory: n.rssiHistory ?? [],
    batteryHistory: n.batteryHistory ?? [],
    chUtilHistory: n.chUtilHistory ?? [],
  }));

  const normalizedPackets = packets.slice(0, 800).map((p) => ({
    ...p,
    portNum: p.portNum ?? 0,
    byteLength: p.byteLength ?? 0,
    airtimeMs: p.airtimeMs ?? 0,
    duplicateCount: p.duplicateCount ?? 1,
    rawHex: p.rawHex ?? '',
    decodedFields: p.decodedFields ?? {},
  }));

  return {
    nodes: normalizedNodes,
    packets: normalizedPackets,
    traces: traces.slice(0, 150),
    edges,
    messages: messages.slice(-300),
    waypoints,
    wardrive: wardrive.slice(-3000),
  };
}

export const persistNode = (node: MeshNode) => putItem('nodes', node);
export const persistPacket = async (pkt: CapturedPacket) => {
  await putItem('packets', pkt);
  void prunePacketsIfNeeded();
};
export const persistTrace = (trace: TraceRouteResult) => putItem('traces', trace);
export const persistEdge = (edge: NeighborEdge) => putItem('edges', edge);
export const persistMessage = (msg: ChatMessage) => putItem('messages', msg);
export const persistWaypoint = (wp: MeshWaypoint) => putItem('waypoints', wp);
export const persistWardriveSample = (sample: CoverageSample) => putItem('wardrive', sample);

export async function clearWardriveStore(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('wardrive', 'readwrite');
      tx.objectStore('wardrive').clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function clearTracesStore(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('traces', 'readwrite');
      tx.objectStore('traces').clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function deletePersistedNode(nodeNum: number): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('nodes', 'readwrite');
      tx.objectStore('nodes').delete(nodeNum);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function clearPersistedState(): Promise<void> {
  try {
    const db = await openDb();
    await Promise.all(
      STORES.map(
        (store) =>
          new Promise<void>((resolve, reject) => {
            const tx = db.transaction(store, 'readwrite');
            tx.objectStore(store).clear();
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          })
      )
    );
  } catch {
    // ignore
  }
}

export function downloadFile(filename: string, content: string, mime = 'application/json') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function fuzzCoord(val: number | undefined, meters: number, seed: number): number | undefined {
  if (val === undefined || meters <= 0) return val;
  // ~111,320 meters per degree
  const deg = meters / 111_320;
  const offset = Math.sin(seed * 12.9898) * deg;
  return Number((val + offset).toFixed(4));
}

export function buildSessionSnapshot(opts: {
  radio: RadioStatus;
  nodes: MeshNode[];
  edges: NeighborEdge[];
  traces: TraceRouteResult[];
  packets: CapturedPacket[];
  waypoints: MeshWaypoint[];
  wardrive: CoverageSample[];
  privacyFuzzedMeters?: number;
}): SessionSnapshot {
  const fuzz = opts.privacyFuzzedMeters ?? 0;
  const nodes = opts.nodes.map((n) =>
    fuzz > 0 && n.isMyNode
      ? {
          ...n,
          latitude: fuzzCoord(n.latitude, fuzz, n.num),
          longitude: fuzzCoord(n.longitude, fuzz, n.num + 7),
        }
      : n
  );

  return {
    format: 'meshradar-snapshot-v2',
    exportedAt: new Date().toISOString(),
    privacyFuzzedMeters: fuzz,
    radio: {
      myNodeNum: opts.radio.myNodeNum,
      myNodeId: opts.radio.myNodeId,
      hwModel: opts.radio.hwModel,
      firmwareVersion: opts.radio.firmwareVersion,
      region: opts.radio.region,
      modemPreset: opts.radio.modemPreset,
      frequency: opts.radio.frequency,
      txPower: opts.radio.txPower,
    },
    nodes,
    edges: opts.edges,
    traces: opts.traces,
    packets: opts.packets.slice(0, 500),
    waypoints: opts.waypoints,
    wardrive: opts.wardrive,
  };
}

export function parseSessionSnapshot(rawJson: string): SessionSnapshot {
  const parsed = JSON.parse(rawJson) as Partial<SessionSnapshot> & {
    nodes?: MeshNode[];
    edges?: NeighborEdge[];
    traces?: TraceRouteResult[];
    packets?: CapturedPacket[];
  };
  if (!Array.isArray(parsed.nodes)) {
    throw new Error('Invalid MeshRadar snapshot file (missing nodes array).');
  }
  return {
    format: 'meshradar-snapshot-v2',
    exportedAt: parsed.exportedAt ?? new Date().toISOString(),
    privacyFuzzedMeters: parsed.privacyFuzzedMeters ?? 0,
    radio: parsed.radio ?? {},
    nodes: parsed.nodes.map((n) => ({
      ...n,
      airtimeMsTotal: n.airtimeMsTotal ?? 0,
      snrHistory: n.snrHistory ?? [],
      rssiHistory: n.rssiHistory ?? [],
      batteryHistory: n.batteryHistory ?? [],
      chUtilHistory: n.chUtilHistory ?? [],
    })),
    edges: Array.isArray(parsed.edges) ? parsed.edges : [],
    traces: Array.isArray(parsed.traces) ? parsed.traces : [],
    packets: Array.isArray(parsed.packets)
      ? parsed.packets.map((p) => ({
          ...p,
          portNum: p.portNum ?? 0,
          byteLength: p.byteLength ?? 0,
          airtimeMs: p.airtimeMs ?? 0,
          duplicateCount: p.duplicateCount ?? 1,
          rawHex: p.rawHex ?? '',
          decodedFields: p.decodedFields ?? {},
        }))
      : [],
    waypoints: Array.isArray(parsed.waypoints) ? parsed.waypoints : [],
    wardrive: Array.isArray(parsed.wardrive) ? parsed.wardrive : [],
  };
}

export function exportNodesToCsv(nodes: MeshNode[]): string {
  const header = [
    'id',
    'longName',
    'shortName',
    'hwModel',
    'role',
    'hopsAway',
    'snr',
    'rssi',
    'latitude',
    'longitude',
    'altitude',
    'batteryLevel',
    'voltage',
    'channelUtilization',
    'airUtilTx',
    'packetCount',
    'airtimeMsTotal',
    'lastHeardISO',
  ];
  const rows = nodes.map((n) =>
    [
      n.id,
      `"${(n.longName || '').replace(/"/g, '""')}"`,
      `"${(n.shortName || '').replace(/"/g, '""')}"`,
      n.hwModel,
      n.role,
      n.hopsAway ?? '',
      n.snr ?? '',
      n.rssi ?? '',
      n.latitude ?? '',
      n.longitude ?? '',
      n.altitude ?? '',
      n.batteryLevel ?? '',
      n.voltage ?? '',
      n.channelUtilization?.toFixed(2) ?? '',
      n.airUtilTx?.toFixed(2) ?? '',
      n.packetCount,
      Math.round(n.airtimeMsTotal ?? 0),
      new Date(n.lastHeard).toISOString(),
    ].join(',')
  );
  return [header.join(','), ...rows].join('\n');
}

export function exportCoverageToGeoJson(
  cells: HexCoverageCell[],
  samples: CoverageSample[]
): string {
  const features: unknown[] = cells.map((cell) => ({
    type: 'Feature',
    properties: {
      kind: 'hex_cell',
      sampleCount: cell.sampleCount,
      bestSnrDb: cell.bestSnr,
      avgSnrDb: cell.avgSnr,
      bestRssiDbm: cell.bestRssi,
      directZeroHopSamples: cell.directCount,
    },
    geometry: {
      type: 'Polygon',
      coordinates: [
        [...cell.vertices.map(([lat, lon]) => [lon, lat]), [cell.vertices[0][1], cell.vertices[0][0]]],
      ],
    },
  }));

  for (const s of samples) {
    features.push({
      type: 'Feature',
      properties: {
        kind: 'rx_sample',
        timestamp: new Date(s.timestamp).toISOString(),
        fromName: s.fromName,
        snrDb: s.snr ?? null,
        rssiDbm: s.rssi ?? null,
        hops: s.hops ?? null,
      },
      geometry: {
        type: 'Point',
        coordinates: [s.longitude, s.latitude],
      },
    });
  }

  return JSON.stringify(
    {
      type: 'FeatureCollection',
      name: 'MeshRadar_RF_Coverage',
      features,
    },
    null,
    2
  );
}

export function exportCoverageToKml(cells: HexCoverageCell[]): string {
  const placemarks = cells
    .map((c) => {
      const ring = [...c.vertices, c.vertices[0]]
        .map(([lat, lon]) => `${lon.toFixed(6)},${lat.toFixed(6)},0`)
        .join(' ');
      return `    <Placemark>
      <name>SNR ${c.bestSnr} dB (${c.sampleCount} pkts)</name>
      <description>Avg SNR: ${c.avgSnr} dB | Best RSSI: ${c.bestRssi} dBm | 0-hop: ${c.directCount}</description>
      <Polygon>
        <outerBoundaryIs><LinearRing><coordinates>${ring}</coordinates></LinearRing></outerBoundaryIs>
      </Polygon>
    </Placemark>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>MeshRadar RF Coverage Heatmap</name>
${placemarks}
  </Document>
</kml>`;
}
