import {
  haversineKm,
  type AntennaSession,
  type AsymmetricLink,
  type CoverageSample,
  type ElevationProfilePoint,
  type FresnelAnalysis,
  type HexCoverageCell,
  type NeighborEdge,
} from './types.ts';

export interface LoRaModemParams {
  bwKhz: number;
  sf: number;
  cr: number; // denominator: 5 -> 4/5, 8 -> 4/8
}

const MODEM_PRESET_TABLE: Record<string, LoRaModemParams> = {
  LONG_FAST: { bwKhz: 250, sf: 11, cr: 5 },
  LONG_SLOW: { bwKhz: 125, sf: 12, cr: 8 },
  VERY_LONG_SLOW: { bwKhz: 62.5, sf: 12, cr: 8 },
  LONG_MODERATE: { bwKhz: 125, sf: 11, cr: 8 },
  MEDIUM_SLOW: { bwKhz: 250, sf: 10, cr: 5 },
  MEDIUM_FAST: { bwKhz: 250, sf: 9, cr: 5 },
  SHORT_SLOW: { bwKhz: 250, sf: 8, cr: 5 },
  SHORT_FAST: { bwKhz: 250, sf: 7, cr: 5 },
  SHORT_TURBO: { bwKhz: 500, sf: 7, cr: 5 },
};

const REGION_BAND_TABLE: Record<string, { freqStart: number; freqEnd: number }> = {
  US: { freqStart: 902.0, freqEnd: 928.0 },
  ANZ: { freqStart: 915.0, freqEnd: 928.0 },
  BR_902: { freqStart: 902.0, freqEnd: 907.5 },
  EU_868: { freqStart: 869.4, freqEnd: 869.65 },
  EU_433: { freqStart: 433.0, freqEnd: 434.0 },
  CN: { freqStart: 470.0, freqEnd: 510.0 },
  JP: { freqStart: 920.8, freqEnd: 927.8 },
  KR: { freqStart: 920.0, freqEnd: 923.0 },
  TW: { freqStart: 920.0, freqEnd: 925.0 },
  RU: { freqStart: 868.7, freqEnd: 869.2 },
  IN: { freqStart: 865.0, freqEnd: 867.0 },
  NZ_865: { freqStart: 864.0, freqEnd: 868.0 },
  TH: { freqStart: 920.0, freqEnd: 925.0 },
  UA_868: { freqStart: 868.0, freqEnd: 868.6 },
  UA_433: { freqStart: 433.0, freqEnd: 434.7 },
  MY_919: { freqStart: 919.0, freqEnd: 924.0 },
  SG_923: { freqStart: 917.0, freqEnd: 925.0 },
  LORA_24: { freqStart: 2400.0, freqEnd: 2483.5 },
};

export function getModemParams(
  preset = 'LONG_FAST',
  overrideBw?: number,
  overrideSf?: number,
  overrideCr?: number
): LoRaModemParams {
  const base = MODEM_PRESET_TABLE[preset] ?? MODEM_PRESET_TABLE.LONG_FAST;
  return {
    bwKhz: overrideBw && overrideBw > 0 ? overrideBw : base.bwKhz,
    sf: overrideSf && overrideSf >= 5 ? overrideSf : base.sf,
    cr: overrideCr && overrideCr >= 5 ? overrideCr : base.cr,
  };
}

/**
 * DJB2 hash used by Meshtastic firmware to compute default frequency slot from channel name.
 */
function djb2Hash(str: string): number {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash + str.charCodeAt(i)) >>> 0;
  }
  return hash >>> 0;
}

export function resolveRegionFrequencyMhz(
  region = 'US',
  modemPreset = 'LONG_FAST',
  channelNum?: number,
  overrideFreq?: number,
  primaryChannelName = 'LongFast'
): number {
  if (overrideFreq && overrideFreq > 100) {
    return Number(overrideFreq.toFixed(3));
  }
  const band = REGION_BAND_TABLE[region] ?? REGION_BAND_TABLE.US;
  const { bwKhz } = getModemParams(modemPreset);
  const bwMhz = bwKhz / 1000;
  const numChannels = Math.max(1, Math.floor((band.freqEnd - band.freqStart) / bwMhz));
  const slot =
    channelNum && channelNum > 0
      ? (channelNum - 1) % numChannels
      : djb2Hash(primaryChannelName) % numChannels;
  const freq = band.freqStart + bwMhz / 2 + slot * bwMhz;
  return Number(freq.toFixed(3));
}

