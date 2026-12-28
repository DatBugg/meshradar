import { useId } from 'react';
import type { TelemetryPoint } from '../types';

interface SparklineProps {
  label: string;
  unit: string;
  points: TelemetryPoint[];
  stroke?: string;
}

export function Sparkline({
  label,
  unit,
  points,
  stroke = 'var(--accent-primary)',
}: SparklineProps) {
  const titleId = useId();
  const W = 210;
  const H = 44;

  if (!points || points.length === 0) {
    return (
      <div className="mini-stat">
        <span className="mini-stat-label">{label}</span>
        <span className="node-id">—</span>
      </div>
    );
  }

  const vals = points.map((p) => p.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const latest = vals[vals.length - 1];
  const span = Math.max(0.5, max - min);

  const coords = points.map((p, idx) => {
    const x = points.length === 1 ? W / 2 : (idx / (points.length - 1)) * (W - 8) + 4;
    const y = H - 6 - ((p.value - min) / span) * (H - 12);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return (
    <div className="mini-stat">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span className="mini-stat-label">{label}</span>
        <span className="mini-stat-val">
          {latest}
          {unit}
        </span>
      </div>
      <svg
        role="img"
        aria-labelledby={titleId}
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: 40, display: 'block' }}
      >
        <title id={titleId}>
          {`${label}: latest ${latest}${unit}, min ${min}${unit}, max ${max}${unit} (${points.length} samples)`}
        </title>
        <polyline
          fill="none"
          stroke={stroke}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={coords.join(' ')}
        />
      </svg>
      <div
        className="node-id"
        style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.67rem' }}
      >
        <span>
          min {min}
          {unit}
        </span>
        <span>
          max {max}
          {unit}
        </span>
      </div>
    </div>
  );
}
