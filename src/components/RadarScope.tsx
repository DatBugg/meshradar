import { useId, useMemo } from 'react';
import { Radio } from 'lucide-react';
import { useI18n } from '../i18n';
import {
  getNodePresenceTier,
  type MeshNode,
} from '../types';

interface RadarScopeProps {
  nodes: MeshNode[];
  myNode?: MeshNode;
  isLive: boolean;
  channelUtilization?: number;
  selectedNodeNum: number | null;
  onSelectNode: (node: MeshNode) => void;
}

function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function RadarScope({
  nodes,
  myNode,
  isLive,
  channelUtilization,
  selectedNodeNum,
  onSelectNode,
}: RadarScopeProps) {
  const { locale } = useI18n();
  const titleId = useId();
  const cx = 200;
  const cy = 200;

  const blips = useMemo(() => {
    const now = Date.now();
    const peers = nodes.filter((n) => !n.isMyNode).slice(0, 32);
    const positioned = peers.map((n, idx) => {
      // Real compass bearing if both have GPS, otherwise deterministic spread
      const angleDeg =
        myNode?.latitude !== undefined &&
        myNode?.longitude !== undefined &&
        n.latitude !== undefined &&
        n.longitude !== undefined
          ? bearingDeg(myNode.latitude, myNode.longitude, n.latitude, n.longitude)
          : ((n.num * 2654435761) % 360 + idx * 17) % 360;

      const hop = Math.min(3, n.hopsAway ?? 2);
      const baseR = hop === 0 ? 52 : hop === 1 ? 96 : hop === 2 ? 136 : 162;
      const snrJitter = n.snr !== undefined ? Math.max(-14, Math.min(14, -n.snr * 0.9)) : 0;
      const radius = Math.max(26, Math.min(168, baseR + snrJitter));

      const rad = ((angleDeg - 90) * Math.PI) / 180;
      const x = cx + Math.cos(rad) * radius;
      const y = cy + Math.sin(rad) * radius;
      const tier = getNodePresenceTier(n, now);

      return { node: n, x, y, tier, hop, showLabel: false };
    });

    // De-overlap labels: prioritize selected node, 0-hop direct peers, then online peers
    const priorityOrder = [...positioned].sort((a, b) => {
      const aSel = a.node.num === selectedNodeNum ? 1 : 0;
      const bSel = b.node.num === selectedNodeNum ? 1 : 0;
      if (aSel !== bSel) return bSel - aSel;
      if (a.hop !== b.hop) return a.hop - b.hop;
      const aOn = a.tier === 'online' ? 1 : 0;
      const bOn = b.tier === 'online' ? 1 : 0;
      return bOn - aOn;
    });
    const placedLabels: Array<{ x: number; y: number }> = [];
    for (const item of priorityOrder) {
      const collides = placedLabels.some(
        (p) => Math.abs(p.x - item.x) < 34 && Math.abs(p.y - item.y) < 13
      );
      if (!collides || item.node.num === selectedNodeNum) {
        item.showLabel = true;
        placedLabels.push({ x: item.x, y: item.y });
      }
    }

    return positioned;
  }, [nodes, myNode, selectedNodeNum]);

  const directCount = nodes.filter((n) => !n.isMyNode && n.hopsAway === 0).length;
  const snrs = nodes.map((n) => n.snr).filter((v): v is number => v !== undefined);
  const floorSnr = snrs.length ? Math.min(...snrs).toFixed(1) : '—';

  return (
    <div className="scope-card">
      <div className="scope-header">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
          <span className={`status-dot ${isLive ? 'live' : ''}`} aria-hidden="true" />
          P31 CRT RADAR SCOPE
        </span>
        <span className="node-id">AZIMUTH · {blips.length} BLIPS</span>
      </div>

      <svg
        role="img"
        aria-labelledby={titleId}
        viewBox="0 0 400 400"
        style={{ width: '100%', maxHeight: 370, display: 'block', margin: '0 auto' }}
      >
        <title id={titleId}>
          {locale === 'es'
            ? `Radar RF interactivo con ${blips.length} nodos visibles`
            : `Interactive RF radar scope with ${blips.length} visible nodes`}
        </title>
        <defs>
          <radialGradient id="scopeBg" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.14" />
            <stop offset="70%" stopColor="var(--accent-primary)" stopOpacity="0.04" />
            <stop offset="100%" stopColor="var(--bg-inset)" stopOpacity="0.9" />
          </radialGradient>
          <linearGradient id="sweepGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.0" />
            <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity="0.34" />
          </linearGradient>
        </defs>

        {/* Scope Disc */}
        <circle cx={cx} cy={cy} r={172} fill="url(#scopeBg)" stroke="var(--border-strong)" strokeWidth="1.2" />

        {/* Concentric Hop Rings */}
        {[58, 108, 152].map((r, i) => (
          <g key={r}>
            <circle
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke="var(--accent-primary)"
              strokeOpacity="0.28"
              strokeWidth="1"
              strokeDasharray={i === 0 ? undefined : '4 5'}
            />
            <text
              x={cx + 4}
              y={cy - r + 11}
              fill="var(--text-secondary)"
              fontSize="8.5"
              fontFamily="var(--font-mono)"
            >
              {i === 0 ? '0-HOP' : i === 1 ? '1-HOP' : '2+HOP'}
            </text>
          </g>
        ))}

        {/* Crosshair Axes */}
        <line x1={cx - 172} y1={cy} x2={cx + 172} y2={cy} stroke="var(--accent-primary)" strokeOpacity="0.18" strokeDasharray="3 4" />
        <line x1={cx} y1={cy - 172} x2={cx} y2={cy + 172} stroke="var(--accent-primary)" strokeOpacity="0.18" strokeDasharray="3 4" />

        {/* Compass Ticks */}
        {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
          const rad = ((deg - 90) * Math.PI) / 180;
          const x1 = cx + Math.cos(rad) * 168;
          const y1 = cy + Math.sin(rad) * 168;
          const x2 = cx + Math.cos(rad) * 174;
          const y2 = cy + Math.sin(rad) * 174;
          const tx = cx + Math.cos(rad) * 185;
          const ty = cy + Math.sin(rad) * 185 + 3;
          return (
            <g key={deg}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--border-strong)" strokeWidth="1" />
              <text
                x={tx}
                y={ty}
                fill="var(--text-muted)"
                fontSize="8.5"
                fontFamily="var(--font-mono)"
                textAnchor="middle"
              >
                {deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : `${deg}°`}
              </text>
            </g>
          );
        })}

        {/* Rotating Radar Sweep Beam */}
        {isLive && (
          <g className="radar-sweep-group">
            <path
              d={`M ${cx} ${cy} L ${cx} ${cy - 172} A 172 172 0 0 1 ${cx + 98} ${cy - 141} Z`}
              fill="url(#sweepGrad)"
            />
            <line
              x1={cx}
              y1={cy}
              x2={cx + 98}
              y2={cy - 141}
              stroke="var(--accent-primary)"
              strokeWidth="1.6"
              strokeOpacity="0.85"
            />
          </g>
        )}

        {/* Center Local Radio */}
        <circle cx={cx} cy={cy} r={6} fill="var(--accent-primary)" stroke="var(--bg-surface)" strokeWidth="1.8" />

        {/* Interactive Node Blips */}
        {blips.map(({ node, x, y, tier, showLabel }) => {
          const isSel = selectedNodeNum === node.num;
          const color =
            node.lastPingStatus === 'online' || tier === 'online'
              ? 'var(--rf-good)'
              : tier === 'recent'
                ? 'var(--rf-mid)'
                : 'var(--text-muted)';
          return (
            <g
              key={node.num}
              style={{ cursor: 'pointer' }}
              onClick={() => onSelectNode(node)}
            >
              <title>
                {`${node.longName} (${node.id}) · ${node.hopsAway ?? '?'} hop · SNR ${
                  node.snr !== undefined ? `${node.snr.toFixed(1)} dB` : '—'
                }`}
              </title>
              {isSel && (
                <circle
                  cx={x}
                  cy={y}
                  r={12}
                  fill="none"
                  stroke="var(--accent-cyan)"
                  strokeWidth="1.6"
                  strokeDasharray="3 2"
                />
              )}
              <circle
                cx={x}
                cy={y}
                r={node.hopsAway === 0 ? 5.5 : 4.2}
                fill={color}
                fillOpacity={tier === 'offline' ? 0.55 : 0.95}
              />
              {showLabel && (
                <text
                  x={x + 8}
                  y={y + 3}
                  fill="var(--text-primary)"
                  fontSize="8.8"
                  fontFamily="var(--font-mono)"
                  fontWeight={isSel ? 700 : 500}
                >
                  {node.shortName}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      <div className="scope-footer-lcd">
        <span>
          0-HOP: <strong style={{ color: 'var(--accent-primary)' }}>{directCount}</strong>
        </span>
        <span>
          FLOOR: <strong style={{ color: 'var(--text-primary)' }}>{floorSnr} dB</strong>
        </span>
        <span>
          CH UTIL:{' '}
          <strong style={{ color: 'var(--accent-primary)' }}>
            {channelUtilization !== undefined ? `${channelUtilization.toFixed(1)}%` : '—'}
          </strong>
        </span>
      </div>
    </div>
  );
}
