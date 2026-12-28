import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aggregateWardriveHexes,
  calculateLoRaAirtimeMs,
  compareAntennaSessions,
  detectAsymmetricLinks,
  getModemParams,
  knifeEdgeLossDb,
  resolveRegionFrequencyMhz,
} from '../rfMath.ts';
import { buildSessionSnapshot, parseSessionSnapshot } from '../storage.ts';
import { formatNodeId, getNodePresenceTier, isNodeOnlineByMode, type MeshNode } from '../types.ts';

test('resolveRegionFrequencyMhz computes official Meshtastic default slots', () => {
  assert.equal(resolveRegionFrequencyMhz('US', 'LONG_FAST', undefined, undefined, 'LongFast'), 906.875);
  assert.equal(resolveRegionFrequencyMhz('EU_868', 'LONG_FAST', undefined, undefined, 'LongFast'), 869.525);
  assert.equal(resolveRegionFrequencyMhz('US', 'MEDIUM_FAST', 45), 913.125);
  assert.equal(resolveRegionFrequencyMhz('BR_902', 'MEDIUM_FAST', 1), 902.125);
});

test('calculateLoRaAirtimeMs produces realistic SX1262 durations', () => {
  const longFast = getModemParams('LONG_FAST');
  const medFast = getModemParams('MEDIUM_FAST');
  const lfMs = calculateLoRaAirtimeMs(32, longFast);
  const mfMs = calculateLoRaAirtimeMs(32, medFast);
  assert.ok(lfMs > 300 && lfMs < 1200, `Expected LONG_FAST 32B airtime in 300..1200ms, got ${lfMs}`);
  assert.ok(mfMs > 50 && mfMs < lfMs, `Expected MEDIUM_FAST (${mfMs}ms) faster than LONG_FAST (${lfMs}ms)`);
});

test('knifeEdgeLossDb returns 0 for clear Fresnel and positive dB for obstruction', () => {
  assert.equal(knifeEdgeLossDb(-1.0), 0);
  const loss0 = knifeEdgeLossDb(0);
  const lossPos = knifeEdgeLossDb(1.5);
  assert.ok(loss0 >= 5.5 && loss0 <= 6.5, `Expected ~6 dB at grazing v=0, got ${loss0}`);
  assert.ok(lossPos > loss0, `Expected higher loss at v=1.5 (${lossPos}) than v=0 (${loss0})`);
});

test('detectAsymmetricLinks flags significant TX/RX SNR imbalance', () => {
  const asym = detectAsymmetricLinks([
    { id: '1->2', fromNum: 1, toNum: 2, snr: 10.5, source: 'traceroute', lastSeen: 1000 },
    { id: '2->1', fromNum: 2, toNum: 1, snr: -4.0, source: 'traceroute', lastSeen: 1000 },
  ]);
  assert.equal(asym.length, 1);
  assert.equal(asym[0].deltaDb, 14.5);
  assert.equal(asym[0].weakerDirection, 'BtoA');
});

test('compareAntennaSessions pairs shared peers accurately', () => {
  const res = compareAntennaSessions(
    {
      id: 'A',
      label: 'Stock',
      startedAt: 1000,
      samples: [{ ts: 1000, fromNum: 42, fromId: '!0000002a', fromName: 'Peer', hops: 1, snr: 2, rssi: -100 }],
    },
    {
      id: 'B',
      label: 'Yagi',
      startedAt: 2000,
      samples: [{ ts: 2000, fromNum: 42, fromId: '!0000002a', fromName: 'Peer', hops: 0, snr: 9, rssi: -88 }],
    }
  );
  assert.equal(res.winner, 'B');
  assert.equal(res.meanDeltaSnrDb, 7);
  assert.equal(res.meanDeltaRssiDb, 12);
  assert.equal(res.directNodesB, 1);
});

test('aggregateWardriveHexes clusters nearby samples into hex cells', () => {
  const cells = aggregateWardriveHexes([
    { id: '1', timestamp: 1, latitude: 37.7749, longitude: -122.4194, snr: 6, rssi: -85, fromNum: 1, fromName: 'A', hops: 0 },
    { id: '2', timestamp: 2, latitude: 37.775, longitude: -122.4195, snr: 8, rssi: -81, fromNum: 1, fromName: 'A', hops: 0 },
  ]);
  assert.equal(cells.length, 1);
  assert.equal(cells[0].sampleCount, 2);
  assert.equal(cells[0].bestSnr, 8);
});

test('snapshot export/import preserves schema and applies optional GPS fuzzing', () => {
  const node: MeshNode = {
    num: 123456,
    id: formatNodeId(123456),
    longName: 'Test Radio',
    shortName: 'TEST',
    hwModel: 'HELTEC_V4',
    role: 'CLIENT',
    isMyNode: true,
    latitude: 40.7128,
    longitude: -74.006,
    lastHeard: Date.now(),
    packetCount: 3,
    airtimeMsTotal: 420,
    snrHistory: [],
    rssiHistory: [],
    batteryHistory: [],
    chUtilHistory: [],
  };
  const snap = buildSessionSnapshot({
    radio: { connected: false, connecting: false, transportKind: 'usb', hasAuthorizedUsb: true, statusLabel: 'Live', channels: [] },
    nodes: [node],
    edges: [],
    traces: [],
    packets: [],
    waypoints: [],
    wardrive: [],
    privacyFuzzedMeters: 300,
  });
  const parsed = parseSessionSnapshot(JSON.stringify(snap));
  assert.equal(parsed.format, 'meshradar-snapshot-v2');
  assert.equal(parsed.nodes.length, 1);
  assert.notEqual(parsed.nodes[0].latitude, 40.7128);
});

test('node presence helpers distinguish unknown lastHeard=0 from live RF', () => {
  const now = 1_700_000_000_000;
  const stale: MeshNode = {
    num: 1,
    id: '!00000001',
    longName: 'Stale',
    shortName: 'STAL',
    hwModel: 'HELTEC_V3',
    role: 'CLIENT',
    lastHeard: 0,
    packetCount: 0,
    airtimeMsTotal: 0,
    snrHistory: [],
    rssiHistory: [],
    batteryHistory: [],
    chUtilHistory: [],
  };
  assert.equal(getNodePresenceTier(stale, now), 'unknown');
  assert.equal(isNodeOnlineByMode(stale, '15m', now), false);

  const live: MeshNode = { ...stale, heardLiveRf: true, lastHeard: now - 30_000 };
  assert.equal(getNodePresenceTier(live, now), 'online');
  assert.equal(isNodeOnlineByMode(live, 'live', now), true);
});
