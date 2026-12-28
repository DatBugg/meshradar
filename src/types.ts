export interface TelemetryPoint {
  ts: number;
  value: number;
}

export interface MeshNode {
  num: number;
  id: string; // e.g. "!12ab34cd"
  longName: string;
  shortName: string;
  hwModel: string;
  role: string;
  isMyNode?: boolean;
  hopsAway?: number;
  snr?: number;
  rssi?: number;
  lastHeard: number; // ms timestamp (0 if unknown in Flash NodeDB)
  heardLiveRf?: boolean; // true if heard over live RF in current session
  lastPingStatus?: 'idle' | 'pinging' | 'online' | 'unreachable';
  lastPingRttMs?: number;
  lastPingAt?: number;
  latitude?: number;
  longitude?: number;
  altitude?: number;
  satsInView?: number;
  groundSpeed?: number;
  precisionBits?: number;
  batteryLevel?: number;
  voltage?: number;
  channelUtilization?: number;
  airUtilTx?: number;
  uptimeSeconds?: number;
  temperature?: number;
  relativeHumidity?: number;
  barometricPressure?: number;
  iaq?: number;
  lastRelayHex?: string;
  packetCount: number;
  airtimeMsTotal: number;
  snrHistory: TelemetryPoint[];
  rssiHistory: TelemetryPoint[];
  batteryHistory: TelemetryPoint[];
  chUtilHistory: TelemetryPoint[];
}

export interface CapturedPacket {
  id: string;
  packetId: number;
  timestamp: number; // ms
  fromNum: number;
  fromId: string;
  fromName: string;
  toNum: number;
  toId: string;
  portNum: number;
  portName: string;
  summary: string;
  rssi?: number;
  snr?: number;
  hops?: number;
  hopLimit?: number;
  hopStart?: number;
  channel: number;
  byteLength: number;
  airtimeMs: number;
  relayNodeHex?: string;
  wantAck?: boolean;
  viaMqtt?: boolean;
  duplicateCount: number;
  rawHex: string;
  decodedFields: Record<string, string | number | boolean>;
}

export interface TraceRouteResult {
  id: string;
  timestamp: number;
  targetNum: number;
  targetId: string;
  targetName: string;
  status: 'pending' | 'completed' | 'timeout' | 'cancelled';
  errorReason?: string;
  routeTowards: number[]; // intermediate node nums
  snrTowards: number[]; // scaled dB (raw / 4)
  routeBack: number[];
  snrBack: number[];
  rttMs?: number;
}

export interface NeighborEdge {
  id: string; // `${fromNum}->${toNum}`
  fromNum: number;
  toNum: number;
  snr?: number;
  source: 'direct' | 'traceroute' | 'neighborinfo';
  lastSeen: number;
}

export interface AsymmetricLink {
  nodeANum: number;
  nodeBNum: number;
  snrAtoB: number;
  snrBtoA: number;
  deltaDb: number;
  weakerDirection: 'AtoB' | 'BtoA';
  diagnosisKey: 'tx_power_mismatch' | 'local_noise_floor' | 'balanced';
}

export type AckState = 'sending' | 'ack_direct' | 'ack_implicit' | 'failed';

export interface MessageRecipientStatus {
  num: number;
  name: string;
  status: 'pending' | 'ack' | 'failed';
  rttMs?: number;
  error?: string;
}

export interface ChatMessage {
  id: string;
  packetId: number;
  timestamp: number;
  fromNum: number;
  fromId: string;
  fromName: string;
  toNum: number; // 0xffffffff for channel broadcast, -2 for Multi-DM Ack Group
  channel: number;
  text: string;
  isOutgoing: boolean;
  ackState: AckState;
  errorReason?: string;
  rttMs?: number;
  snr?: number;
  rssi?: number;
  hops?: number;
  // Level 1: Passive RF relay echoes overheard on the air (0 extra traffic)
  relayEchoCount?: number;
  relayHexes?: string[];
  // Level 2 (Multi-DM) & Level 3 (Optional ✓ channel receipts)
  confirmedBy?: MessageRecipientStatus[];
}

export interface MeshWaypoint {
  id: number;
  name: string;
  description: string;
  latitude: number;
  longitude: number;
  expire?: number;
  fromNum: number;
  updatedAt: number;
}

export interface CoverageSample {
  id: string;
  timestamp: number;
  latitude: number;
  longitude: number;
  snr?: number;
  rssi?: number;
  fromNum: number;
  fromName: string;
  hops?: number;
}

export interface HexCoverageCell {
  key: string;
  centerLat: number;
  centerLon: number;
  vertices: [number, number][];
  sampleCount: number;
  bestSnr: number;
  avgSnr: number;
  bestRssi: number;
  directCount: number;
}

export interface AntennaSession {
  id: 'A' | 'B';
  label: string;
  startedAt: number;
  endedAt?: number;
  samples: Array<{
    ts: number;
    fromNum: number;
    fromId: string;
    fromName: string;
    hops?: number;
    snr?: number;
    rssi?: number;
  }>;
}

export interface ElevationProfilePoint {
  distanceKm: number;
  latitude: number;
  longitude: number;
  terrainM: number;
  earthBulgeM: number;
  effectiveGroundM: number;
  losHeightM: number;
  fresnelLower60M: number;
  fresnelLower100M: number;
  fresnelUpper100M: number;
  fresnelRadiusM: number;
}