/**
 * Exact Semtech SX1262 LoRa Time-on-Air formula in milliseconds.
 * Meshtastic radio header adds 16 bytes on top of decoded payload bytes, preamble = 16 symbols.
 */
export function calculateLoRaAirtimeMs(
  payloadBytes: number,
  params: LoRaModemParams = MODEM_PRESET_TABLE.LONG_FAST,
  preambleSymbols = 16
): number {
  const totalBytes = Math.max(16, payloadBytes + 16);
  const bwHz = params.bwKhz * 1000;
  const tSymMs = (Math.pow(2, params.sf) / bwHz) * 1000;
  const lowDataRateOpt = tSymMs >= 16.0 ? 1 : 0;
  const crc = 1;
  const explicitHeader = 0; // IH=0 -> explicit header enabled
  const crOffset = Math.max(1, Math.min(4, params.cr - 4));

  const tPreamble = (preambleSymbols + 4.25) * tSymMs;
  const numerator = 8 * totalBytes - 4 * params.sf + 28 + 16 * crc - 20 * explicitHeader;
  const denominator = 4 * (params.sf - 2 * lowDataRateOpt);
  const payloadSymNb = 8 + Math.max(Math.ceil(numerator / denominator) * (crOffset + 4), 0);
  const tPayload = payloadSymNb * tSymMs;
  return Number((tPreamble + tPayload).toFixed(1));
}

/**
 * ITU-R P.526 Knife-Edge Diffraction Loss approximation in dB from Fresnel-Kirchhoff parameter v.
 */
export function knifeEdgeLossDb(v: number): number {
  if (v <= -0.78) return 0;
  const val = Math.sqrt(Math.pow(v - 0.1, 2) + 1) + v - 0.1;
  return Math.max(0, Number((6.9 + 20 * Math.log10(val)).toFixed(1)));
}

/**
 * Fetch real SRTM 90m DEM elevations from Open-Meteo (free, no key, CORS enabled),
 * falling back cleanly to deterministic synthetic terrain if offline.
 */
async function fetchElevationsMeters(
  coords: Array<{ lat: number; lon: number }>
): Promise<{ elevations: number[]; synthetic: boolean }> {
  try {
    const lats = coords.map((c) => c.lat.toFixed(5)).join(',');
    const lons = coords.map((c) => c.lon.toFixed(5)).join(',');
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 5500);
    const res = await fetch(
      `https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lons}`,
      { signal: ctrl.signal }
    );
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { elevation?: number[] };
    if (Array.isArray(data.elevation) && data.elevation.length === coords.length) {
      return {
        elevations: data.elevation.map((e) => (Number.isFinite(e) ? e : 0)),
        synthetic: false,
      };
    }
    throw new Error('Malformed elevation response');
  } catch {
    // Offline fallback: do not fabricate fake hills — use flat 0m reference (pure Earth curvature + Fresnel)
    return { elevations: coords.map(() => 0), synthetic: true };
  }
}

