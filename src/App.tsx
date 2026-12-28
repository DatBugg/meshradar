import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Bell,
  BellOff,
  Bluetooth,
  BookOpen,
  Command,
  Compass,
  Download,
  FlaskConical,
  Globe,
  Map as MapIcon,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Power,
  Radio,
  Sun,
  Trash2,
  Upload,
  Usb,
  Volume2,
  VolumeX,
  WifiOff,
  Zap,
} from 'lucide-react';
import { rfSonar, type SonarMode } from './audioSonar';
import { AntennaLab } from './components/AntennaLab';
import { CommandPalette, type PaletteAction } from './components/CommandPalette';
import { HomeManual } from './components/HomeManual';
import { MeshMap } from './components/MeshMap';
import { NodeDrawer } from './components/NodeDrawer';
import { PacketStream } from './components/PacketStream';
import { RadarTable } from './components/RadarTable';
import { RadioKpiStrip } from './components/RadioKpiStrip';
import { RfConsoleCalc } from './components/RfConsoleCalc';
import { SectionGuideCard, type GuideKey } from './components/SectionGuideCard';
import { TacticalComms } from './components/TacticalComms';
import { TopologyGraph } from './components/TopologyGraph';
import { I18nProvider, useI18n } from './i18n';
import { createPendingTrace, formatMeshtasticError, MeshtasticService } from './meshtasticService';
import { aggregateWardriveHexes } from './rfMath';
import {
  buildSessionSnapshot,
  clearPersistedState,
  clearTracesStore,
  clearWardriveStore,
  deletePersistedNode,
  downloadFile,
  exportNodesToCsv,
  loadPersistedState,
  parseSessionSnapshot,
  persistEdge,
  persistMessage,
  persistNode,
  persistPacket,
  persistTrace,
  persistWardriveSample,
  persistWaypoint,
} from './storage';
import {
  appendHistory,
  formatNodeId,
  isNodeOnlineByMode,
  type AntennaSession,
  type AppTab,
  type CapturedPacket,
  type ChatMessage,
  type ConsoleEvent,
  type CoverageSample,
  type LabSubTab,
  type MeshNode,
  type MeshWaypoint,
  type NeighborEdge,
  type OnlineWindowMode,
  type RadioStatus,
  type TraceRouteResult,
} from './types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const TAB_ORDER: AppTab[] = ['home', 'radar', 'map', 'comms', 'lab'];

function readCurrentRenderedScheme(): 'light' | 'dark' {
  return document.documentElement.getAttribute('data-theme') === 'sunlight' ? 'light' : 'dark';
}

