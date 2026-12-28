import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Battery,
  MapPin,
  MessageSquare,
  Radio,
  Square,
  Volume2,
  Zap,
} from 'lucide-react';
import { useI18n } from '../i18n';
import {
  estimateRoughDistanceKm,
  formatNodeId,
  getNodePresenceTier,
  haversineKm,
  isNodeOnlineByMode,
  type MeshNode,
  type OnlineWindowMode,
  type TraceRouteResult,
} from '../types';
import { RadarScope } from './RadarScope';

interface MultiPingState {
  active: boolean;
  currentIdx: number;
  total: number;
  currentName: string;
  responded: Array<{ num: number; name: string; rttMs?: number }>;
  failed: number;
}

interface RadarTableProps {
  nodes: MeshNode[];
  traces: TraceRouteResult[];
  myNode?: MeshNode;
  canTrace: boolean;
  channelUtilization?: number;
  onlineWindow: OnlineWindowMode;
  onChangeOnlineWindow: (mode: OnlineWindowMode) => void;
  pendingTraceTargets: Set<number>;
  geigerTargetNum: number | null;
  multiPingState: MultiPingState | null;
  onSilentPing: (node: MeshNode) => void;
  onCancelPing: (nodeNum: number) => void;
  onStartMultiPing: (candidates: MeshNode[]) => void;
  onStopMultiPing: () => void;
  onDismissMultiPing: () => void;
  onClearTraces: () => void;
  onSelectNode: (node: MeshNode) => void;
  onPinGeiger: (node: MeshNode) => void;
  onOpenDm: (node: MeshNode) => void;
}

type FilterTag = 'online' | 'direct' | 'gps' | 'routers';
type SortKey = 'lastHeard' | 'hopsAway' | 'snr' | 'airtime';

function SnrLedMeter({ snr }: { snr?: number }) {
  if (snr === undefined) return <span className="node-id">SNR —</span>;
  // Map -16 dB .. +14 dB into 1..12 LED bars
  const norm = Math.max(0, Math.min(1, (snr + 16) / 30));
  const lit = Math.max(1, Math.round(norm * 12));
  const tierClass = snr >= 5 ? 'on-good' : snr >= -4 ? 'on-mid' : 'on-bad';
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <span className="led-meter" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} className={`led-seg ${i < lit ? tierClass : ''}`} />
        ))}
      </span>
      <span
        className="mono"
        style={{
          fontSize: '0.75rem',
          fontWeight: 600,
          color:
            snr >= 5 ? 'var(--rf-good)' : snr >= -4 ? 'var(--rf-mid)' : 'var(--rf-bad)',
        }}
      >
        {snr > 0 ? `+${snr.toFixed(1)}` : snr.toFixed(1)} dB
      </span>
    </span>
  );
}