export async function analyzeFresnelLink(opts: {
  latA: number;
  lonA: number;
  mastAMeters: number;
  latB: number;
  lonB: number;
  mastBMeters: number;
  frequencyMhz: number;
  samples?: number;
}): Promise<FresnelAnalysis> {
  const samples = Math.min(80, Math.max(24, opts.samples ?? 56));
  const totalDistanceKm = Math.max(0.05, haversineKm(opts.latA, opts.lonA, opts.latB, opts.lonB));
  const totalDistM = totalDistanceKm * 1000;
  const freqMhz = opts.frequencyMhz > 100 ? opts.frequencyMhz : 915;
  const wavelengthM = 299.792458 / freqMhz;

  // Effective Earth radius with k = 4/3 standard atmospheric refraction
  const effectiveEarthRadiusM = 6_371_000 * (4 / 3);

  const coords: Array<{ lat: number; lon: number }> = [];
  for (let i = 0; i < samples; i++) {
    const t = i / (samples - 1);
    coords.push({
      lat: opts.latA + (opts.latB - opts.latA) * t,
      lon: opts.lonA + (opts.lonB - opts.lonA) * t,
    });
  }

  const { elevations, synthetic } = await fetchElevationsMeters(coords);
  const startAntHeight = elevations[0] + opts.mastAMeters;
  const endAntHeight = elevations[elevations.length - 1] + opts.mastBMeters;

  const points: ElevationProfilePoint[] = [];
  let minClearanceRatio = 99;
  let maxObstructionM = -999;
  let maxKnifeV = -5;
  let neededExtraMast = 0;

  for (let i = 0; i < samples; i++) {
    const t = i / (samples - 1);
    const d1 = totalDistM * t;
    const d2 = totalDistM - d1;
    const terrainM = elevations[i];
    const earthBulgeM = (d1 * d2) / (2 * effectiveEarthRadiusM);
    const effectiveGroundM = terrainM + earthBulgeM;
    const losHeightM = startAntHeight + (endAntHeight - startAntHeight) * t;

    const fresnelRadiusM =
      d1 > 0 && d2 > 0 ? Math.sqrt((wavelengthM * d1 * d2) / (d1 + d2)) : 0;

    if (i > 0 && i < samples - 1 && fresnelRadiusM > 0.05) {
      const clearanceM = losHeightM - effectiveGroundM;
      const ratio = clearanceM / fresnelRadiusM;
      if (ratio < minClearanceRatio) minClearanceRatio = ratio;

      const obstruction = effectiveGroundM - losHeightM;
      if (obstruction > maxObstructionM) maxObstructionM = obstruction;

      // Knife-edge parameter v = h * sqrt(2 * (d1 + d2) / (lambda * d1 * d2)) = obstruction / (fresnelRadius / sqrt(2))
      const v = (obstruction * Math.SQRT2) / fresnelRadiusM;
      if (v > maxKnifeV) maxKnifeV = v;

      // Extra mast height at node A (assuming linear lift t-weighted, symmetric or local mast lift)
      const targetClearanceM = 0.6 * fresnelRadiusM;
      if (clearanceM < targetClearanceM) {
        const deficit = targetClearanceM - clearanceM;
        const localLiftFactor = Math.max(0.25, 1 - t);
        neededExtraMast = Math.max(neededExtraMast, deficit / localLiftFactor);
      }
    }

    points.push({
      distanceKm: Number(((d1 / 1000)).toFixed(3)),
      latitude: coords[i].lat,
      longitude: coords[i].lon,
      terrainM: Number(terrainM.toFixed(1)),
      earthBulgeM: Number(earthBulgeM.toFixed(2)),
      effectiveGroundM: Number(effectiveGroundM.toFixed(1)),
      losHeightM: Number(losHeightM.toFixed(1)),
      fresnelLower60M: Number((losHeightM - 0.6 * fresnelRadiusM).toFixed(1)),
      fresnelLower100M: Number((losHeightM - fresnelRadiusM).toFixed(1)),
      fresnelUpper100M: Number((losHeightM + fresnelRadiusM).toFixed(1)),
      fresnelRadiusM: Number(fresnelRadiusM.toFixed(2)),
    });
  }

  if (minClearanceRatio === 99) minClearanceRatio = 1.5;
  if (maxObstructionM === -999) maxObstructionM = 0;

  const diffLoss = knifeEdgeLossDb(maxKnifeV);
  const fsplDb = Number(
    (32.44 + 20 * Math.log10(totalDistanceKm) + 20 * Math.log10(freqMhz)).toFixed(1)
  );

  const status: FresnelAnalysis['status'] =
    minClearanceRatio >= 0.6
      ? 'clear'
      : minClearanceRatio >= 0
        ? 'fresnel_partial'
        : 'blocked';

  return {
    totalDistanceKm: Number(totalDistanceKm.toFixed(2)),
    frequencyMhz: freqMhz,
    points,
    minClearanceRatio: Number(minClearanceRatio.toFixed(2)),
    maxObstructionM: Number(maxObstructionM.toFixed(1)),
    knifeEdgeLossDb: diffLoss,
    freeSpacePathLossDb: fsplDb,
    estimatedLinkBudgetLossDb: Number((fsplDb + diffLoss).toFixed(1)),
    status,
    recommendedExtraMastM: Math.min(80, Math.ceil(neededExtraMast)),
    syntheticFallback: synthetic,
  };
}

/**
 * Detects asymmetric links where A->B SNR and B->A SNR differ significantly.
 */