export interface FresnelAnalysis {
  totalDistanceKm: number;
  frequencyMhz: number;
  points: ElevationProfilePoint[];
  minClearanceRatio: number; // >= 0.6 means clear 60% 1st Fresnel
  maxObstructionM: number;
  knifeEdgeLossDb: number;
  freeSpacePathLossDb: number;
  estimatedLinkBudgetLossDb: number;
  status: 'clear' | 'fresnel_partial' | 'blocked';
  recommendedExtraMastM: number;
  syntheticFallback: boolean;
}

export type TransportKind = 'none' | 'usb' | 'ble' | 'http' | 'snapshot';

export interface ChannelInfo {
  index: number;
  name: string;
  role: 'PRIMARY' | 'SECONDARY' | 'DISABLED';
  pskConfigured: boolean;
}

export interface RadioStatus {
  connected: boolean;
  connecting: boolean;
  transportKind: TransportKind;
  hasAuthorizedUsb: boolean;
  statusLabel: string;
  myNodeNum?: number;
  myNodeId?: string;
  hwModel?: string;
  firmwareVersion?: string;
  region?: string;
  modemPreset?: string;
  bandwidthKhz?: number;
  spreadFactor?: number;
  codingRate?: number;
  txPower?: number;
  hopLimit?: number;
  txEnabled?: boolean;
  rxBoostedGain?: boolean;
  screenOnSecs?: number;
  autoScreenCarouselSecs?: number;
  flipScreen?: boolean;
  wakeOnTapOrMotion?: boolean;
  frequency?: number;
  channelNum?: number;
  batteryLevel?: number;
  voltage?: number;
  channelUtilization?: number;
  airUtilTx?: number;
  channels: ChannelInfo[];
  error?: string;
}

export interface SessionSnapshot {
  format: 'meshradar-snapshot-v2';
  exportedAt: string;
  privacyFuzzedMeters: number;
  radio: Partial<RadioStatus>;
  nodes: MeshNode[];
  edges: NeighborEdge[];
  traces: TraceRouteResult[];
  packets: CapturedPacket[];
  waypoints: MeshWaypoint[];
  wardrive: CoverageSample[];
}

export interface ConsoleEvent {
  id: string;
  ts: number;
  level: 'cmd' | 'ok' | 'warn' | 'err' | 'rx';
  text: string;
}

export type AppTab = 'home' | 'radar' | 'map' | 'comms' | 'lab';
export type LabSubTab = 'topology' | 'antennalab' | 'sniffer' | 'console';

export function formatNodeId(num: number): string {
  return `!${(num >>> 0).toString(16).padStart(8, '0')}`;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Rough RF log-distance path loss estimate (only for 0-hop nodes without GPS).
 * Assumes ~22 dBm TX, 915 MHz urban n=3.0, PL0=32 dB at 1m.
 */
export function estimateRoughDistanceKm(rssi: number, txPowerDbm = 22): number {
  const pl0 = 32;
  const n = 3.0;
  const exp = (txPowerDbm - rssi - pl0) / (10 * n);
  const meters = Math.pow(10, exp);
  return Math.max(0.01, Math.min(80, meters / 1000));
}

export function appendHistory(
  list: TelemetryPoint[] | undefined,
  value: number | undefined,
  ts = Date.now(),
  maxPoints = 36
): TelemetryPoint[] {
  const base = list ?? [];
  if (value === undefined || Number.isNaN(value)) return base;
  const last = base[base.length - 1];
  if (last && ts - last.ts < 4000 && Math.abs(last.value - value) < 0.01) {
    return base;
  }
  const next = [...base, { ts, value: Number(value.toFixed(2)) }];
  return next.length > maxPoints ? next.slice(next.length - maxPoints) : next;
}

export type OnlineWindowMode = '15m' | '60m' | 'live';
export type NodePresenceTier = 'online' | 'recent' | 'offline' | 'unknown';

export function getNodePresenceTier(node: MeshNode, now = Date.now()): NodePresenceTier {
  if (node.isMyNode) return 'online';
  if (node.lastPingStatus === 'online' && node.lastPingAt && now - node.lastPingAt < 30 * 60_000) {
    return 'online';
  }
  if (!node.lastHeard || node.lastHeard <= 0) {
    return node.heardLiveRf ? 'online' : 'unknown';
  }
  const ageMs = Math.max(0, now - node.lastHeard);
  if (ageMs <= 15 * 60_000) return 'online';
  if (ageMs <= 60 * 60_000) return 'recent';
  return 'offline';
}

export function isNodeOnlineByMode(
  node: MeshNode,
  mode: OnlineWindowMode,
  now = Date.now()
): boolean {
  if (node.isMyNode) return true;
  if (node.lastPingStatus === 'online' && node.lastPingAt && now - node.lastPingAt < 30 * 60_000) {
    return true;
  }
  if (mode === 'live') {
    return Boolean(node.heardLiveRf);
  }
  if (!node.lastHeard || node.lastHeard <= 0) {
    return Boolean(node.heardLiveRf);
  }
  const maxAgeMs = mode === '15m' ? 15 * 60_000 : 60 * 60_000;
  return now - node.lastHeard <= maxAgeMs;
}

export function bytesToHex(bytes: Uint8Array, maxBytes = 96): string {
  const slice = bytes.subarray(0, maxBytes);
  const hex = Array.from(slice, (b) => b.toString(16).padStart(2, '0')).join(' ');
  return bytes.length > maxBytes ? `${hex} … (+${bytes.length - maxBytes}B)` : hex;
}