export function RadarTable({
  nodes,
  traces,
  myNode,
  canTrace,
  channelUtilization,
  onlineWindow,
  onChangeOnlineWindow,
  pendingTraceTargets,
  geigerTargetNum,
  multiPingState,
  onSilentPing,
  onCancelPing,
  onStartMultiPing,
  onStopMultiPing,
  onDismissMultiPing,
  onClearTraces,
  onSelectNode,
  onPinGeiger,
  onOpenDm,
}: RadarTableProps) {
  const { t, locale, formatAgo } = useI18n();
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<Set<FilterTag>>(() => new Set());
  const [sortBy, setSortBy] = useState<SortKey>('lastHeard');
  const [focusedNum, setFocusedNum] = useState<number | null>(null);
  const [selectedTraceId, setSelectedTraceId] = useState<string | null>(null);
  const selectedTrace = useMemo(
    () => (selectedTraceId ? traces.find((tr) => tr.id === selectedTraceId) ?? null : null),
    [traces, selectedTraceId]
  );

  const toggleFilter = (tag: FilterTag) => {
    setActiveFilters((prev) => {
      const next = new Set(prev);
      if (next.has(tag)) next.delete(tag);
      else next.add(tag);
      return next;
    });
  };

  const now = Date.now();
  const byNum = useMemo(() => new Map(nodes.map((n) => [n.num, n])), [nodes]);
  const labelFor = (num: number) => byNum.get(num)?.shortName || formatNodeId(num).slice(-4);

  const peerNodes = useMemo(() => nodes.filter((n) => !n.isMyNode), [nodes]);

  const onlineCount = useMemo(
    () => peerNodes.filter((n) => isNodeOnlineByMode(n, onlineWindow, now)).length,
    [peerNodes, onlineWindow, now]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return peerNodes
      .filter((n) => {
        if (activeFilters.has('online') && !isNodeOnlineByMode(n, onlineWindow, now)) return false;
        if (activeFilters.has('direct') && n.hopsAway !== 0) return false;
        if (activeFilters.has('gps') && (n.latitude === undefined || n.longitude === undefined)) {
          return false;
        }
        if (
          activeFilters.has('routers') &&
          !n.role.includes('ROUTER') &&
          !n.role.includes('REPEATER')
        ) {
          return false;
        }
        if (!q) return true;
        return (
          n.longName.toLowerCase().includes(q) ||
          n.shortName.toLowerCase().includes(q) ||
          n.id.toLowerCase().includes(q) ||
          n.hwModel.toLowerCase().includes(q) ||
          (n.lastRelayHex?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'hopsAway') return (a.hopsAway ?? 99) - (b.hopsAway ?? 99);
        if (sortBy === 'snr') return (b.snr ?? -99) - (a.snr ?? -99);
        if (sortBy === 'airtime') return (b.airtimeMsTotal ?? 0) - (a.airtimeMsTotal ?? 0);
        return (b.lastHeard || 0) - (a.lastHeard || 0);
      });
  }, [peerNodes, search, activeFilters, sortBy, onlineWindow, now]);

  // Helpful RF floor hint if all active peers are below -11.5 dB
  const avgActiveSnr = useMemo(() => {
    const activeSnrs = nodes
      .filter((n) => !n.isMyNode && isNodeOnlineByMode(n, onlineWindow, now) && n.snr !== undefined)
      .map((n) => n.snr as number);
    if (activeSnrs.length < 2) return null;
    return activeSnrs.reduce((a, b) => a + b, 0) / activeSnrs.length;
  }, [nodes, onlineWindow, now]);

  const renderPresenceBadge = (node: MeshNode) => {
    if (node.lastPingStatus === 'pinging' || pendingTraceTargets.has(node.num)) {
      return <span className="badge badge-cyan">{t('pingingBtn')}</span>;
    }
    if (node.lastPingStatus === 'online') {
      return (
        <span className="badge badge-good">
          ✓ {locale === 'es' ? 'Bidireccional' : '2-Way OK'}
          {node.lastPingRttMs ? ` (${(node.lastPingRttMs / 1000).toFixed(1)}s)` : ''}
        </span>
      );
    }
    const tier = getNodePresenceTier(node, now);
    if (node.lastPingStatus === 'unreachable') {
      if (tier === 'online' || tier === 'recent') {
        return (
          <span className="badge badge-mid">
            ⚠ {locale === 'es' ? 'Solo RX' : 'RX-Only'}
          </span>
        );
      }
      return (
        <span className="badge">
          ○ {locale === 'es' ? 'Sin retorno RF' : 'No RF reply'}
        </span>
      );
    }
    if (tier === 'online') return <span className="badge badge-good">● {t('statusOnline')}</span>;
    if (tier === 'recent') return <span className="badge badge-mid">◐ {t('statusRecent')}</span>;
    if (tier === 'unknown') return <span className="badge">○ {t('statusUnknown')}</span>;
    return <span className="badge">○ {t('statusOffline')}</span>;
  };

  return (
    <div className="panel-card">
      {/* Compact Toolbar */}
      <div className="toolbar">
        <div className="toolbar-group">
          <label htmlFor="radar-search-input" className="visually-hidden">
            {t('searchPlaceholder')}
          </label>
          <input
            id="radar-search-input"
            className="input"
            type="search"
            placeholder={t('searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <button
            type="button"
            className={`filter-pill ${activeFilters.size === 0 ? 'active' : ''}`}
            aria-pressed={activeFilters.size === 0}
            onClick={() => setActiveFilters(new Set())}
          >
            {t('filterAll')} ({peerNodes.length})
          </button>

          <button
            type="button"
            className={`filter-pill ${activeFilters.has('online') ? 'active' : ''}`}
            aria-pressed={activeFilters.has('online')}
            onClick={() => toggleFilter('online')}
          >
            <span className="status-dot live" style={{ width: 7, height: 7 }} aria-hidden="true" />
            {t('filterOnline')} ({onlineCount})
          </button>

          <label htmlFor="online-window-select" className="visually-hidden">
            Online criteria
          </label>
          <select
            id="online-window-select"
            className="select-input"
            style={{ minBlockSize: 29, padding: '0.2rem 0.48rem', fontSize: '0.74rem' }}
            value={onlineWindow}
            onChange={(e) => {
              onChangeOnlineWindow(e.target.value as OnlineWindowMode);
              setActiveFilters((prev) => new Set(prev).add('online'));
            }}
          >
            <option value="15m">{t('onlineWindow15m')}</option>
            <option value="60m">{t('onlineWindow60m')}</option>
            <option value="live">{t('onlineWindowLive')}</option>
          </select>

          <button
            type="button"
            className={`filter-pill ${activeFilters.has('direct') ? 'active' : ''}`}
            aria-pressed={activeFilters.has('direct')}
            onClick={() => toggleFilter('direct')}
          >
            {t('filterDirect')}
          </button>
          <button
            type="button"
            className={`filter-pill ${activeFilters.has('gps') ? 'active' : ''}`}
            aria-pressed={activeFilters.has('gps')}
            onClick={() => toggleFilter('gps')}
          >
            {t('filterGps')}
          </button>
          <button
            type="button"
            className={`filter-pill ${activeFilters.has('routers') ? 'active' : ''}`}
            aria-pressed={activeFilters.has('routers')}
            onClick={() => toggleFilter('routers')}
          >
            {t('filterRouters')}
          </button>

          {activeFilters.size > 0 && (
            <span className="node-id">
              {filtered.length}/{peerNodes.length}
            </span>
          )}
        </div>

        <div className="toolbar-group">
          {multiPingState?.active ? (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={onStopMultiPing}
            >
              <Square size={11} aria-hidden="true" />
              {locale === 'es'
                ? `Frenar Barrido (${multiPingState.currentIdx}/${multiPingState.total})`
                : `Stop Sweep (${multiPingState.currentIdx}/${multiPingState.total})`}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!canTrace || filtered.length === 0}
              title={
                locale === 'es'
                  ? 'Pingea secuencialmente los 10 nodos más cercanos (0-hop / 1-hop / mejor SNR) sin saturar LoRa'
                  : 'Sequentially ping the 10 closest nodes (0-hop / 1-hop / best SNR) without flooding LoRa'
              }
              onClick={() => onStartMultiPing(filtered)}
            >
              <Zap size={12} aria-hidden="true" />
              {locale === 'es' ? 'Multi-Ping Cercanos' : 'Multi-Ping Nearby'}
            </button>
          )}
          {(
            [
              ['lastHeard', t('sortRecent')],
              ['hopsAway', t('sortHops')],
              ['snr', t('sortSnr')],
              ['airtime', t('sortAirtime')],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`filter-pill ${sortBy === key ? 'active' : ''}`}
              aria-pressed={sortBy === key}
              onClick={() => setSortBy(key)}
            >
              <ArrowUpDown size={11} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Multi-Ping Sweep Progress & Results Banner */}
      {multiPingState && (
        <div
          className="info-banner"
          style={{
            borderColor: multiPingState.responded.length > 0 ? 'var(--rf-good)' : 'var(--accent-cyan)',
            background: multiPingState.responded.length > 0 ? 'var(--rf-good-bg)' : 'var(--accent-cyan-bg)',
            fontSize: '0.79rem',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', alignItems: 'center' }}>
            <strong>
              {multiPingState.active
                ? locale === 'es'
                  ? `⚡ Multi-Ping (${multiPingState.currentIdx}/${multiPingState.total}): probando ${multiPingState.currentName}...`
                  : `⚡ Multi-Ping (${multiPingState.currentIdx}/${multiPingState.total}): testing ${multiPingState.currentName}...`
                : locale === 'es'
                  ? `⚡ Barrido finalizado (${multiPingState.currentIdx}/${multiPingState.total})`
                  : `⚡ Sweep finished (${multiPingState.currentIdx}/${multiPingState.total})`}
            </strong>
            <span className="badge badge-good">
              {locale === 'es' ? 'Respondieron:' : 'Replied:'} {multiPingState.responded.length}
            </span>
            <span className="badge badge-mid">
              {locale === 'es' ? 'Sin retorno:' : 'No reply:'} {multiPingState.failed}
            </span>
            {multiPingState.responded.map((r) => (
              <button
                key={r.num}
                type="button"
                className="badge badge-accent"
                style={{ cursor: 'pointer' }}
                title={locale === 'es' ? 'Ver ficha y datos del ping' : 'Inspect node and ping data'}
                onClick={() => {
                  const tr = traces.find((x) => x.targetNum === r.num);
                  if (tr) setSelectedTraceId(tr.id);
                  const n = byNum.get(r.num);
                  if (n) onSelectNode(n);
                }}
              >
                ✓ {r.name}
                {r.rttMs ? ` (${(r.rttMs / 1000).toFixed(1)}s)` : ''}
              </button>
            ))}
          </div>
          {!multiPingState.active && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={onDismissMultiPing}
            >
              ×
            </button>
          )}
        </div>
      )}

      {/* Helpful RF Noise-Floor Notice when indoor SNR is very low */}
      {canTrace && avgActiveSnr !== null && avgActiveSnr < -11.5 && (
        <div
          className="info-banner"
          style={{ borderColor: 'var(--rf-mid)', background: 'var(--rf-mid-bg)', fontSize: '0.78rem' }}
        >
          <span>
            <AlertTriangle size={13} style={{ verticalAlign: '-2px', marginRight: 6 }} aria-hidden="true" />
            {locale === 'es'
              ? `Señal recibida muy débil (promedio ${avgActiveSnr.toFixed(1)} dB): separá la antena 15 cm del marco metálico o probá en ventana/balcón para lograr retorno TX.`
              : `Weak RF signal floor (avg ${avgActiveSnr.toFixed(1)} dB): keep antenna vertical and 15 cm clear of window frames for reliable 2-way TX.`}
          </span>
        </div>
      )}

      {/* Saved Ping Results Compact Strip (clickable to inspect full ping telemetry) */}
      {traces.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
            <span className="node-id" style={{ fontWeight: 600 }}>
              ⚡ {locale === 'es' ? 'Últimos Pings (clic para ver datos):' : 'Recent Pings (click to inspect):'}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              style={{ minBlockSize: 22, padding: '0 0.45rem', fontSize: '0.68rem' }}
              onClick={() => {
                setSelectedTraceId(null);
                onClearTraces();
              }}
            >
              {locale === 'es' ? 'Limpiar' : 'Clear'}
            </button>
            {traces.slice(0, 6).map((tr) => {
              const isSelected = selectedTraceId === tr.id;
              return (
                <button
                  key={tr.id}
                  type="button"
                  className="spec-chip"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    cursor: 'pointer',
                    borderColor: isSelected ? 'var(--accent-primary)' : undefined,
                    background: isSelected ? 'var(--accent-primary-bg)' : undefined,
                  }}
                  onClick={() => setSelectedTraceId((cur) => (cur === tr.id ? null : tr.id))}
                >
                  <strong>{tr.targetName}</strong>
                  <span
                    style={{
                      color:
                        tr.status === 'completed'
                          ? 'var(--rf-good)'
                          : tr.status === 'pending'
                            ? 'var(--accent-cyan)'
                            : 'var(--rf-mid)',
                    }}
                  >
                    {tr.status === 'completed'
                      ? `OK${tr.rttMs ? ` ${(tr.rttMs / 1000).toFixed(1)}s` : ''}`
                      : tr.status === 'pending'
                        ? t('pingingBtn')
                        : tr.status === 'cancelled'
                          ? locale === 'es'
                            ? 'Frenado'
                            : 'Stopped'
                          : locale === 'es'
                            ? 'Sin retorno RF'
                            : 'No RF reply'}
                  </span>
                  {tr.status === 'completed' && tr.routeTowards.length > 0 && (
                    <span>via {tr.routeTowards.map(labelFor).join('→')}</span>
                  )}
                  {tr.status === 'pending' && (
                    <span
                      role="button"
                      tabIndex={0}
                      className="btn btn-danger btn-sm"
                      style={{ minBlockSize: 18, padding: '0 0.35rem', fontSize: '0.66rem' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onCancelPing(tr.targetNum);
                      }}
                    >
                      <Square size={9} aria-hidden="true" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {selectedTrace && (
            <div className="trace-card" style={{ borderColor: 'var(--accent-primary-border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                  <strong>{selectedTrace.targetName}</strong>
                  <span className="node-id">{selectedTrace.targetId}</span>
                  <span
                    className={`badge ${
                      selectedTrace.status === 'completed'
                        ? 'badge-good'
                        : selectedTrace.status === 'pending'
                          ? 'badge-cyan'
                          : 'badge-mid'
                    }`}
                  >
                    {selectedTrace.status === 'completed'
                      ? locale === 'es'
                        ? 'RESPONDIÓ OK'
                        : 'REPLIED OK'
                      : selectedTrace.status === 'pending'
                        ? 'PINGING...'
                        : selectedTrace.errorReason || selectedTrace.status.toUpperCase()}
                  </span>
                  {selectedTrace.rttMs !== undefined && (
                    <span className="badge">RTT {(selectedTrace.rttMs / 1000).toFixed(2)}s</span>
                  )}
                  <span className="node-id">{new Date(selectedTrace.timestamp).toLocaleTimeString()}</span>
                </div>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  {byNum.get(selectedTrace.targetNum) && (
                    <>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          const n = byNum.get(selectedTrace.targetNum);
                          if (n) onSelectNode(n);
                        }}
                      >
                        [{t('inspectBtn').toUpperCase()}]
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          const n = byNum.get(selectedTrace.targetNum);
                          if (n) onOpenDm(n);
                        }}
                      >
                        <MessageSquare size={11} aria-hidden="true" />
                        [CHAT]
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setSelectedTraceId(null)}
                  >
                    ×
                  </button>
                </div>
              </div>

              {selectedTrace.status === 'completed' ? (
                <div className="kv-grid" style={{ marginTop: 4 }}>
                  <span className="kv-key">{locale === 'es' ? 'Ruta Ida (TX):' : 'Forward Route (TX):'}</span>
                  <span className="kv-val">
                    {selectedTrace.routeTowards.length > 0
                      ? `Tú → ${selectedTrace.routeTowards.map(labelFor).join(' → ')} → ${selectedTrace.targetName}`
                      : `Tú → ${selectedTrace.targetName} (Directo 0-hop / ACK)`}
                    {selectedTrace.snrTowards.length > 0 &&
                      ` · SNR [${selectedTrace.snrTowards.map((v) => `${v} dB`).join(', ')}]`}
                  </span>
                  <span className="kv-key">{locale === 'es' ? 'Ruta Vuelta (RX):' : 'Return Route (RX):'}</span>
                  <span className="kv-val">
                    {selectedTrace.routeBack.length > 0
                      ? `${selectedTrace.targetName} → ${selectedTrace.routeBack.map(labelFor).join(' → ')} → Tú`
                      : `${selectedTrace.targetName} → Tú`}
                    {selectedTrace.snrBack.length > 0 &&
                      ` · SNR [${selectedTrace.snrBack.map((v) => `${v} dB`).join(', ')}]`}
                  </span>
                </div>
              ) : (
                <div className="node-id" style={{ marginTop: 4 }}>
                  {locale === 'es'
                    ? `Sin respuesta RF confirmada (${selectedTrace.errorReason || 'TIMEOUT'}). Si el nodo figura en tu lista con SNR negativo fuerte (-13 a -15 dB), lo escuchás por RX pero tu transmisión TX no logró llegar de vuelta.`
                    : `No RF reply confirmed (${selectedTrace.errorReason || 'TIMEOUT'}). If the node is heard at -13 to -15 dB SNR, you receive its RX but your TX did not complete the return trip.`}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Split View: Circular Live RF Radar Scope + Clean Friendly Node Directory */}
      <div className="radar-split">
        <RadarScope
          nodes={filtered}
          myNode={myNode}
          isLive={canTrace}
          channelUtilization={channelUtilization}
          selectedNodeNum={focusedNum}
          onSelectNode={(n) => {
            setFocusedNum(n.num);
            onSelectNode(n);
          }}
        />

        <div>
          {filtered.length === 0 ? (
            <div className="empty-state" role="status">
              {t('emptyRadar')}
            </div>
          ) : (
            <div className="node-dir-list" role="list" aria-label={t('tabRadar')}>
              {filtered.map((node) => {
                let distDisplay = '';
                if (node.isMyNode) {
                  distDisplay = 'LOCAL';
                } else if (
                  myNode?.latitude !== undefined &&
                  myNode?.longitude !== undefined &&
                  node.latitude !== undefined &&
                  node.longitude !== undefined
                ) {
                  const km = haversineKm(
                    myNode.latitude,
                    myNode.longitude,
                    node.latitude,
                    node.longitude
                  );
                  distDisplay = km < 1 ? `${Math.round(km * 1000)}m` : `${km.toFixed(1)}km`;
                } else if (node.hopsAway === 0 && node.rssi !== undefined) {
                  const est = estimateRoughDistanceKm(node.rssi);
                  distDisplay = `~${est < 1 ? `${Math.round(est * 1000)}m` : `${est.toFixed(1)}km`}`;
                }

                const isPending =
                  pendingTraceTargets.has(node.num) || node.lastPingStatus === 'pinging';
                const isGeiger = geigerTargetNum === node.num;

                return (
                  <div
                    key={node.num}
                    role="listitem"
                    className={`node-dir-card ${focusedNum === node.num ? 'selected' : ''}`}
                    onClick={() => {
                      setFocusedNum(node.num);
                      onSelectNode(node);
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem', minWidth: 0, flex: '1 1 260px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.42rem', flexWrap: 'wrap' }}>
                        {node.isMyNode && (
                          <span className="badge badge-accent">{t('yourNode')}</span>
                        )}
                        <strong style={{ fontSize: '0.88rem' }}>{node.longName || node.id}</strong>
                        <span className="node-id">{node.id}</span>
                        {renderPresenceBadge(node)}
                        {node.hopsAway !== undefined && (
                          <span
                            className={`badge ${
                              node.hopsAway === 0
                                ? 'badge-good'
                                : node.hopsAway <= 2
                                  ? 'badge-mid'
                                  : ''
                            }`}
                          >
                            <Radio size={10} aria-hidden="true" />
                            {node.hopsAway === 0 ? '0-HOP' : `${node.hopsAway}-HOP`}
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                        <SnrLedMeter snr={node.snr} />
                        {node.rssi !== undefined && (
                          <span className="node-id">{node.rssi} dBm</span>
                        )}
                        {distDisplay && (
                          <span className="node-id">
                            <MapPin size={11} style={{ verticalAlign: '-1px', marginRight: 2 }} aria-hidden="true" />
                            {distDisplay}
                          </span>
                        )}
                        {node.batteryLevel !== undefined && (
                          <span className="node-id">
                            <Battery size={11} style={{ verticalAlign: '-1px', marginRight: 2 }} aria-hidden="true" />
                            {node.batteryLevel > 100 ? 'USB' : `${node.batteryLevel}%`}
                          </span>
                        )}
                        <span className="node-id">
                          {node.hwModel} · {node.role} · {formatAgo(node.lastHeard)}
                        </span>
                      </div>
                    </div>

                    <div
                      style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexShrink: 0 }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {!node.isMyNode &&
                        (isPending ? (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => onCancelPing(node.num)}
                          >
                            <Square size={11} aria-hidden="true" />
                            {locale === 'es' ? 'Frenar' : 'Stop'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-cyan btn-sm"
                            disabled={!canTrace}
                            title={
                              !canTrace
                                ? locale === 'es'
                                  ? 'Conectá tu radio por USB o Bluetooth arriba para habilitar Ping Auto'
                                  : 'Connect your radio via USB or Bluetooth above to enable Auto Ping'
                                : undefined
                            }
                            onClick={() => onSilentPing(node)}
                          >
                            <Zap size={11} aria-hidden="true" />
                            [{t('silentPingBtn').toUpperCase()}]
                          </button>
                        ))}
                      {!node.isMyNode && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          title={locale === 'es' ? `Chatear directo con ${node.longName}` : `Direct chat with ${node.longName}`}
                          onClick={() => onOpenDm(node)}
                        >
                          <MessageSquare size={11} aria-hidden="true" />
                          [CHAT]
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onSelectNode(node)}
                      >
                        [{t('inspectBtn').toUpperCase()}]
                      </button>
                      {!node.isMyNode && (
                        <button
                          type="button"
                          className={`btn btn-sm ${isGeiger ? 'btn-cyan' : ''}`}
                          aria-pressed={isGeiger}
                          aria-label={`${t('geigerPinBtn')} ${node.longName}`}
                          onClick={() => onPinGeiger(node)}
                        >
                          <Volume2 size={12} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