export function detectAsymmetricLinks(edges: NeighborEdge[], thresholdDb = 5.5): AsymmetricLink[] {
  const byKey = new Map<string, NeighborEdge>();
  for (const e of edges) {
    if (e.snr !== undefined) {
      byKey.set(`${e.fromNum}->${e.toNum}`, e);
    }
  }

  const visited = new Set<string>();
  const results: AsymmetricLink[] = [];

  for (const e of edges) {
    if (e.snr === undefined) continue;
    const pairId =
      e.fromNum < e.toNum ? `${e.fromNum}:${e.toNum}` : `${e.toNum}:${e.fromNum}`;
    if (visited.has(pairId)) continue;

    const rev = byKey.get(`${e.toNum}->${e.fromNum}`);
    if (!rev || rev.snr === undefined) continue;
    visited.add(pairId);

    const delta = Math.abs(e.snr - rev.snr);
    if (delta >= thresholdDb) {
      const weakerDirection = e.snr < rev.snr ? 'AtoB' : 'BtoA';
      results.push({
        nodeANum: e.fromNum,
        nodeBNum: e.toNum,
        snrAtoB: e.snr,
        snrBtoA: rev.snr,
        deltaDb: Number(delta.toFixed(2)),
        weakerDirection,
        diagnosisKey: delta >= 10 ? 'tx_power_mismatch' : 'local_noise_floor',
      });
    }
  }

  return results.sort((a, b) => b.deltaDb - a.deltaDb);
}

/**
 * Projects GPS Wardriving samples onto flat-topped hexagonal cells (~220m radius default).
 */
export function aggregateWardriveHexes(
  samples: CoverageSample[],
  hexRadiusMeters = 220
): HexCoverageCell[] {
  if (samples.length === 0) return [];
  const refLat = samples[0].latitude;
  const metersPerDegLat = 111_320;
  const metersPerDegLon = Math.max(10_000, 111_320 * Math.cos((refLat * Math.PI) / 180));

  const buckets = new Map<
    string,
    { q: number; r: number; samples: CoverageSample[] }
  >();

  for (const s of samples) {
    const x = (s.longitude - samples[0].longitude) * metersPerDegLon;
    const y = (s.latitude - refLat) * metersPerDegLat;

    // Axial flat-top hex coordinates
    const qf = ((2 / 3) * x) / hexRadiusMeters;
    const rf = ((-1 / 3) * x + (Math.sqrt(3) / 3) * y) / hexRadiusMeters;
    const sf = -qf - rf;

    let q = Math.round(qf);
    let r = Math.round(rf);
    const sr = Math.round(sf);
    const dq = Math.abs(q - qf);
    const dr = Math.abs(r - rf);
    const ds = Math.abs(sr - sf);
    if (dq > dr && dq > ds) q = -r - sr;
    else if (dr > ds) r = -q - sr;

    const key = `${q}:${r}`;
    const entry = buckets.get(key) ?? { q, r, samples: [] };
    entry.samples.push(s);
    buckets.set(key, entry);
  }

  const cells: HexCoverageCell[] = [];
  for (const [key, bucket] of buckets.entries()) {
    const cx = hexRadiusMeters * (3 / 2) * bucket.q;
    const cy = hexRadiusMeters * Math.sqrt(3) * (bucket.r + bucket.q / 2);
    const centerLat = refLat + cy / metersPerDegLat;
    const centerLon = samples[0].longitude + cx / metersPerDegLon;

    const vertices: [number, number][] = [];
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 180) * (60 * i);
      const vx = cx + hexRadiusMeters * Math.cos(angle);
      const vy = cy + hexRadiusMeters * Math.sin(angle);
      vertices.push([
        refLat + vy / metersPerDegLat,
        samples[0].longitude + vx / metersPerDegLon,
      ]);
    }

    const snrs = bucket.samples.map((s) => s.snr ?? 0);
    const rssis = bucket.samples.map((s) => s.rssi ?? -115);
    const bestSnr = Math.max(...snrs);
    const avgSnr = snrs.reduce((acc, v) => acc + v, 0) / snrs.length;
    const bestRssi = Math.max(...rssis);
    const directCount = bucket.samples.filter((s) => s.hops === 0).length;

    cells.push({
      key,
      centerLat,
      centerLon,
      vertices,
      sampleCount: bucket.samples.length,
      bestSnr: Number(bestSnr.toFixed(2)),
      avgSnr: Number(avgSnr.toFixed(2)),
      bestRssi,
      directCount,
    });
  }

  return cells;
}

