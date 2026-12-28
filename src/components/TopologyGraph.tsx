import { useMemo, useState } from 'react';
import { AlertTriangle, MessageSquare, Play, RotateCcw, Route, Square, Table, ZoomIn, ZoomOut } from 'lucide-react';
import { useI18n } from '../i18n';
import { detectAsymmetricLinks } from '../rfMath';
import {
  formatNodeId,
  type MeshNode,
  type NeighborEdge,
  type TraceRouteResult,
} from '../types';

interface TopologyGraphProps {
  nodes: MeshNode[];
  edges: NeighborEdge[];
  traces: TraceRouteResult[];
  myNode?: MeshNode;
  canTrace: boolean;
  pendingTraceTargets: Set<number>;
  autoTraceRunning: boolean;
  onToggleAutoTrace: () => void;
  onTraceRoute: (node: MeshNode) => void;
  onSelectNode: (node: MeshNode) => void;
  onOpenDm: (node: MeshNode) => void;
}

export function TopologyGraph({
  nodes,
  edges,
  traces,
  myNode,
  canTrace,
  pendingTraceTargets,
  autoTraceRunning,
  onToggleAutoTrace,
  onTraceRoute,
  onSelectNode,
  onOpenDm,
}: TopologyGraphProps) {
  const { t, locale, formatAgo } = useI18n();
  const [selectedNum, setSelectedNum] = useState<number | null>(null);
  const [tableMode, setTableMode] = useState(false);
  const [onlyConnected, setOnlyConnected] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [nodeOffsets, setNodeOffsets] = useState<Record<number, { dx: number; dy: number }>>({});
  const [draggingNode, setDraggingNode] = useState<number | null>(null);

  const byNum = useMemo(() => new Map(nodes.map((n) => [n.num, n])), [nodes]);
  const asymmetricLinks = useMemo(() => detectAsymmetricLinks(edges), [edges]);

  // Passive Top Trunk Repeaters ranking (inspired by MeshMonitor, 0% RF airtime spam)
  const topTrunks = useMemo(() => {
    const score = new Map<number, { relays: number; links: number }>();
    const bump = (num: number, key: 'relays' | 'links') => {
      if (myNode && num === myNode.num) return;
      const cur = score.get(num) ?? { relays: 0, links: 0 };
      cur[key] += 1;
      score.set(num, cur);
    };
    for (const e of edges) {
      bump(e.fromNum, 'links');
      bump(e.toNum, 'links');
    }
    for (const tr of traces) {
      for (const r of [...tr.routeTowards, ...tr.routeBack]) {
        bump(r, 'relays');
      }
    }
    // Also count passive lastRelayHex byte matches across nodes
    const hexToNum = new Map<string, number>();
    for (const n of nodes) {
      hexToNum.set(`0x${n.id.slice(-2).toLowerCase()}`, n.num);
    }
    for (const n of nodes) {
      if (n.lastRelayHex) {
        const relayNum = hexToNum.get(n.lastRelayHex.toLowerCase());
        if (relayNum !== undefined && relayNum !== n.num) bump(relayNum, 'relays');
      }
    }
    return Array.from(score.entries())
      .map(([num, s]) => ({
        num,
        node: byNum.get(num),
        relays: s.relays,
        links: s.links,
        total: s.relays * 3 + s.links + (byNum.get(num)?.role.includes('ROUTER') ? 2 : 0),
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
  }, [edges, traces, nodes, byNum, myNode]);

  // Organic force-directed mesh layout: real edges pull neighbors together, nodes repel each other,
  // and hop distance applies gentle radial gravity so it looks like a real RF mesh instead of a rigid circle.
  const layout = useMemo(() => {
    const W = 820;
    const H = 500;
    const cx = W / 2;
    const cy = H / 2;
    const positions = new Map<number, { x: number; y: number }>();

    const centerNode = myNode ?? nodes[0];
    if (!centerNode) return { W, H, positions };

    // Cap force calculation to relevant nodes: by default hide floating disconnected nodes
    const connectedSet = new Set<number>([centerNode.num]);
    for (const e of edges) {
      connectedSet.add(e.fromNum);
      connectedSet.add(e.toNum);
    }
    const candidateNodes = onlyConnected
      ? nodes.filter((n) => connectedSet.has(n.num))
      : nodes;
    const visibleNodes = [...candidateNodes]
      .sort((a, b) => {
        if (a.num === centerNode.num) return -1;
        if (b.num === centerNode.num) return 1;
        const aConn = connectedSet.has(a.num) ? 1 : 0;
        const bConn = connectedSet.has(b.num) ? 1 : 0;
        if (aConn !== bConn) return bConn - aConn;
        const ah = a.hopsAway ?? 9;
        const bh = b.hopsAway ?? 9;
        if (ah !== bh) return ah - bh;
        return b.lastHeard - a.lastHeard;
      })
      .slice(0, 90);

    const sim = visibleNodes.map((n, idx) => {
      if (n.num === centerNode.num) {
        return { num: n.num, x: cx, y: cy, vx: 0, vy: 0, fixed: true, hop: 0 };
      }
      const hop = Math.min(4, Math.max(0, n.hopsAway ?? 2));
      // Deterministic pseudo-random organic seed per node num
      const hash = ((n.num * 2654435761) >>> 0) / 4294967296;
      const angle = hash * Math.PI * 2 + idx * 0.6180339887 * Math.PI * 2;
      const targetR = hop === 0 ? 115 : hop === 1 ? 185 : hop === 2 ? 245 : 295;
      const jitterR = targetR * (0.82 + (hash % 0.36));
      return {
        num: n.num,
        x: cx + Math.cos(angle) * jitterR * 1.15,
        y: cy + Math.sin(angle) * jitterR * 0.78,
        vx: 0,
        vy: 0,
        fixed: false,
        hop,
      };
    });

    const byIdx = new Map(sim.map((s, i) => [s.num, i]));
    const simEdges = edges
      .map((e) => ({ a: byIdx.get(e.fromNum), b: byIdx.get(e.toNum) }))
      .filter((e): e is { a: number; b: number } => e.a !== undefined && e.b !== undefined && e.a !== e.b);

    // 48 fast force iterations
    for (let iter = 0; iter < 48; iter++) {
      // Pairwise repulsion
      for (let i = 0; i < sim.length; i++) {
        for (let j = i + 1; j < sim.length; j++) {
          const dx = sim[j].x - sim[i].x;
          const dy = sim[j].y - sim[i].y;
          const distSq = dx * dx + dy * dy + 25;
          const dist = Math.sqrt(distSq);
          const force = 1900 / distSq;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          if (!sim[i].fixed) {
            sim[i].vx -= fx;
            sim[i].vy -= fy;
          }
          if (!sim[j].fixed) {
            sim[j].vx += fx;
            sim[j].vy += fy;
          }
        }
      }

      // Spring attraction along real RF links
      for (const { a, b } of simEdges) {
        const na = sim[a];
        const nb = sim[b];
        const dx = nb.x - na.x;
        const dy = nb.y - na.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const ideal = 115;
        const spring = (dist - ideal) * 0.045;
        const fx = (dx / dist) * spring;
        const fy = (dy / dist) * spring;
        if (!na.fixed) {
          na.vx += fx;
          na.vy += fy;
        }
        if (!nb.fixed) {
          nb.vx -= fx;
          nb.vy -= fy;
        }
      }

      // Gentle hop-based radial gravity + damping
      for (const n of sim) {
        if (n.fixed) continue;
        const dx = n.x - cx;
        const dy = n.y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const idealR = n.hop === 0 ? 110 : n.hop === 1 ? 180 : n.hop === 2 ? 235 : 275;
        const pull = (idealR - dist) * 0.018;
        n.vx = (n.vx + (dx / dist) * pull) * 0.72;
        n.vy = (n.vy + (dy / dist) * pull) * 0.72;
        n.x = Math.max(46, Math.min(W - 46, n.x + n.vx));
        n.y = Math.max(36, Math.min(H - 36, n.y + n.vy));
      }
    }

    for (const s of sim) {
      const off = nodeOffsets[s.num] ?? { dx: 0, dy: 0 };
      positions.set(s.num, { x: s.x + off.dx, y: s.y + off.dy });
    }
    return { W, H, positions };
  }, [nodes, edges, myNode, nodeOffsets, onlyConnected]);

  const selectedNode = selectedNum ? byNum.get(selectedNum) : undefined;
  const labelFor = (num: number) => byNum.get(num)?.shortName || formatNodeId(num).slice(-4);

  const asymPairSet = useMemo(() => {
    const s = new Set<string>();
    for (const a of asymmetricLinks) {
      s.add(`${a.nodeANum}->${a.nodeBNum}`);
      s.add(`${a.nodeBNum}->${a.nodeANum}`);
    }
    return s;
  }, [asymmetricLinks]);

  return (
    <div className="panel-card">
      <div className="toolbar">
        <div className="toolbar-group">
          <button
            type="button"
            className={`btn btn-sm ${autoTraceRunning ? 'btn-danger' : 'btn-primary'}`}
            disabled={!canTrace || nodes.length <= 1}
            onClick={onToggleAutoTrace}
          >
            {autoTraceRunning ? <Square size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
            {autoTraceRunning ? t('autoTraceStop') : t('autoTraceStart')}
          </button>

          <button
            type="button"
            className={`btn btn-sm ${onlyConnected ? 'btn-cyan' : ''}`}
            aria-pressed={onlyConnected}
            title={
              locale === 'es'
                ? 'Oculta nodos sueltos sin enlace conocido (solo muestra conexiones RF reales)'
                : 'Hide floating nodes without known links (only show real RF connections)'
            }
            onClick={() => setOnlyConnected((v) => !v)}
          >
            {onlyConnected
              ? locale === 'es'
                ? `Solo conectados (${layout.positions.size})`
                : `Connected only (${layout.positions.size})`
              : locale === 'es'
                ? `Todos (${layout.positions.size})`
                : `All (${layout.positions.size})`}
          </button>

          <button
            type="button"
            className={`btn btn-sm ${tableMode ? 'btn-cyan' : ''}`}
            aria-pressed={tableMode}
            onClick={() => setTableMode((v) => !v)}
          >
            <Table size={13} aria-hidden="true" />
            {tableMode ? t('graphViewToggle') : t('tableViewToggle')}
          </button>

          {!tableMode && (
            <>
              <button
                type="button"
                className="btn btn-sm"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.2).toFixed(2))))}
              >
                <ZoomIn size={13} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="btn btn-sm"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.2).toFixed(2))))}
              >
                <ZoomOut size={13} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="btn btn-sm"
                aria-label="Reset view"
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                  setNodeOffsets({});
                }}
              >
                <RotateCcw size={13} aria-hidden="true" />
              </button>
            </>
          )}
        </div>

        {selectedNode && (
          <div className="toolbar-group">
            <span className="badge badge-accent">{selectedNode.longName}</span>
            {!selectedNode.isMyNode && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onOpenDm(selectedNode)}
              >
                <MessageSquare size={13} aria-hidden="true" />
                {locale === 'es' ? 'Chatear DM' : 'Chat DM'}
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onSelectNode(selectedNode)}
            >
              {t('inspectBtn')}
            </button>
            {!selectedNode.isMyNode && (
              <button
                type="button"
                className="btn btn-sm"
                disabled={!canTrace || pendingTraceTargets.has(selectedNode.num)}
                onClick={() => onTraceRoute(selectedNode)}
              >
                <Route size={13} aria-hidden="true" />
                {pendingTraceTargets.has(selectedNode.num) ? t('tracingBtn') : t('traceBtn')}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Clear Visual Legend so circles, rings, and link colors make instant sense */}
      <div
        className="node-id"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.85rem',
          alignItems: 'center',
          padding: '0.45rem 0.7rem',
          background: 'var(--bg-inset)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-sm)',
        }}
      >
        <span>
          <span style={{ color: 'var(--accent-primary)' }}>●</span>{' '}
          {locale === 'es' ? 'Centro = Tu Radio' : 'Center = Your Radio'}
        </span>
        <span>
          <span style={{ color: 'var(--rf-good)' }}>●</span>{' '}
          {locale === 'es' ? 'Anillo 1 = Directo (0-hop)' : 'Ring 1 = Direct (0-hop)'}
        </span>
        <span>
          <span style={{ color: 'var(--accent-cyan)' }}>●</span> Router / Traceroute
        </span>
        <span>
          <span style={{ color: 'var(--rf-mid)' }}>━</span>{' '}
          {locale === 'es' ? 'Asimétrico (TX ≠ RX)' : 'Asymmetric (TX ≠ RX)'}
        </span>
        <span style={{ marginLeft: 'auto', opacity: 0.8 }}>
          {locale === 'es'
            ? 'Arrastrá nodos · Rueda = Zoom · Clic = Seleccionar'
            : 'Drag nodes · Scroll = Zoom · Click = Select'}
        </span>
      </div>

      <div className="topology-layout">
        {tableMode ? (
          <div className="table-wrapper">
            <table className="data-table">
              <caption>
                {locale === 'es'
                  ? 'Tabla accesible de enlaces RF descubiertos'
                  : 'Accessible table of discovered RF links'}
              </caption>
              <thead>
                <tr>
                  <th scope="col">From</th>
                  <th scope="col">To</th>
                  <th scope="col">SNR</th>
                  <th scope="col">Source</th>
                  <th scope="col">{t('colLastHeard')}</th>
                </tr>
              </thead>
              <tbody>
                {edges.map((e) => (
                  <tr key={e.id}>
                    <th scope="row">{byNum.get(e.fromNum)?.longName || formatNodeId(e.fromNum)}</th>
                    <td>{byNum.get(e.toNum)?.longName || formatNodeId(e.toNum)}</td>
                    <td className="mono">{e.snr !== undefined ? `${e.snr.toFixed(2)} dB` : '—'}</td>
                    <td>
                      <span className="badge">{e.source}</span>
                    </td>
                    <td className="mono">{formatAgo(e.lastSeen)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div
            className="topology-canvas-wrap"
            onWheel={(e) => {
              e.preventDefault();
              const delta = e.deltaY < 0 ? 0.12 : -0.12;
              setZoom((z) => Math.max(0.5, Math.min(2.8, Number((z + delta).toFixed(2)))));
            }}
            onPointerDown={(e) => {
              if (draggingNode !== null) return;
              setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
            }}
            onPointerMove={(e) => {
              if (draggingNode !== null) {
                const svgRect = e.currentTarget.getBoundingClientRect();
                const scaleX = layout.W / (svgRect.width * zoom);
                const scaleY = layout.H / (svgRect.height * zoom);
                setNodeOffsets((prev) => {
                  const cur = prev[draggingNode] ?? { dx: 0, dy: 0 };
                  return {
                    ...prev,
                    [draggingNode]: {
                      dx: cur.dx + e.movementX * scaleX,
                      dy: cur.dy + e.movementY * scaleY,
                    },
                  };
                });
                return;
              }
              if (dragStart) {
                setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
              }
            }}
            onPointerUp={() => {
              setDragStart(null);
              setDraggingNode(null);
            }}
            onPointerLeave={() => {
              setDragStart(null);
              setDraggingNode(null);
            }}
          >
            <svg
              viewBox={`0 0 ${layout.W} ${layout.H}`}
              style={{ width: '100%', height: '100%', minHeight: 500, display: 'block', cursor: dragStart ? 'grabbing' : 'grab' }}
              role="img"
              aria-label={t('tabTopology')}
            >
              <defs>
                <pattern id="topoGrid" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path
                    d="M 40 0 L 0 0 0 40"
                    fill="none"
                    stroke="var(--accent-primary)"
                    strokeOpacity="0.08"
                    strokeWidth="1"
                  />
                </pattern>
              </defs>
              <rect width={layout.W} height={layout.H} fill="url(#topoGrid)" />
              <g
                transform={`translate(${pan.x + (layout.W * (1 - zoom)) / 2}, ${pan.y + (layout.H * (1 - zoom)) / 2}) scale(${zoom})`}
              >

                {edges.map((edge) => {
                  const a = layout.positions.get(edge.fromNum);
                  const b = layout.positions.get(edge.toNum);
                  if (!a || !b) return null;
                  const isAsym = asymPairSet.has(edge.id);
                  const stroke = isAsym
                    ? 'var(--rf-mid)'
                    : edge.source === 'traceroute'
                      ? 'var(--accent-cyan)'
                      : edge.source === 'direct'
                        ? 'var(--rf-good)'
                        : 'var(--text-muted)';
                  return (
                    <g key={edge.id}>
                      <line
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke={stroke}
                        strokeWidth={isAsym ? 2.6 : edge.source === 'traceroute' ? 2.1 : 1.4}
                        strokeOpacity={0.78}
                        strokeDasharray={edge.source === 'neighborinfo' ? '5 4' : undefined}
                      />
                      {edge.snr !== undefined && (
                        <text
                          x={(a.x + b.x) / 2}
                          y={(a.y + b.y) / 2 - 4}
                          fill="var(--text-secondary)"
                          fontSize="9.5"
                          fontFamily="var(--font-mono)"
                          textAnchor="middle"
                        >
                          {edge.snr.toFixed(1)}dB
                        </text>
                      )}
                    </g>
                  );
                })}

                {nodes.map((node) => {
                  const pos = layout.positions.get(node.num);
                  if (!pos) return null;
                  const isSelected = selectedNum === node.num;
                  const fill = node.isMyNode
                    ? 'var(--accent-primary)'
                    : node.hopsAway === 0
                      ? 'var(--rf-good)'
                      : node.role.includes('ROUTER')
                        ? 'var(--accent-cyan)'
                        : 'var(--rf-mid)';
                  return (
                    <g
                      key={node.num}
                      style={{ cursor: 'pointer' }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelectedNum(node.num);
                        if (!node.isMyNode) setDraggingNode(node.num);
                      }}
                      onDoubleClick={() => onSelectNode(node)}
                    >
                      {isSelected && (
                        <circle
                          cx={pos.x}
                          cy={pos.y}
                          r={18}
                          fill="none"
                          stroke="var(--focus-ring)"
                          strokeWidth={2.2}
                        />
                      )}
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r={node.isMyNode ? 13 : node.role.includes('ROUTER') ? 9.5 : 7.5}
                        fill={fill}
                        stroke="var(--bg-surface)"
                        strokeWidth={2}
                      />
                      <text
                        x={pos.x}
                        y={pos.y + (node.isMyNode ? 25 : 19)}
                        fill="var(--text-primary)"
                        fontSize={node.isMyNode ? '11' : '9.5'}
                        fontWeight={node.isMyNode ? 700 : 500}
                        fontFamily="var(--font-mono)"
                        textAnchor="middle"
                      >
                        {node.shortName || node.id.slice(-4)}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>
        )}

        {/* Right Side: Top Trunk Repeaters + Asymmetric Link Alerts + Traceroute Log */}
        <div className="trace-list">
          <div className="trace-card">
            <strong style={{ fontFamily: 'var(--font-display)', fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: 6 }}>
              {locale === 'es' ? '📡 Nodos Troncales (Top Relays)' : '📡 Top Trunk Repeaters'} ({topTrunks.length})
            </strong>
            {topTrunks.length === 0 ? (
              <span className="node-id">
                {locale === 'es'
                  ? 'Detecta pasivamente qué repetidores sostienen tu malla a medida que entran paquetes.'
                  : 'Passively ranks the repeaters carrying your mesh as traffic arrives.'}
              </span>
            ) : (
              topTrunks.map((item) => (
                <div
                  key={item.num}
                  style={{
                    borderTop: '1px solid var(--border-subtle)',
                    paddingTop: '0.4rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <button
                    type="button"
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      color: 'var(--text-primary)',
                      fontWeight: 600,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                    onClick={() => {
                      setSelectedNum(item.num);
                      if (item.node) onSelectNode(item.node);
                    }}
                  >
                    {item.node?.longName || formatNodeId(item.num)}
                  </button>
                  <span className="badge badge-cyan">
                    {item.relays > 0 ? `${item.relays} relays · ` : ''}
                    {item.links} {locale === 'es' ? 'enlaces' : 'links'}
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="trace-card">
            <strong style={{ fontFamily: 'var(--font-display)', fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertTriangle size={14} color="var(--rf-mid)" aria-hidden="true" />
              {t('asymmetricTitle')} ({asymmetricLinks.length})
            </strong>
            {asymmetricLinks.length === 0 ? (
              <span className="node-id">{t('asymmetricNone')}</span>
            ) : (
              asymmetricLinks.map((al) => (
                <div
                  key={`${al.nodeANum}-${al.nodeBNum}`}
                  style={{
                    borderTop: '1px solid var(--border-subtle)',
                    paddingTop: '0.45rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.2rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="mono" style={{ fontWeight: 600 }}>
                      {labelFor(al.nodeANum)} ↔ {labelFor(al.nodeBNum)}
                    </span>
                    <span className="badge badge-mid">Δ {al.deltaDb} dB</span>
                  </div>
                  <div className="node-id">
                    {labelFor(al.nodeANum)}→{labelFor(al.nodeBNum)}: <b>{al.snrAtoB}dB</b> ·{' '}
                    {labelFor(al.nodeBNum)}→{labelFor(al.nodeANum)}: <b>{al.snrBtoA}dB</b>
                  </div>
                  <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                    {al.diagnosisKey === 'tx_power_mismatch'
                      ? t('asymmetricExplainPower')
                      : t('asymmetricExplainNoise')}
                  </div>
                </div>
              ))
            )}
          </div>

          <strong style={{ fontFamily: 'var(--font-display)', fontSize: '0.9rem', marginTop: 4 }}>
            Traceroutes ({traces.length})
          </strong>

          {traces.map((tr) => (
            <div key={tr.id} className="trace-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{tr.targetName}</strong>
                <span
                  className={`badge ${
                    tr.status === 'completed'
                      ? 'badge-good'
                      : tr.status === 'pending'
                        ? 'badge-mid'
                        : 'badge-bad'
                  }`}
                >
                  {tr.status === 'completed'
                    ? `OK${tr.rttMs ? ` · ${(tr.rttMs / 1000).toFixed(1)}s` : ''}`
                    : tr.status === 'pending'
                      ? t('tracingBtn')
                      : 'Timeout'}
                </span>
              </div>

              {tr.status === 'completed' && (
                <>
                  <div className="trace-hops">
                    <span style={{ color: 'var(--text-secondary)' }}>Fwd:</span>
                    <span>{myNode ? myNode.shortName : 'ME'}</span>
                    {tr.routeTowards.map((hop, idx) => (
                      <span key={`fwd-${idx}`}>
                        → {labelFor(hop)}
                        {tr.snrTowards[idx] !== undefined ? ` (${tr.snrTowards[idx]}dB)` : ''}
                      </span>
                    ))}
                    <span>
                      → {tr.targetId.slice(-4)}
                      {tr.snrTowards[tr.routeTowards.length] !== undefined
                        ? ` (${tr.snrTowards[tr.routeTowards.length]}dB)`
                        : ''}
                    </span>
                  </div>
                  <div className="trace-hops">
                    <span style={{ color: 'var(--text-secondary)' }}>Back:</span>
                    <span>{tr.targetId.slice(-4)}</span>
                    {tr.routeBack.map((hop, idx) => (
                      <span key={`back-${idx}`}>
                        → {labelFor(hop)}
                        {tr.snrBack[idx] !== undefined ? ` (${tr.snrBack[idx]}dB)` : ''}
                      </span>
                    ))}
                    <span>
                      → {myNode ? myNode.shortName : 'ME'}
                      {tr.snrBack[tr.routeBack.length] !== undefined
                        ? ` (${tr.snrBack[tr.routeBack.length]}dB)`
                        : ''}
                    </span>
                  </div>
                </>
              )}
              <div className="node-id">{formatAgo(tr.timestamp)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