function MeshRadarWorkspace({
  activeTab,
  setActiveTab,
}: {
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
}) {
  const { t, locale, setLocale } = useI18n();

  const [renderedScheme, setRenderedScheme] = useState<'light' | 'dark'>(readCurrentRenderedScheme);
  const [sonarMode, setSonarMode] = useState<SonarMode>('off');
  const [geigerTargetNum, setGeigerTargetNum] = useState<number | null>(null);
  const [privacyFuzz, setPrivacyFuzz] = useState(true);
  const [showGuide, setShowGuide] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notifyEnabled, setNotifyEnabled] = useState(false);
  const [autoGroupReceipt, setAutoGroupReceipt] = useState(false);
  const [labSubTab, setLabSubTab] = useState<LabSubTab>('topology');
  const [consoleEvents, setConsoleEvents] = useState<ConsoleEvent[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [drawerNodeNum, setDrawerNodeNum] = useState<number | null>(null);
  const [fresnelPair, setFresnelPair] = useState<{ a: number | null; b: number | null }>({
    a: null,
    b: null,
  });
  const [dmTargetNum, setDmTargetNum] = useState<number | null>(null);
  const [onlineWindow, setOnlineWindow] = useState<OnlineWindowMode>('15m');
  const [announcement, setAnnouncement] = useState('');

  const [status, setStatus] = useState<RadioStatus>({
    connected: false,
    connecting: false,
    transportKind: 'none',
    hasAuthorizedUsb: false,
    statusLabel: 'Disconnected',
    channels: [],
  });

  const [nodesMap, setNodesMap] = useState<Map<number, MeshNode>>(() => new Map());
  const [packets, setPackets] = useState<CapturedPacket[]>([]);
  const [traces, setTraces] = useState<TraceRouteResult[]>([]);
  const [edgesMap, setEdgesMap] = useState<Map<string, NeighborEdge>>(() => new Map());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [waypoints, setWaypoints] = useState<MeshWaypoint[]>([]);
  const [wardriveSamples, setWardriveSamples] = useState<CoverageSample[]>([]);
  const [wardrivingActive, setWardrivingActive] = useState(false);

  const [sessionA, setSessionA] = useState<AntennaSession>({
    id: 'A',
    label: 'Antenna A (Baseline / Stock)',
    startedAt: Date.now(),
    samples: [],
  });
  const [sessionB, setSessionB] = useState<AntennaSession>({
    id: 'B',
    label: 'Antenna B (Upgrade / Elevated)',
    startedAt: Date.now(),
    samples: [],
  });
  const [recordingAntenna, setRecordingAntenna] = useState<'A' | 'B' | null>(null);

  const [autoTraceRunning, setAutoTraceRunning] = useState(false);
  const [multiPingState, setMultiPingState] = useState<{
    active: boolean;
    currentIdx: number;
    total: number;
    currentName: string;
    responded: Array<{ num: number; name: string; rttMs?: number }>;
    failed: number;
  } | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const nodesRef = useRef(nodesMap);
  nodesRef.current = nodesMap;
  const sonarModeRef = useRef(sonarMode);
  sonarModeRef.current = sonarMode;
  const notifyEnabledRef = useRef(notifyEnabled);
  notifyEnabledRef.current = notifyEnabled;
  const autoGroupReceiptRef = useRef(autoGroupReceipt);
  autoGroupReceiptRef.current = autoGroupReceipt;
  const chUtilRef = useRef(status.channelUtilization ?? 0);
  chUtilRef.current = status.channelUtilization ?? 0;
  const geigerTargetRef = useRef(geigerTargetNum);
  geigerTargetRef.current = geigerTargetNum;
  const recordingAntennaRef = useRef(recordingAntenna);
  recordingAntennaRef.current = recordingAntenna;
  const wardrivingActiveRef = useRef(wardrivingActive);
  wardrivingActiveRef.current = wardrivingActive;
  const latestBrowserGpsRef = useRef<{ lat: number; lon: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const tabButtonRefs = useRef<Record<AppTab, HTMLButtonElement | null>>({
    home: null,
    radar: null,
    map: null,
    comms: null,
    lab: null,
  });
  const autoTraceIndexRef = useRef(0);
  const pingTimeoutsRef = useRef<Map<number, number>>(new Map());
  const completedTraceIdsRef = useRef<Set<string>>(new Set());
  const multiPingAbortRef = useRef(false);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'meshradar-theme-v3') {
        const isLight = e.newValue === 'sunlight';
        if (isLight) {
          document.documentElement.setAttribute('data-theme', 'sunlight');
        } else {
          document.documentElement.removeAttribute('data-theme');
        }
        document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', isLight ? 'light' : 'dark');
        setRenderedScheme(isLight ? 'light' : 'dark');
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const toggleColorScheme = useCallback(() => {
    const current = readCurrentRenderedScheme();
    const nextLight = current === 'dark';
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (nextLight) {
      document.documentElement.setAttribute('data-theme', 'sunlight');
      meta?.setAttribute('content', 'light');
      try { localStorage.setItem('meshradar-theme-v3', 'sunlight'); } catch {}
      setRenderedScheme('light');
    } else {
      document.documentElement.removeAttribute('data-theme');
      meta?.setAttribute('content', 'dark');
      try { localStorage.removeItem('meshradar-theme-v3'); } catch {}
      setRenderedScheme('dark');
    }
  }, []);

  // Global shortcuts: Cmd/Ctrl+K (Command Palette), 0/Alt+0 (Home), 1..6 / Alt+1..6 (F1..F6)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (inEditable || e.metaKey || e.ctrlKey) return;

      const idx =
        e.key >= '0' && e.key <= '4'
          ? Number(e.key)
          : e.key.startsWith('F') && e.key.length === 2 && e.key[1] >= '1' && e.key[1] <= '4'
            ? Number(e.key[1])
            : -1;
      if (idx >= 0 && idx < TAB_ORDER.length) {
        e.preventDefault();
        setActiveTab(TAB_ORDER[idx]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setActiveTab]);

  // Keep screen awake during active mobile/field Wardriving (Screen Wake Lock API)
  useEffect(() => {
    if (!wardrivingActive || typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      return;
    }
    let sentinel: { release: () => Promise<void> } | null = null;
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    wl?.request('screen')
      .then((s) => {
        sentinel = s;
      })
      .catch(() => {
        // Ignore if battery saver or background tab denies wake lock
      });
    return () => {
      void sentinel?.release().catch(() => {});
    };
  }, [wardrivingActive]);

  // Watch browser GPS while Wardriving mode is active
  useEffect(() => {
    if (!wardrivingActive || typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      return;
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        latestBrowserGpsRef.current = {
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        };
      },
      () => {
        // Fallback to myNode fixed coordinates if GPS permission denied
      },
      { enableHighAccuracy: true, maximumAge: 5000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [wardrivingActive]);

  // Manage Geiger audio loop
  useEffect(() => {
    if (sonarMode === 'geiger') {
      const pinned = geigerTargetNum ? nodesRef.current.get(geigerTargetNum) : undefined;
      rfSonar.updateGeigerSignal(pinned?.snr);
      rfSonar.startGeigerLoop();
    } else {
      rfSonar.stopGeigerLoop();
    }
    return () => rfSonar.stopGeigerLoop();
  }, [sonarMode, geigerTargetNum]);

  const hasHydratedHistoryRef = useRef(false);

  // Hydrate persisted IndexedDB history ONLY once a real radio connects (zero ghost data when disconnected!)
  useEffect(() => {
    if (!status.connected || hasHydratedHistoryRef.current) return;
    hasHydratedHistoryRef.current = true;
    void loadPersistedState().then(
      ({ nodes: savedNodes, packets: pkts, traces: trs, edges: savedEdges, messages: msgs, waypoints: wps, wardrive }) => {
        if (savedNodes.length) {
          setNodesMap((prev) => {
            const next = new Map(savedNodes.map((n) => [n.num, n]));
            for (const [k, v] of prev.entries()) next.set(k, v);
            return next;
          });
        }
        if (pkts.length) setPackets((prev) => (prev.length ? prev : pkts));
        if (trs.length) setTraces((prev) => (prev.length ? prev : trs));
        if (savedEdges.length) {
          setEdgesMap((prev) => {
            const next = new Map(savedEdges.map((e) => [e.id, e]));
            for (const [k, v] of prev.entries()) next.set(k, v);
            return next;
          });
        }
        if (msgs.length) setMessages((prev) => (prev.length ? prev : msgs));
        if (wps.length) setWaypoints((prev) => (prev.length ? prev : wps));
        if (wardrive.length) setWardriveSamples((prev) => (prev.length ? prev : wardrive));
      }
    );
  }, [status.connected]);

  // Remember USB auto-reconnect preference across page refreshes (cleared on explicit Disconnect)
  useEffect(() => {
    if (status.connected && status.transportKind === 'usb') {
      try {
        localStorage.setItem('meshradar-autoconnect-usb', '1');
      } catch {}
    }
  }, [status.connected, status.transportKind]);

  // Auto-reconnect previously authorized USB radio on page reload so Cmd+R stays connected
  useEffect(() => {
    let cancelled = false;
    const shouldAuto = (() => {
      try {
        return localStorage.getItem('meshradar-autoconnect-usb') === '1';
      } catch {
        return false;
      }
    })();
    if (!shouldAuto || !MeshtasticService.isWebSerialSupported()) return;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      void serviceRef.current?.checkAuthorizedPorts().then((has) => {
        if (has && !cancelled) {
          void serviceRef.current?.reconnectAuthorizedSerial();
        }
      });
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  // PWA install prompt
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const serviceRef = useRef<MeshtasticService | null>(null);
  if (!serviceRef.current) {
    serviceRef.current = new MeshtasticService(
      {
        onStatusChange: (patch) => {
          setStatus((prev) => ({ ...prev, ...patch }));
          if (patch.statusLabel) setAnnouncement(patch.statusLabel);
        },
        onNodeUpsert: (partial, meta) => {
          setNodesMap((prev) => {
            const next = new Map(prev);
            const existing = next.get(partial.num);
            const now = Date.now();
            const snrVal = partial.snr ?? existing?.snr;
            const rssiVal = partial.rssi ?? existing?.rssi;
            const batVal = partial.batteryLevel ?? existing?.batteryLevel;
            const chVal = partial.channelUtilization ?? existing?.channelUtilization;

            const merged: MeshNode = {
              num: partial.num,
              id: partial.id || existing?.id || formatNodeId(partial.num),
              longName:
                partial.longName ||
                existing?.longName ||
                `Meshtastic ${formatNodeId(partial.num).slice(-4)}`,
              shortName:
                partial.shortName || existing?.shortName || formatNodeId(partial.num).slice(-4),
              hwModel:
                partial.hwModel && partial.hwModel !== 'UNSET'
                  ? partial.hwModel
                  : existing?.hwModel || 'UNSET',
              role: partial.role || existing?.role || 'CLIENT',
              isMyNode: partial.isMyNode ?? existing?.isMyNode,
              hopsAway: partial.hopsAway ?? existing?.hopsAway,
              snr: snrVal,
              rssi: rssiVal,
              lastHeard:
                meta?.isLivePacket
                  ? Math.max(partial.lastHeard ?? now, existing?.lastHeard ?? 0)
                  : partial.lastHeard !== undefined
                    ? existing?.heardLiveRf
                      ? Math.max(partial.lastHeard, existing.lastHeard ?? 0)
                      : partial.lastHeard
                    : existing?.lastHeard ?? 0,
              heardLiveRf: partial.heardLiveRf ?? existing?.heardLiveRf,
              lastPingStatus:
                meta?.isLivePacket && existing?.lastPingStatus === 'pinging'
                  ? 'online'
                  : partial.lastPingStatus ?? existing?.lastPingStatus,
              lastPingRttMs:
                meta?.isLivePacket && existing?.lastPingStatus === 'pinging' && existing.lastPingAt
                  ? now - existing.lastPingAt
                  : partial.lastPingRttMs ?? existing?.lastPingRttMs,
              lastPingAt: partial.lastPingAt ?? existing?.lastPingAt,
              latitude: partial.latitude ?? existing?.latitude,
              longitude: partial.longitude ?? existing?.longitude,
              altitude: partial.altitude ?? existing?.altitude,
              satsInView: partial.satsInView ?? existing?.satsInView,
              groundSpeed: partial.groundSpeed ?? existing?.groundSpeed,
              precisionBits: partial.precisionBits ?? existing?.precisionBits,
              batteryLevel: batVal,
              voltage: partial.voltage ?? existing?.voltage,
              channelUtilization: chVal,
              airUtilTx: partial.airUtilTx ?? existing?.airUtilTx,
              uptimeSeconds: partial.uptimeSeconds ?? existing?.uptimeSeconds,
              temperature: partial.temperature ?? existing?.temperature,
              relativeHumidity: partial.relativeHumidity ?? existing?.relativeHumidity,
              barometricPressure: partial.barometricPressure ?? existing?.barometricPressure,
              iaq: partial.iaq ?? existing?.iaq,
              lastRelayHex: partial.lastRelayHex ?? existing?.lastRelayHex,
              packetCount:
                partial.packetCount ??
                (existing?.packetCount ?? 0) + (meta?.isLivePacket ? 1 : 0),
              airtimeMsTotal:
                partial.airtimeMsTotal ??
                (existing?.airtimeMsTotal ?? 0) + (meta?.airtimeMs ?? 0),
              snrHistory: partial.snrHistory ?? appendHistory(existing?.snrHistory, partial.snr, now),
              rssiHistory:
                partial.rssiHistory ?? appendHistory(existing?.rssiHistory, partial.rssi, now),
              batteryHistory:
                partial.batteryHistory ??
                appendHistory(
                  existing?.batteryHistory,
                  partial.batteryLevel !== undefined
                    ? Math.min(100, partial.batteryLevel)
                    : undefined,
                  now
                ),
              chUtilHistory:
                partial.chUtilHistory ??
                appendHistory(existing?.chUtilHistory, partial.channelUtilization, now),
            };
            next.set(partial.num, merged);
            void persistNode(merged);
            return next;
          });
        },
        onPacket: (pkt) => {
          setPackets((prev) => [pkt, ...prev].slice(0, 600));
          void persistPacket(pkt);

          // Audio Sonar feedback
          if (sonarModeRef.current === 'blips' && pkt.hops === 0 && pkt.snr !== undefined) {
            rfSonar.playDiscoveryBlip(pkt.snr);
          } else if (sonarModeRef.current === 'geiger') {
            const target = geigerTargetRef.current;
            if ((target === null && pkt.hops === 0) || target === pkt.fromNum) {
              rfSonar.updateGeigerSignal(pkt.snr);
            }
          }

          // Antenna A/B Lab live capture
          const rec = recordingAntennaRef.current;
          if (rec && (pkt.snr !== undefined || pkt.rssi !== undefined)) {
            const sample = {
              ts: pkt.timestamp,
              fromNum: pkt.fromNum,
              fromId: pkt.fromId,
              fromName: pkt.fromName,
              hops: pkt.hops,
              snr: pkt.snr,
              rssi: pkt.rssi,
            };
            if (rec === 'A') {
              setSessionA((prev) => ({ ...prev, samples: [...prev.samples, sample] }));
            } else {
              setSessionB((prev) => ({ ...prev, samples: [...prev.samples, sample] }));
            }
          }

          // Live Wardriving Hex Capture
          if (wardrivingActiveRef.current && pkt.snr !== undefined) {
            const my = Array.from(nodesRef.current.values()).find((n) => n.isMyNode);
            const coords =
              latestBrowserGpsRef.current ??
              (my?.latitude !== undefined && my.longitude !== undefined
                ? { lat: my.latitude, lon: my.longitude }
                : null);
            if (coords) {
              const wd: CoverageSample = {
                id: `wd-${pkt.id}`,
                timestamp: pkt.timestamp,
                latitude: coords.lat,
                longitude: coords.lon,
                snr: pkt.snr,
                rssi: pkt.rssi,
                fromNum: pkt.fromNum,
                fromName: pkt.fromName,
                hops: pkt.hops,
              };
              setWardriveSamples((prev) => [...prev.slice(-2999), wd]);
              void persistWardriveSample(wd);
            }
          }
        },
        onTraceRouteResponse: (fromNum, routeTowards, snrTowards, routeBack, snrBack) => {
          const replyTs = Date.now();
          const pendingTimer = pingTimeoutsRef.current.get(fromNum);
          if (pendingTimer !== undefined) {
            clearTimeout(pendingTimer);
            pingTimeoutsRef.current.delete(fromNum);
          }
          setNodesMap((prev) => {
            const existing = prev.get(fromNum);
            if (!existing) return prev;
            const next = new Map(prev);
            const rtt = existing.lastPingAt ? replyTs - existing.lastPingAt : undefined;
            const updatedNode: MeshNode = {
              ...existing,
              lastHeard: replyTs,
              heardLiveRf: true,
              lastPingStatus: 'online',
              lastPingRttMs: rtt,
              lastPingAt: replyTs,
            };
            next.set(fromNum, updatedNode);
            void persistNode(updatedNode);
            return next;
          });
          setTraces((prev) => {
            const now = Date.now();
            const idx = prev.findIndex(
              (tr) =>
                tr.targetNum === fromNum &&
                (tr.status === 'pending' ||
                  (tr.status === 'completed' && now - tr.timestamp < 40_000 && tr.routeTowards.length === 0))
            );
            if (idx >= 0) {
              completedTraceIdsRef.current.add(prev[idx].id);
              const updated: TraceRouteResult = {
                ...prev[idx],
                status: 'completed',
                routeTowards,
                snrTowards,
                routeBack,
                snrBack,
                rttMs: now - prev[idx].timestamp,
              };
              void persistTrace(updated);
              const copy = [...prev];
              copy[idx] = updated;
              return copy;
            }
            const node = nodesRef.current.get(fromNum);
            const created: TraceRouteResult = {
              id: `tr-${fromNum}-${now}`,
              timestamp: now,
              targetNum: fromNum,
              targetId: formatNodeId(fromNum),
              targetName: node?.longName || formatNodeId(fromNum),
              status: 'completed',
              routeTowards,
              snrTowards,
              routeBack,
              snrBack,
            };
            void persistTrace(created);
            return [created, ...prev].slice(0, 120);
          });
        },
        onEdge: (edge) => {
          setEdgesMap((prev) => {
            const next = new Map(prev);
            next.set(edge.id, edge);
            void persistEdge(edge);
            return next;
          });
        },
        onChatMessage: (msg) => {
          setMessages((prev) => {
            if (prev.some((m) => m.packetId && m.packetId === msg.packetId)) return prev;
            const next = [...prev, msg].slice(-300);
            void persistMessage(msg);
            if (
              !msg.isOutgoing &&
              notifyEnabledRef.current &&
              typeof Notification !== 'undefined' &&
              Notification.permission === 'granted' &&
              document.hidden
            ) {
              new Notification(`MeshRadar · ${msg.fromName}`, {
                body: msg.text.slice(0, 120),
                icon: './icon.svg',
              });
            }
            // Level 3: Optional auto-receipt (✓) on incoming broadcast channel messages with 3-9s random jitter
            if (
              !msg.isOutgoing &&
              msg.toNum === 0xffffffff &&
              msg.packetId > 0 &&
              autoGroupReceiptRef.current &&
              chUtilRef.current < 25
            ) {
              const jitterMs = 3000 + Math.floor(Math.random() * 6000);
              window.setTimeout(() => {
                if (autoGroupReceiptRef.current && chUtilRef.current < 25) {
                  void serviceRef.current?.sendGroupReceiptReaction(msg.packetId, msg.channel);
                }
              }, jitterMs);
            }
            return next;
          });
        },
        onMessageAck: (requestId, ackState, errorReason) => {
          setMessages((prev) =>
            prev.map((m) => {
              if (m.packetId !== requestId) return m;
              const updated: ChatMessage = {
                ...m,
                ackState,
                errorReason,
                rttMs: Date.now() - m.timestamp,
              };
              void persistMessage(updated);
              return updated;
            })
          );
        },
        onMessageRelayEcho: (packetId, relayHex) => {
          setMessages((prev) =>
            prev.map((m) => {
              if (m.packetId !== packetId) return m;
              const hexes = new Set(m.relayHexes ?? []);
              if (relayHex) hexes.add(relayHex);
              const updated: ChatMessage = {
                ...m,
                relayEchoCount: (m.relayEchoCount ?? 0) + 1,
                relayHexes: Array.from(hexes),
              };
              void persistMessage(updated);
              return updated;
            })
          );
        },
        onMessageReceipt: (replyToPacketId, fromNum, fromName) => {
          setMessages((prev) =>
            prev.map((m) => {
              if (m.packetId !== replyToPacketId) return m;
              const existing = m.confirmedBy ?? [];
              if (existing.some((r) => r.num === fromNum && r.status === 'ack')) return m;
              const updated: ChatMessage = {
                ...m,
                confirmedBy: [
                  ...existing.filter((r) => r.num !== fromNum),
                  { num: fromNum, name: fromName, status: 'ack', rttMs: Date.now() - m.timestamp },
                ],
              };
              void persistMessage(updated);
              return updated;
            })
          );
        },
        onWaypoint: (wp) => {
          setWaypoints((prev) => {
            const others = prev.filter((x) => x.id !== wp.id);
            void persistWaypoint(wp);
            return [wp, ...others];
          });
        },
        onConsoleEvent: (ev) => {
          setConsoleEvents((prev) => [ev, ...prev].slice(0, 200));
        },
      },
      (num) => nodesRef.current.get(num)?.longName || formatNodeId(num)
    );
  }

  useEffect(() => {
    const onUnload = () => {
      void serviceRef.current?.disconnect();
    };
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      void serviceRef.current?.disconnect();
    };
  }, []);

  const nodes = useMemo(() => Array.from(nodesMap.values()), [nodesMap]);
  const edges = useMemo(() => Array.from(edgesMap.values()), [edgesMap]);
  const myNode = useMemo(
    () => nodes.find((n) => n.isMyNode || n.num === status.myNodeNum),
    [nodes, status.myNodeNum]
  );
  const drawerNode = useMemo(
    () => (drawerNodeNum ? nodesMap.get(drawerNodeNum) ?? null : null),
    [drawerNodeNum, nodesMap]
  );

  const pendingTraceTargets = useMemo(
    () => new Set(traces.filter((tr) => tr.status === 'pending').map((tr) => tr.targetNum)),
    [traces]
  );

  const handleCancelPing = useCallback((nodeNum: number) => {
    const timer = pingTimeoutsRef.current.get(nodeNum);
    if (timer !== undefined) {
      clearTimeout(timer);
      pingTimeoutsRef.current.delete(nodeNum);
    }
    setTraces((prev) =>
      prev.map((tr) => {
        if (tr.targetNum === nodeNum && tr.status === 'pending') {
          const updated: TraceRouteResult = { ...tr, status: 'cancelled' };
          void persistTrace(updated);
          return updated;
        }
        return tr;
      })
    );
    setNodesMap((prev) => {
      const cur = prev.get(nodeNum);
      if (!cur || cur.lastPingStatus !== 'pinging') return prev;
      const next = new Map(prev);
      next.set(nodeNum, { ...cur, lastPingStatus: 'idle' });
      return next;
    });
  }, []);

  const handleTraceRoute = useCallback(
    async (node: MeshNode): Promise<boolean> => {
      const prevTimer = pingTimeoutsRef.current.get(node.num);
      if (prevTimer !== undefined) {
        clearTimeout(prevTimer);
        pingTimeoutsRef.current.delete(node.num);
      }

      const startedAt = Date.now();
      setNodesMap((prev) => {
        const cur = prev.get(node.num);
        if (!cur) return prev;
        const next = new Map(prev);
        next.set(node.num, { ...cur, lastPingStatus: 'pinging', lastPingAt: startedAt });
        return next;
      });

      const pending = createPendingTrace(node);
      setTraces((prev) => [pending, ...prev].slice(0, 120));
      void persistTrace(pending);

      const timerId = window.setTimeout(() => {
        pingTimeoutsRef.current.delete(node.num);
        setTraces((prev) =>
          prev.map((tr) => {
            if (tr.id === pending.id && tr.status === 'pending') {
              const updated: TraceRouteResult = { ...tr, status: 'timeout', errorReason: 'TIMEOUT' };
              void persistTrace(updated);
              return updated;
            }
            return tr;
          })
        );
        setNodesMap((prev) => {
          const cur = prev.get(node.num);
          if (!cur || cur.lastPingStatus !== 'pinging') return prev;
          const next = new Map(prev);
          next.set(node.num, { ...cur, lastPingStatus: 'unreachable' });
          return next;
        });
      }, 35_000);
      pingTimeoutsRef.current.set(node.num, timerId);

      try {
        await serviceRef.current?.sendTraceRoute(node.num, status.channelUtilization ?? 0);
        // sendTraceRoute resolved => firmware received a Routing ACK (NONE) from the mesh!
        completedTraceIdsRef.current.add(pending.id);
        const ackTs = Date.now();
        const activeTimer = pingTimeoutsRef.current.get(node.num);
        if (activeTimer !== undefined) {
          clearTimeout(activeTimer);
          pingTimeoutsRef.current.delete(node.num);
        }
        setNodesMap((prev) => {
          const cur = prev.get(node.num);
          if (!cur) return prev;
          const next = new Map(prev);
          const updatedNode: MeshNode = {
            ...cur,
            lastHeard: Math.max(cur.lastHeard, ackTs),
            heardLiveRf: true,
            lastPingStatus: 'online',
            lastPingRttMs: ackTs - startedAt,
            lastPingAt: ackTs,
          };
          next.set(node.num, updatedNode);
          void persistNode(updatedNode);
          return next;
        });
        setTraces((prev) =>
          prev.map((tr) => {
            if (tr.id === pending.id && tr.status === 'pending') {
              const updated: TraceRouteResult = {
                ...tr,
                status: 'completed',
                rttMs: ackTs - startedAt,
              };
              void persistTrace(updated);
              return updated;
            }
            return tr;
          })
        );
        return true;
      } catch (err) {
        const activeTimer = pingTimeoutsRef.current.get(node.num);
        if (activeTimer !== undefined) {
          clearTimeout(activeTimer);
          pingTimeoutsRef.current.delete(node.num);
        }
        // Check synchronously whether onTraceRouteResponse already completed this ping
        if (completedTraceIdsRef.current.has(pending.id)) {
          return true;
        }
        const formatted = formatMeshtasticError(err);
        setTraces((prev) =>
          prev.map((tr) => {
            if (tr.id === pending.id && tr.status === 'pending') {
              const updated: TraceRouteResult = {
                ...tr,
                status: 'timeout',
                errorReason: formatted.code || 'ERROR',
              };
              void persistTrace(updated);
              return updated;
            }
            return tr;
          })
        );
        setStatus((prev) => ({
          ...prev,
          error: `${node.longName}: ${formatted.message}`,
        }));
        setNodesMap((prev) => {
          const cur = prev.get(node.num);
          if (!cur || cur.lastPingStatus !== 'pinging') return prev;
          const next = new Map(prev);
          next.set(node.num, { ...cur, lastPingStatus: 'unreachable' });
          return next;
        });
        return false;
      }
    },
    [status.channelUtilization]
  );

  const handleStopMultiPing = useCallback(() => {
    multiPingAbortRef.current = true;
    for (const num of Array.from(pingTimeoutsRef.current.keys())) {
      handleCancelPing(num);
    }
    setMultiPingState((prev) => (prev ? { ...prev, active: false } : null));
  }, [handleCancelPing]);

  const handleStartMultiPing = useCallback(
    async (candidates: MeshNode[]) => {
      if (!status.connected || candidates.length === 0) return;
      multiPingAbortRef.current = false;

      // Pick up to 10 best nearby targets: lowest hops first, then best SNR, then most recent
      const queue = [...candidates]
        .filter((n) => !n.isMyNode)
        .sort((a, b) => {
          const ah = a.hopsAway ?? 9;
          const bh = b.hopsAway ?? 9;
          if (ah !== bh) return ah - bh;
          const as = a.snr ?? -99;
          const bs = b.snr ?? -99;
          if (as !== bs) return bs - as;
          return b.lastHeard - a.lastHeard;
        })
        .slice(0, 10);

      if (queue.length === 0) return;

      const responded: Array<{ num: number; name: string; rttMs?: number }> = [];
      let failed = 0;

      for (let i = 0; i < queue.length; i++) {
        if (multiPingAbortRef.current) break;
        const target = queue[i];
        setMultiPingState({
          active: true,
          currentIdx: i + 1,
          total: queue.length,
          currentName: target.longName,
          responded: [...responded],
          failed,
        });

        const t0 = Date.now();
        const ok = await handleTraceRoute(target);
        if (multiPingAbortRef.current) break;

        if (ok) {
          responded.push({ num: target.num, name: target.longName, rttMs: Date.now() - t0 });
        } else {
          failed += 1;
        }

        setMultiPingState({
          active: i < queue.length - 1,
          currentIdx: i + 1,
          total: queue.length,
          currentName: target.longName,
          responded: [...responded],
          failed,
        });

        // Short 2.5s LoRa airtime gap between pings so TX queue never collides
        if (i < queue.length - 1 && !multiPingAbortRef.current) {
          await new Promise<void>((resolve) => {
            const id = window.setTimeout(resolve, 2500);
            const check = window.setInterval(() => {
              if (multiPingAbortRef.current) {
                clearTimeout(id);
                clearInterval(check);
                resolve();
              }
            }, 250);
            window.setTimeout(() => clearInterval(check), 2600);
          });
        }
      }

      setMultiPingState((prev) => (prev ? { ...prev, active: false } : null));
    },
    [status.connected, handleTraceRoute]
  );

  // LoRa Fair-Use Auto-Traceroute Scheduler (1 node every 45s)
  useEffect(() => {
    if (!autoTraceRunning || !status.connected) return;
    const candidates = () =>
      Array.from(nodesRef.current.values())
        .filter((n) => !n.isMyNode)
        .sort((a, b) => (a.hopsAway ?? 99) - (b.hopsAway ?? 99));

    const runOne = () => {
      const list = candidates();
      if (list.length === 0) return;
      const target = list[autoTraceIndexRef.current % list.length];
      autoTraceIndexRef.current += 1;
      void handleTraceRoute(target);
    };

    runOne();
    const timer = window.setInterval(runOne, 45_000);
    return () => clearInterval(timer);
  }, [autoTraceRunning, status.connected, handleTraceRoute]);

  const onlineNowCount = useMemo(
    () => nodes.filter((n) => isNodeOnlineByMode(n, onlineWindow)).length,
    [nodes, onlineWindow]
  );
  const directCount = useMemo(
    () => nodes.filter((n) => !n.isMyNode && n.hopsAway === 0).length,
    [nodes]
  );
  const gpsCount = useMemo(
    () => nodes.filter((n) => n.latitude !== undefined && n.longitude !== undefined).length,
    [nodes]
  );
  const hexCount = useMemo(
    () => aggregateWardriveHexes(wardriveSamples, 220).length,
    [wardriveSamples]
  );
  const totalAirtimeSec = useMemo(
    () => (nodes.reduce((acc, n) => acc + (n.airtimeMsTotal ?? 0), 0) / 1000).toFixed(1),
    [nodes]
  );

  const handleSyncBrowserGps = useCallback(async () => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setStatus((prev) => ({ ...prev, error: 'Geolocation API unavailable in this browser.' }));
      return;
    }
    await new Promise<void>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            latestBrowserGpsRef.current = {
              lat: pos.coords.latitude,
              lon: pos.coords.longitude,
            };
            await serviceRef.current?.setMyFixedPosition(
              pos.coords.latitude,
              pos.coords.longitude
            );
            setAnnouncement(
              `Synced browser GPS (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`
            );
          } catch (err) {
            setStatus((prev) => ({
              ...prev,
              error: err instanceof Error ? err.message : String(err),
            }));
          }
          resolve();
        },
        (geoErr) => {
          setStatus((prev) => ({ ...prev, error: `GPS error: ${geoErr.message}` }));
          resolve();
        },
        { enableHighAccuracy: true, timeout: 10_000 }
      );
    });
  }, []);

  const handleExportSnapshot = useCallback(() => {
    const snap = buildSessionSnapshot({
      radio: status,
      nodes,
      edges,
      traces,
      packets,
      waypoints,
      wardrive: wardriveSamples,
      privacyFuzzedMeters: privacyFuzz ? 300 : 0,
    });
    downloadFile(`meshradar-snapshot-${Date.now()}.meshradar.json`, JSON.stringify(snap, null, 2));
  }, [status, nodes, edges, traces, packets, waypoints, wardriveSamples, privacyFuzz]);

  const handleImportSnapshotFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      const snap = parseSessionSnapshot(raw);
      await serviceRef.current?.disconnect();
      setNodesMap(new Map(snap.nodes.map((n) => [n.num, n])));
      setEdgesMap(new Map(snap.edges.map((ed) => [ed.id, ed])));
      setTraces(snap.traces);
      setPackets(snap.packets);
      setWaypoints(snap.waypoints);
      setWardriveSamples(snap.wardrive);
      setStatus((prev) => ({
        ...prev,
        ...snap.radio,
        connected: false,
        connecting: false,
        transportKind: 'snapshot',
        statusLabel: `Snapshot: ${file.name} (${snap.nodes.length} nodes)`,
        error: undefined,
      }));
    } catch (err) {
      setStatus((prev) => ({
        ...prev,
        error: err instanceof Error ? err.message : String(err),
      }));
    }
  };

  const handlePinGeiger = useCallback((node: MeshNode) => {
    setGeigerTargetNum((prev) => {
      const next = prev === node.num ? null : node.num;
      if (next !== null) {
        setSonarMode('geiger');
        rfSonar.updateGeigerSignal(node.snr);
      } else {
        setSonarMode('off');
      }
      return next;
    });
  }, []);

  const cycleSonarMode = useCallback(() => {
    setSonarMode((prev) =>
      prev === 'off' ? 'blips' : prev === 'blips' ? 'geiger' : 'off'
    );
  }, []);

  const handleClearTraces = useCallback(() => {
    setTraces([]);
    void clearTracesStore();
  }, []);

  const handleDeleteNode = useCallback((nodeNum: number) => {
    setNodesMap((prev) => {
      const next = new Map(prev);
      next.delete(nodeNum);
      return next;
    });
    setDrawerNodeNum((cur) => (cur === nodeNum ? null : cur));
    void deletePersistedNode(nodeNum);
  }, []);

  const selectTabWithScroll = useCallback(
    (next: AppTab, focusButton = false) => {
      setActiveTab(next);
      const btn = tabButtonRefs.current[next];
      if (btn) {
        if (focusButton) btn.focus();
        btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    },
    [setActiveTab]
  );

  const paletteActions = useMemo<PaletteAction[]>(() => {
    const base: PaletteAction[] = [
      {
        id: 'connect-usb',
        category: 'Radio',
        label: t('connectUsb'),
        run: () => void serviceRef.current?.connectSerial(),
      },
      {
        id: 'connect-ble',
        category: 'Radio',
        label: `${t('connectBle')} (BLE)`,
        run: () => void serviceRef.current?.connectBluetooth(),
      },
      {
        id: 'open-home',
        category: 'Navigation',
        label: locale === 'es' ? 'Abrir Inicio / Manual' : 'Open Home / Manual',
        run: () => selectTabWithScroll('home'),
      },
      {
        id: 'sync-gps',
        category: 'RF Field',
        label: t('syncBrowserGps'),
        run: () => void handleSyncBrowserGps(),
      },
      {
        id: 'toggle-theme',
        category: 'Accessibility',
        label: renderedScheme === 'dark' ? t('themeLightLabel') : t('themeDarkLabel'),
        run: toggleColorScheme,
      },
      {
        id: 'toggle-lang',
        category: 'Accessibility',
        label: locale === 'es' ? 'Switch Language to English' : 'Cambiar idioma a Español',
        run: () => setLocale(locale === 'es' ? 'en' : 'es'),
      },
      {
        id: 'cycle-sonar',
        category: 'Accessibility',
        label: `Cycle RF Audio Sonar (${sonarMode})`,
        run: cycleSonarMode,
      },
      {
        id: 'export-snap',
        category: 'Data',
        label: t('exportSnapshot'),
        run: handleExportSnapshot,
      },
      ...TAB_ORDER.map((tab) => ({
        id: `goto-${tab}`,
        category: 'View',
        label:
          tab === 'home'
            ? locale === 'es'
              ? 'Inicio / Manual'
              : 'Home / Manual'
            : tab === 'radar'
              ? t('tabRadar')
              : tab === 'map'
                ? t('tabMap')
                : tab === 'comms'
                  ? t('tabComms')
                  : locale === 'es'
                    ? 'Red & Laboratorio (Topología / Antenas / Wireshark / Terminal)'
                    : 'Network & Lab (Topology / Antennas / Wireshark / Terminal)',
        run: () => selectTabWithScroll(tab),
      })),
      ...nodes.slice(0, 40).map((n) => ({
        id: `inspect-${n.num}`,
        category: 'Node',
        label: `${n.longName} (${n.id})`,
        run: () => setDrawerNodeNum(n.num),
      })),
    ];
    return base;
  }, [
    t,
    renderedScheme,
    toggleColorScheme,
    locale,
    setLocale,
    sonarMode,
    cycleSonarMode,
    handleExportSnapshot,
    handleSyncBrowserGps,
    nodes,
    selectTabWithScroll,
  ]);

  const webSerialOk = MeshtasticService.isWebSerialSupported();
  const webBleOk = MeshtasticService.isWebBluetoothSupported();

  const toggleNotifications = useCallback(async () => {
    if (typeof Notification === 'undefined') return;
    if (notifyEnabled) {
      setNotifyEnabled(false);
      return;
    }
    if (Notification.permission === 'granted') {
      setNotifyEnabled(true);
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') setNotifyEnabled(true);
  }, [notifyEnabled]);

  const navItems = [
    { id: 'home' as const, icon: Compass, label: locale === 'es' ? 'Inicio' : 'Home', count: 0 },
    { id: 'radar' as const, icon: Radio, label: locale === 'es' ? 'Radar & Radio' : 'Radar & Radio', count: nodes.length },
    { id: 'map' as const, icon: MapIcon, label: locale === 'es' ? 'Mapa 3D' : '3D Map', count: gpsCount },
    { id: 'comms' as const, icon: MessageSquare, label: locale === 'es' ? 'Chat' : 'Chat', count: messages.length },
    { id: 'lab' as const, icon: FlaskConical, label: locale === 'es' ? 'Red & Lab' : 'Net & Lab', count: packets.length + edges.length },
  ];

  return (
    <div className={`cockpit-layout ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <a href="#workspace-heading" className="skip-link visually-hidden">
        {t('skipToMain')}
      </a>

      {/* Centralized Polite Live Region Announcer */}
      <div className="visually-hidden" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => void handleImportSnapshotFile(e)}
      />

      {/* Left Vertical Cockpit Sidebar */}
      <aside className="cockpit-sidebar" aria-label="Primary navigation">
        <div className="sidebar-brand">
          <div className="rf-brand" style={{ minWidth: 0 }}>
            <span className="rf-power-led" aria-hidden="true" />
            {!sidebarCollapsed && (
              <h1 id="workspace-heading" tabIndex={-1} style={{ fontSize: '0.94rem' }}>
                MeshRadar <span className="brand-accent">RF</span>
              </h1>
            )}
          </div>
          <button
            type="button"
            className="btn btn-sm"
            style={{ padding: '0 0.35rem', minBlockSize: 26 }}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setSidebarCollapsed((v) => !v)}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={14} aria-hidden="true" /> : <PanelLeftClose size={14} aria-hidden="true" />}
          </button>
        </div>

        <nav className="sidebar-nav" role="tablist" aria-label="MeshRadar Workspaces">
          {navItems.map(({ id, icon: Icon, label, count }) => {
            const selected = activeTab === id;
            return (
              <button
                key={id}
                ref={(el) => {
                  tabButtonRefs.current[id] = el;
                }}
                type="button"
                role="tab"
                id={`tab-${id}`}
                tabIndex={selected ? 0 : -1}
                aria-selected={selected}
                title={sidebarCollapsed ? label : undefined}
                className="sidebar-item"
                onClick={() => selectTabWithScroll(id)}
              >
                <Icon size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
                {!sidebarCollapsed && <span>{label}</span>}
                {!sidebarCollapsed && count > 0 && (
                  <span className="sidebar-badge">{count}</span>
                )}
              </button>
            );
          })}
        </nav>

        {!sidebarCollapsed && (
          <div className="sidebar-footer">
            <div className="node-id" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className={`status-dot ${status.connected ? 'live' : ''}`} />
              <span>
                {status.connected
                  ? `${status.transportKind.toUpperCase()} · ${status.myNodeId || 'LIVE'}`
                  : 'STANDBY'}
              </span>
            </div>
            <div className="node-id" style={{ fontSize: '0.67rem', opacity: 0.8 }}>
              {locale === 'es' ? 'Teclas 0–4 · ⌘K Paleta' : 'Keys 0–4 · ⌘K Palette'}
            </div>
          </div>
        )}
      </aside>

      {/* Main Cockpit Column */}
      <div className="cockpit-content">
        {/* Clean Single Topbar */}
        <header className="cockpit-topbar">
          <div className="rf-lcd-readout" aria-label="Radio status">
            <span className="rf-lcd-freq">
              {status.frequency ? `${status.frequency} MHz` : '--- MHz'}
            </span>
            {status.modemPreset && <span>· {status.modemPreset}</span>}
            {status.txPower !== undefined && <span>· {status.txPower} dBm</span>}
            {status.myNodeId && (
              <button
                type="button"
                onClick={() => {
                  if (myNode) setDrawerNodeNum(myNode.num);
                }}
                title={locale === 'es' ? 'Ver ficha de tu radio local' : 'Inspect your local radio'}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  color: 'var(--text-primary)',
                  fontFamily: 'inherit',
                  fontSize: 'inherit',
                  cursor: myNode ? 'pointer' : 'default',
                  textDecoration: myNode ? 'underline dotted var(--accent-primary)' : 'none',
                }}
              >
                · {status.myNodeId}
              </button>
            )}
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span className={`status-dot ${status.connected ? 'live' : ''}`} />
              <strong style={{ color: status.connected ? 'var(--accent-primary)' : 'var(--text-secondary)' }}>
                {status.connected ? 'LIVE' : status.transportKind === 'snapshot' ? 'SNAPSHOT' : 'STANDBY'}
              </strong>
            </span>
            {geigerTargetNum && (
              <span className="badge badge-cyan">
                Geiger → {nodesMap.get(geigerTargetNum)?.shortName ?? formatNodeId(geigerTargetNum)}
              </span>
            )}
          </div>

          <div className="rf-actions">
            {!status.connected ? (
              <>
                {status.hasAuthorizedUsb && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={status.connecting}
                    onClick={() => void serviceRef.current?.reconnectAuthorizedSerial()}
                  >
                    <Zap size={12} aria-hidden="true" />
                    {t('reconnectUsb')}
                  </button>
                )}
                <button
                  type="button"
                  className={status.hasAuthorizedUsb ? 'btn btn-sm' : 'btn btn-primary btn-sm'}
                  disabled={status.connecting || !webSerialOk}
                  onClick={() => void serviceRef.current?.connectSerial()}
                >
                  <Usb size={13} aria-hidden="true" />
                  USB
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={status.connecting || !webBleOk}
                  onClick={() => void serviceRef.current?.connectBluetooth()}
                >
                  <Bluetooth size={13} aria-hidden="true" />
                  BLE
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-sm"
                  title={t('shutdownNode')}
                  aria-label={t('shutdownNode')}
                  onClick={() => {
                    if (window.confirm('Safely shut down connected Meshtastic radio?')) {
                      void serviceRef.current?.shutdownRadio();
                    }
                  }}
                >
                  <Power size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => {
                    try {
                      localStorage.removeItem('meshradar-autoconnect-usb');
                    } catch {}
                    setAutoTraceRunning(false);
                    handleStopMultiPing();
                    hasHydratedHistoryRef.current = false;
                    setNodesMap(new Map());
                    setPackets([]);
                    setTraces([]);
                    setEdgesMap(new Map());
                    setMessages([]);
                    setWaypoints([]);
                    setWardriveSamples([]);
                    void serviceRef.current?.disconnect();
                  }}
                >
                  <WifiOff size={13} aria-hidden="true" />
                  {t('disconnect')}
                </button>
              </>
            )}

            <button
              type="button"
              className={`btn btn-sm ${notifyEnabled ? 'btn-cyan' : ''}`}
              aria-pressed={notifyEnabled}
              title={
                locale === 'es'
                  ? 'Notificaciones de escritorio para DMs'
                  : 'Desktop notifications for DMs'
              }
              onClick={() => void toggleNotifications()}
            >
              {notifyEnabled ? <Bell size={13} aria-hidden="true" /> : <BellOff size={13} aria-hidden="true" />}
            </button>

            <button
              type="button"
              className={`btn btn-sm ${sonarMode !== 'off' ? 'btn-cyan' : ''}`}
              aria-pressed={sonarMode !== 'off'}
              title={
                sonarMode === 'off'
                  ? t('sonarOff')
                  : sonarMode === 'blips'
                    ? t('sonarBlips')
                    : t('sonarGeiger')
              }
              onClick={cycleSonarMode}
            >
              {sonarMode === 'off' ? (
                <VolumeX size={13} aria-hidden="true" />
              ) : (
                <Volume2 size={13} aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              className={`btn btn-sm ${showGuide && activeTab !== 'home' ? 'btn-cyan' : ''}`}
              aria-pressed={showGuide && activeTab !== 'home'}
              disabled={activeTab === 'home'}
              title={
                activeTab === 'home'
                  ? locale === 'es'
                    ? 'Guía integrada en Inicio'
                    : 'Field guide is built into Home'
                  : locale === 'es'
                    ? 'Mostrar/ocultar guía lateral'
                    : 'Toggle side guide'
              }
              onClick={() => setShowGuide((v) => !v)}
            >
              <BookOpen size={13} aria-hidden="true" />
            </button>

            <button
              type="button"
              className="btn btn-sm"
              aria-label={t('themeToggleTitle')}
              title={t('themeToggleTitle')}
              onClick={toggleColorScheme}
            >
              {renderedScheme === 'dark' ? (
                <Sun size={14} aria-hidden="true" />
              ) : (
                <Moon size={14} aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              className="btn btn-sm"
              aria-label="Toggle English / Español"
              onClick={() => setLocale(locale === 'es' ? 'en' : 'es')}
            >
              <Globe size={13} aria-hidden="true" />
              {locale.toUpperCase()}
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open Command Palette"
            >
              <Command size={12} aria-hidden="true" />
              <span className="kbd-hint">⌘K</span>
            </button>

            {installPrompt && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  void installPrompt.prompt();
                  setInstallPrompt(null);
                }}
              >
                PWA
              </button>
            )}
          </div>
        </header>

      <div className="workspace-main">
        {!webSerialOk && !webBleOk && !status.connected && status.transportKind !== 'snapshot' && (
          <div className="info-banner" role="status">
            <span>{t('webApiUnsupported')}</span>
            <div style={{ display: 'flex', gap: '0.45rem' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => fileInputRef.current?.click()}
              >
                {t('importSnapshot')}
              </button>
            </div>
          </div>
        )}

        {!status.connected && nodes.length > 0 && activeTab !== 'home' && (
          <div className="info-banner" role="status">
            <span>
              {locale === 'es'
                ? `Mostrando ${nodes.length} nodos del historial guardado (radio desconectada). Conectá tu USB o Bluetooth para habilitar Ping Auto, Chat y Waypoints.`
                : `Showing ${nodes.length} saved nodes from local history (radio disconnected). Connect USB or Bluetooth to enable Auto Ping, Chat, and Waypoints.`}
            </span>
            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
              {status.hasAuthorizedUsb && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void serviceRef.current?.reconnectAuthorizedSerial()}
                >
                  <Zap size={13} aria-hidden="true" />
                  {t('reconnectUsb')}
                </button>
              )}
              {webSerialOk && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void serviceRef.current?.connectSerial()}
                >
                  <Usb size={13} aria-hidden="true" />
                  {t('connectUsb')}
                </button>
              )}
              {webBleOk && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void serviceRef.current?.connectBluetooth()}
                >
                  <Bluetooth size={13} aria-hidden="true" />
                  {t('connectBle')}
                </button>
              )}
            </div>
          </div>
        )}

        {status.error && (
          <div className="error-banner" role="alert">
            <span>{status.error}</span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setStatus((prev) => ({ ...prev, error: undefined }))}
            >
              ×
            </button>
          </div>
        )}

        <div className={showGuide && activeTab !== 'home' ? 'workspace-with-guide' : undefined}>
          <main className="tabpanel-host">
        <div role="tabpanel" aria-labelledby="tab-home" hidden={activeTab !== 'home'}>
          {activeTab === 'home' && (
            <HomeManual
              status={status}
              webSerialOk={webSerialOk}
              webBleOk={webBleOk}
              counts={{
                nodes: nodes.length,
                online: onlineNowCount,
                gps: gpsCount,
                packets: packets.length,
                edges: edges.length,
                antennaSamples: sessionA.samples.length + sessionB.samples.length,
                messages: messages.length,
              }}
              onConnectUsb={() => void serviceRef.current?.connectSerial()}
              onReconnectUsb={() => void serviceRef.current?.reconnectAuthorizedSerial()}
              onConnectBle={() => void serviceRef.current?.connectBluetooth()}
              onConnectHttp={(addr) => void serviceRef.current?.connectHttp(addr)}
              onImportSnapshot={() => fileInputRef.current?.click()}
              onOpenTab={(tab, labSub) => {
                if (labSub) setLabSubTab(labSub);
                selectTabWithScroll(tab);
              }}
            />
          )}
        </div>

        <div role="tabpanel" aria-labelledby="tab-radar" hidden={activeTab !== 'radar'}>
          {activeTab === 'radar' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <RadioKpiStrip
                status={status}
                myNode={myNode}
                nodes={nodes}
                onlineCount={onlineNowCount}
                directCount={directCount}
                traces={traces}
                onApplySettings={async (opts) => {
                  await serviceRef.current?.applyRadioQuickSettings(opts);
                }}
                onBroadcastNodeInfo={async () => {
                  await serviceRef.current?.broadcastNodeInfo();
                }}
                onResetNodeDb={async () => {
                  await serviceRef.current?.resetNodeDb();
                  setNodesMap(new Map());
                  void clearPersistedState();
                }}
                onRebootRadio={async () => {
                  await serviceRef.current?.rebootRadio();
                }}
              />
              <RadarTable
                nodes={nodes}
                traces={traces}
                myNode={myNode}
                canTrace={status.connected}
                channelUtilization={status.channelUtilization}
                onlineWindow={onlineWindow}
                onChangeOnlineWindow={setOnlineWindow}
                pendingTraceTargets={pendingTraceTargets}
                geigerTargetNum={geigerTargetNum}
                multiPingState={multiPingState}
                onSilentPing={(n) => void handleTraceRoute(n)}
                onCancelPing={handleCancelPing}
                onStartMultiPing={(list) => void handleStartMultiPing(list)}
                onStopMultiPing={handleStopMultiPing}
                onDismissMultiPing={() => setMultiPingState(null)}
                onClearTraces={handleClearTraces}
                onSelectNode={(n) => setDrawerNodeNum(n.num)}
                onPinGeiger={handlePinGeiger}
                onOpenDm={(n) => {
                  setDmTargetNum(n.num);
                  selectTabWithScroll('comms');
                }}
              />
            </div>
          )}
        </div>

        <div role="tabpanel" aria-labelledby="tab-map" hidden={activeTab !== 'map'}>
          {activeTab === 'map' && (
            <MeshMap
              nodes={nodes}
              edges={edges}
              waypoints={waypoints}
              wardriveSamples={wardriveSamples}
              myNode={myNode}
              frequencyMhz={status.frequency ?? 915}
              canAct={status.connected}
              onlineWindow={onlineWindow}
              wardrivingActive={wardrivingActive}
              fresnelPair={fresnelPair}
              onChangeFresnelPair={(a, b) => setFresnelPair({ a, b })}
              onSyncBrowserGps={handleSyncBrowserGps}
              onToggleWardriving={() => setWardrivingActive((v) => !v)}
              onClearWardriving={() => {
                setWardriveSamples([]);
                void clearWardriveStore();
              }}
              onCreateWaypoint={(lat, lon, name, desc) => {
                void serviceRef.current?.sendMapWaypoint({
                  name,
                  description: desc,
                  latitude: lat,
                  longitude: lon,
                });
              }}
              onSelectNode={(n) => setDrawerNodeNum(n.num)}
            />
          )}
        </div>

        <div role="tabpanel" aria-labelledby="tab-lab" hidden={activeTab !== 'lab'}>
          {activeTab === 'lab' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
              <div className="lab-subtabs" role="tablist" aria-label="Network and RF Lab Tools">
                {(
                  [
                    ['topology', t('tabTopology'), edges.length],
                    ['antennalab', t('tabAntenna'), sessionA.samples.length + sessionB.samples.length],
                    ['sniffer', t('tabSniffer'), packets.length],
                    ['console', locale === 'es' ? 'Terminal & Calc RF' : 'RF Terminal & Calc', consoleEvents.length],
                  ] as const
                ).map(([subId, label, cnt]) => (
                  <button
                    key={subId}
                    type="button"
                    role="tab"
                    aria-selected={labSubTab === subId}
                    className={`filter-pill ${labSubTab === subId ? 'active' : ''}`}
                    onClick={() => setLabSubTab(subId)}
                  >
                    {label}
                    {cnt > 0 && <span className="softkey-badge">{cnt}</span>}
                  </button>
                ))}
              </div>

              {labSubTab === 'topology' && (
                <TopologyGraph
                  nodes={nodes}
                  edges={edges}
                  traces={traces}
                  myNode={myNode}
                  canTrace={status.connected}
                  pendingTraceTargets={pendingTraceTargets}
                  autoTraceRunning={autoTraceRunning}
                  onToggleAutoTrace={() => setAutoTraceRunning((v) => !v)}
                  onTraceRoute={(n) => void handleTraceRoute(n)}
                  onSelectNode={(n) => setDrawerNodeNum(n.num)}
                  onOpenDm={(n) => {
                    setDmTargetNum(n.num);
                    selectTabWithScroll('comms');
                  }}
                />
              )}

              {labSubTab === 'antennalab' && (
                <AntennaLab
                  sessionA={sessionA}
                  sessionB={sessionB}
                  recordingTarget={recordingAntenna}
                  onChangeLabel={(which, label) => {
                    if (which === 'A') setSessionA((p) => ({ ...p, label }));
                    else setSessionB((p) => ({ ...p, label }));
                  }}
                  onToggleRecord={(which) =>
                    setRecordingAntenna((cur) => (cur === which ? null : which))
                  }
                  onReset={() => {
                    setRecordingAntenna(null);
                    setSessionA((p) => ({ ...p, samples: [] }));
                    setSessionB((p) => ({ ...p, samples: [] }));
                  }}
                />
              )}

              {labSubTab === 'sniffer' && (
                <PacketStream
                  packets={packets}
                  nodes={nodes}
                  onSelectNodeNum={(num) => setDrawerNodeNum(num)}
                />
              )}

              {labSubTab === 'console' && (
                <RfConsoleCalc
                  events={consoleEvents}
                  defaultFreqMhz={status.frequency ?? 926.125}
                  onClearEvents={() => setConsoleEvents([])}
                />
              )}
            </div>
          )}
        </div>

        <div role="tabpanel" aria-labelledby="tab-comms" hidden={activeTab !== 'comms'}>
          {activeTab === 'comms' && (
            <TacticalComms
              messages={messages}
              waypoints={waypoints}
              nodes={nodes}
              channels={status.channels}
              myNode={myNode}
              canAct={status.connected}
              selectedDmTargetNum={dmTargetNum}
              autoGroupReceipt={autoGroupReceipt}
              onToggleAutoGroupReceipt={() => setAutoGroupReceipt((v) => !v)}
              onChangeDmTarget={setDmTargetNum}
              onSilentPingNode={(n) => void handleTraceRoute(n)}
              onSendMessage={async (txt, dest, ch) => {
                try {
                  await serviceRef.current?.sendChatText(txt, dest, ch);
                } catch (err) {
                  setStatus((prev) => ({
                    ...prev,
                    error: err instanceof Error ? err.message : String(err),
                  }));
                }
              }}
              onSendMultiDmGroup={async (txt, targetNums, ch) => {
                const clean = txt.trim();
                if (!clean || targetNums.length === 0) return;
                const myNum = status.myNodeNum ?? 0;
                const groupMsgId = `grp-${Date.now()}`;
                const initialRecipients = targetNums.map((num) => ({
                  num,
                  name: nodesMap.get(num)?.longName || formatNodeId(num),
                  status: 'pending' as const,
                }));
                const groupMsg: ChatMessage = {
                  id: groupMsgId,
                  packetId: 0,
                  timestamp: Date.now(),
                  fromNum: myNum,
                  fromId: formatNodeId(myNum),
                  fromName: 'You',
                  toNum: -2,
                  channel: ch,
                  text: clean,
                  isOutgoing: true,
                  ackState: 'sending',
                  confirmedBy: initialRecipients,
                };
                setMessages((prev) => [...prev, groupMsg].slice(-300));
                void persistMessage(groupMsg);

                let anyAck = false;
                for (let i = 0; i < targetNums.length; i++) {
                  const targetNum = targetNums[i];
                  const t0 = Date.now();
                  let ok = false;
                  let errCode: string | undefined;
                  try {
                    const res = await serviceRef.current?.sendChatText(clean, targetNum, ch);
                    ok = Boolean(res?.ok);
                    errCode = res?.error;
                  } catch (err) {
                    ok = false;
                    errCode = err instanceof Error ? err.message : String(err);
                  }
                  if (ok) anyAck = true;
                  const rttMs = Date.now() - t0;
                  setMessages((prev) =>
                    prev.map((m) => {
                      if (m.id !== groupMsgId) return m;
                      const nextList = (m.confirmedBy ?? []).map((r) =>
                        r.num === targetNum
                          ? { ...r, status: ok ? ('ack' as const) : ('failed' as const), rttMs, error: errCode }
                          : r
                      );
                      const allDone = nextList.every((r) => r.status !== 'pending');
                      const updated: ChatMessage = {
                        ...m,
                        confirmedBy: nextList,
                        ackState: allDone ? (anyAck ? 'ack_direct' : 'failed') : 'sending',
                      };
                      void persistMessage(updated);
                      return updated;
                    })
                  );
                  if (i < targetNums.length - 1) {
                    await new Promise((r) => window.setTimeout(r, 1200));
                  }
                }
              }}
              onSendWaypoint={async (name, desc, lat, lon) => {
                try {
                  await serviceRef.current?.sendMapWaypoint({
                    name,
                    description: desc,
                    latitude: lat,
                    longitude: lon,
                  });
                } catch (err) {
                  setStatus((prev) => ({
                    ...prev,
                    error: err instanceof Error ? err.message : String(err),
                  }));
                }
              }}
            />
          )}
        </div>
          </main>

          {showGuide && activeTab !== 'home' && (
            <SectionGuideCard
              activeTab={(activeTab === 'lab' ? labSubTab : activeTab) as GuideKey}
              onHide={() => setShowGuide(false)}
            />
          )}
        </div>

        <NodeDrawer
        node={drawerNode}
        myNode={myNode}
        edges={edges}
        canAct={status.connected}
        isTracing={drawerNode ? pendingTraceTargets.has(drawerNode.num) : false}
        geigerTargetNum={geigerTargetNum}
        onClose={() => setDrawerNodeNum(null)}
        onTraceRoute={(n) => void handleTraceRoute(n)}
        onRequestPosition={(n) => void serviceRef.current?.requestNodePosition(n.num)}
        onPinGeiger={handlePinGeiger}
        onDeleteNode={handleDeleteNode}
        onOpenFresnel={(n) => {
          setFresnelPair({ a: myNode?.num ?? null, b: n.num });
          selectTabWithScroll('map');
        }}
        onOpenDm={(n) => {
          setDmTargetNum(n.num);
          selectTabWithScroll('comms');
        }}
      />

      <CommandPalette
        open={paletteOpen}
        actions={paletteActions}
        onClose={() => setPaletteOpen(false)}
      />

      </div>

      {/* Bottom Vintage RF-926 Live RF Activity Ticker */}
      <footer className="rf-ticker-bar" aria-label="Live RF Activity">
        <div className="rf-ticker-items">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--accent-primary)', fontWeight: 700 }}>
            <span className={`status-dot ${status.connected ? 'live' : ''}`} aria-hidden="true" />
            RF ACTIVITY
          </span>
          {packets.slice(0, 3).map((pkt) => (
            <span key={pkt.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span>{new Date(pkt.timestamp).toLocaleTimeString()}</span>
              <strong style={{ color: pkt.portName === 'TRACEROUTE' ? 'var(--rf-mid)' : 'var(--accent-primary)' }}>
                {pkt.portName}
              </strong>
              <span>{pkt.fromId.slice(-5)}</span>
            </span>
          ))}
          {packets.length === 0 && (
            <span>
              MESH-RADAR // RF-926 · {onlineNowCount}/{nodes.length} ONLINE · {directCount} 0-HOP
            </span>
          )}
        </div>

        <div className="rf-ticker-items">
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={privacyFuzz}
              onChange={(e) => setPrivacyFuzz(e.target.checked)}
            />
            {t('privacyFuzzLabel')}
          </label>
          <button
            type="button"
            className="btn btn-sm"
            style={{ minBlockSize: 22, padding: '0 0.45rem', fontSize: '0.68rem' }}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={11} aria-hidden="true" />
            {t('importSnapshot')}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            style={{ minBlockSize: 22, padding: '0 0.45rem', fontSize: '0.68rem' }}
            disabled={nodes.length === 0}
            onClick={handleExportSnapshot}
          >
            <Download size={11} aria-hidden="true" />
            JSON
          </button>
          <button
            type="button"
            className="btn btn-sm"
            style={{ minBlockSize: 22, padding: '0 0.45rem', fontSize: '0.68rem' }}
            disabled={nodes.length === 0}
            onClick={() =>
              downloadFile(`meshradar-nodes-${Date.now()}.csv`, exportNodesToCsv(nodes), 'text/csv')
            }
          >
            CSV
          </button>
          <button
            type="button"
            className="btn btn-sm"
            style={{ minBlockSize: 22, padding: '0 0.45rem', fontSize: '0.68rem' }}
            aria-label="Clear local IndexedDB history"
            disabled={nodes.length === 0 && packets.length === 0 && edges.length === 0}
            onClick={() => {
              if (window.confirm(t('clearDbConfirm'))) {
                void clearPersistedState().then(() => {
                  setNodesMap(new Map());
                  setPackets([]);
                  setTraces([]);
                  setEdgesMap(new Map());
                  setMessages([]);
                  setWaypoints([]);
                  setWardriveSamples([]);
                });
              }
            }}
          >
            <Trash2 size={11} aria-hidden="true" />
          </button>
          <span style={{ color: 'var(--accent-primary)' }}>AIRTIME {totalAirtimeSec}s</span>
          <span>HEX {hexCount}</span>
          <span>{status.frequency ? `${status.frequency} MHz` : '--- MHz'}</span>
        </div>
      </footer>
      </div>
    </div>
  );
}

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  return (
    <I18nProvider activeTabTitle={activeTab.toUpperCase()}>
      <MeshRadarWorkspace activeTab={activeTab} setActiveTab={setActiveTab} />
    </I18nProvider>
  );
}