export interface PeerAntennaComparison {
  fromNum: number;
  fromId: string;
  fromName: string;
  countA: number;
  countB: number;
  avgSnrA?: number;
  avgSnrB?: number;
  deltaSnr?: number;
  avgRssiA?: number;
  avgRssiB?: number;
  deltaRssi?: number;
  directInA: boolean;
  directInB: boolean;
}

export interface AntennaComparisonSummary {
  peers: PeerAntennaComparison[];
  sharedPeerCount: number;
  meanDeltaSnrDb: number;
  meanDeltaRssiDb: number;
  directNodesA: number;
  directNodesB: number;
  winner: 'A' | 'B' | 'tie';
}

export function compareAntennaSessions(
  sessionA: AntennaSession,
  sessionB: AntennaSession
): AntennaComparisonSummary {
  const group = (samples: AntennaSession['samples']) => {
    const map = new Map<
      number,
      { id: string; name: string; snrs: number[]; rssis: number[]; direct: boolean; count: number }
    >();
    for (const s of samples) {
      const cur = map.get(s.fromNum) ?? {
        id: s.fromId,
        name: s.fromName,
        snrs: [],
        rssis: [],
        direct: false,
        count: 0,
      };
      cur.count += 1;
      if (s.snr !== undefined) cur.snrs.push(s.snr);
      if (s.rssi !== undefined) cur.rssis.push(s.rssi);
      if (s.hops === 0) cur.direct = true;
      map.set(s.fromNum, cur);
    }
    return map;
  };

  const mapA = group(sessionA.samples);
  const mapB = group(sessionB.samples);
  const allNums = new Set<number>([...mapA.keys(), ...mapB.keys()]);

  const avg = (arr: number[]) =>
    arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2)) : undefined;

  const peers: PeerAntennaComparison[] = [];
  const snrDeltas: number[] = [];
  const rssiDeltas: number[] = [];

  for (const num of allNums) {
    const a = mapA.get(num);
    const b = mapB.get(num);
    const avgSnrA = a ? avg(a.snrs) : undefined;
    const avgSnrB = b ? avg(b.snrs) : undefined;
    const avgRssiA = a ? avg(a.rssis) : undefined;
    const avgRssiB = b ? avg(b.rssis) : undefined;

    const deltaSnr =
      avgSnrA !== undefined && avgSnrB !== undefined
        ? Number((avgSnrB - avgSnrA).toFixed(2))
        : undefined;
    const deltaRssi =
      avgRssiA !== undefined && avgRssiB !== undefined
        ? Number((avgRssiB - avgRssiA).toFixed(1))
        : undefined;

    if (deltaSnr !== undefined) snrDeltas.push(deltaSnr);
    if (deltaRssi !== undefined) rssiDeltas.push(deltaRssi);

    peers.push({
      fromNum: num,
      fromId: b?.id || a?.id || String(num),
      fromName: b?.name || a?.name || String(num),
      countA: a?.count ?? 0,
      countB: b?.count ?? 0,
      avgSnrA,
      avgSnrB,
      deltaSnr,
      avgRssiA,
      avgRssiB,
      deltaRssi,
      directInA: Boolean(a?.direct),
      directInB: Boolean(b?.direct),
    });
  }

  peers.sort((x, y) => Math.abs(y.deltaSnr ?? -99) - Math.abs(x.deltaSnr ?? -99));

  const meanDeltaSnrDb = snrDeltas.length
    ? Number((snrDeltas.reduce((a, b) => a + b, 0) / snrDeltas.length).toFixed(2))
    : 0;
  const meanDeltaRssiDb = rssiDeltas.length
    ? Number((rssiDeltas.reduce((a, b) => a + b, 0) / rssiDeltas.length).toFixed(1))
    : 0;

  const directNodesA = Array.from(mapA.values()).filter((v) => v.direct).length;
  const directNodesB = Array.from(mapB.values()).filter((v) => v.direct).length;

  const scoreB = meanDeltaSnrDb + (directNodesB - directNodesA) * 1.25;
  const winner: 'A' | 'B' | 'tie' =
    Math.abs(scoreB) < 0.4 ? 'tie' : scoreB > 0 ? 'B' : 'A';

  return {
    peers,
    sharedPeerCount: snrDeltas.length,
    meanDeltaSnrDb,
    meanDeltaRssiDb,
    directNodesA,
    directNodesB,
    winner,
  };
}
