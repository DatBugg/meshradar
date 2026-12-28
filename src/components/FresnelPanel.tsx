import { useEffect, useId, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Mountain, XOctagon } from 'lucide-react';
import { useI18n } from '../i18n';
import { analyzeFresnelLink } from '../rfMath';
import type { FresnelAnalysis, MeshNode } from '../types';

interface FresnelPanelProps {
  geoNodes: MeshNode[];
  myNode?: MeshNode;
  frequencyMhz: number;
  selectedNodeANum: number | null;
  selectedNodeBNum: number | null;
  onChangePair: (numA: number | null, numB: number | null) => void;
}

export function FresnelPanel({
  geoNodes,
  myNode,
  frequencyMhz,
  selectedNodeANum,
  selectedNodeBNum,
  onChangePair,
}: FresnelPanelProps) {
  const { t, locale } = useI18n();
  const chartTitleId = useId();
  const [mastA, setMastA] = useState(4);
  const [mastB, setMastB] = useState(6);
  const [analysis, setAnalysis] = useState<FresnelAnalysis | null>(null);
  const [loading, setLoading] = useState(false);

  const nodeA = useMemo(() => {
    if (selectedNodeANum) {
      const found = geoNodes.find((n) => n.num === selectedNodeANum);
      if (found) return found;
    }
    if (myNode && myNode.latitude !== undefined) return myNode;
    return geoNodes[0];
  }, [geoNodes, myNode, selectedNodeANum]);

  const nodeB = useMemo(() => {
    if (selectedNodeBNum) {
      const found = geoNodes.find((n) => n.num === selectedNodeBNum);
      if (found && found.num !== nodeA?.num) return found;
    }
    return geoNodes.find((n) => n.num !== nodeA?.num);
  }, [geoNodes, nodeA, selectedNodeBNum]);

  useEffect(() => {
    if (
      !nodeA ||
      !nodeB ||
      nodeA.latitude === undefined ||
      nodeA.longitude === undefined ||
      nodeB.latitude === undefined ||
      nodeB.longitude === undefined
    ) {
      setAnalysis(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(() => {
      void analyzeFresnelLink({
        latA: nodeA.latitude as number,
        lonA: nodeA.longitude as number,
        mastAMeters: mastA,
        latB: nodeB.latitude as number,
        lonB: nodeB.longitude as number,
        mastBMeters: mastB,
        frequencyMhz,
      }).then((res) => {
        if (!cancelled) {
          setAnalysis(res);
          setLoading(false);
        }
      });
    }, 140);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [nodeA, nodeB, mastA, mastB, frequencyMhz]);

  const renderChart = (data: FresnelAnalysis) => {
    const W = 440;
    const H = 175;
    const padX = 28;
    const padY = 16;
    const pts = data.points;
    if (pts.length < 2) return null;

    const allHeights = pts.flatMap((p) => [
      p.terrainM,
      p.effectiveGroundM,
      p.fresnelLower100M,
      p.fresnelUpper100M,
    ]);
    const minH = Math.min(...allHeights) - 4;
    const maxH = Math.max(...allHeights) + 6;
    const spanH = Math.max(10, maxH - minH);

    const xFor = (idx: number) => padX + (idx / (pts.length - 1)) * (W - padX * 2);
    const yFor = (h: number) => H - padY - ((h - minH) / spanH) * (H - padY * 2);

    const groundPoly = [
      `${xFor(0).toFixed(1)},${(H - padY).toFixed(1)}`,
      ...pts.map((p, i) => `${xFor(i).toFixed(1)},${yFor(p.effectiveGroundM).toFixed(1)}`),
      `${xFor(pts.length - 1).toFixed(1)},${(H - padY).toFixed(1)}`,
    ].join(' ');

    const fresnelEnvelope = [
      ...pts.map((p, i) => `${xFor(i).toFixed(1)},${yFor(p.fresnelUpper100M).toFixed(1)}`),
      ...[...pts]
        .reverse()
        .map((p, revIdx) => {
          const i = pts.length - 1 - revIdx;
          return `${xFor(i).toFixed(1)},${yFor(p.fresnelLower100M).toFixed(1)}`;
        }),
    ].join(' ');

    const fresnel60Line = pts
      .map((p, i) => `${xFor(i).toFixed(1)},${yFor(p.fresnelLower60M).toFixed(1)}`)
      .join(' ');

    const losColor =
      data.status === 'clear'
        ? 'var(--rf-good)'
        : data.status === 'fresnel_partial'
          ? 'var(--rf-mid)'
          : 'var(--rf-bad)';

    return (
      <svg
        role="img"
        aria-labelledby={chartTitleId}
        viewBox={`0 0 ${W} ${H}`}
        style={{
          width: '100%',
          height: 185,
          background: 'var(--bg-surface)',
          borderRadius: 'var(--radius-sm)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <title id={chartTitleId}>
          {`Fresnel profile ${nodeA?.shortName} to ${nodeB?.shortName}: ${data.totalDistanceKm} km at ${data.frequencyMhz} MHz, clearance ${Math.round(data.minClearanceRatio * 100)}%`}
        </title>

        {/* 1st Fresnel Zone Envelope */}
        <polygon
          points={fresnelEnvelope}
          fill="var(--accent-cyan-bg)"
          stroke="var(--accent-cyan)"
          strokeWidth="1"
          strokeOpacity="0.45"
        />

        {/* 60% Required Clearance Line */}
        <polyline
          points={fresnel60Line}
          fill="none"
          stroke="var(--accent-cyan)"
          strokeWidth="1"
          strokeDasharray="3 3"
        />

        {/* Terrain + Earth Curvature Bulge (k=4/3) */}
        <polygon
          points={groundPoly}
          fill="rgba(100, 116, 139, 0.35)"
          stroke="var(--text-secondary)"
          strokeWidth="1.5"
        />

        {/* Direct RF Line of Sight */}
        <line
          x1={xFor(0)}
          y1={yFor(pts[0].losHeightM)}
          x2={xFor(pts.length - 1)}
          y2={yFor(pts[pts.length - 1].losHeightM)}
          stroke={losColor}
          strokeWidth="2.3"
        />

        {/* Antenna Masts */}
        <line
          x1={xFor(0)}
          y1={yFor(pts[0].effectiveGroundM)}
          x2={xFor(0)}
          y2={yFor(pts[0].losHeightM)}
          stroke="var(--accent-primary)"
          strokeWidth="2.5"
        />
        <line
          x1={xFor(pts.length - 1)}
          y1={yFor(pts[pts.length - 1].effectiveGroundM)}
          x2={xFor(pts.length - 1)}
          y2={yFor(pts[pts.length - 1].losHeightM)}
          stroke="var(--accent-primary)"
          strokeWidth="2.5"
        />

        <text x={padX} y={13} fill="var(--text-secondary)" fontSize="9.5" fontFamily="var(--font-mono)">
          {nodeA?.shortName} ({Math.round(pts[0].losHeightM)}m ASL)
        </text>
        <text
          x={W - padX}
          y={13}
          fill="var(--text-secondary)"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
          textAnchor="end"
        >
          {nodeB?.shortName} ({Math.round(pts[pts.length - 1].losHeightM)}m ASL)
        </text>
        <text
          x={W / 2}
          y={H - 3}
          fill="var(--text-muted)"
          fontSize="9"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
        >
          {data.totalDistanceKm} km · {data.frequencyMhz} MHz · k=4/3
        </text>
      </svg>
    );
  };

  return (
    <aside className="fresnel-box" aria-label={t('fresnelTitle')}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
        <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: 6 }}>
          <Mountain size={15} color="var(--accent-cyan)" aria-hidden="true" />
          {t('fresnelTitle')}
        </h2>
        <span className="spec-chip">{frequencyMhz} MHz</span>
      </div>

      {geoNodes.length < 2 ? (
        <p className="node-id" style={{ margin: 0 }}>
          {t('fresnelHint')}
        </p>
      ) : (
        <>
          <div className="fresnel-metrics">
            <div>
              <label htmlFor="fresnel-node-a" className="mini-stat-label">
                {t('nodeA')}
              </label>
              <select
                id="fresnel-node-a"
                className="select-input"
                style={{ width: '100%', marginTop: 3 }}
                value={nodeA?.num ?? ''}
                onChange={(e) => onChangePair(Number(e.target.value), nodeB?.num ?? null)}
              >
                {geoNodes.map((n) => (
                  <option key={n.num} value={n.num}>
                    {n.shortName} — {n.longName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="fresnel-node-b" className="mini-stat-label">
                {t('nodeB')}
              </label>
              <select
                id="fresnel-node-b"
                className="select-input"
                style={{ width: '100%', marginTop: 3 }}
                value={nodeB?.num ?? ''}
                onChange={(e) => onChangePair(nodeA?.num ?? null, Number(e.target.value))}
              >
                {geoNodes
                  .filter((n) => n.num !== nodeA?.num)
                  .map((n) => (
                    <option key={n.num} value={n.num}>
                      {n.shortName} — {n.longName}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* Mast Height Simulators */}
          <div className="fresnel-metrics">
            <div className="mini-stat">
              <label htmlFor="mast-a-slider" className="mini-stat-label">
                {t('mastA')}: <strong className="mono">+{mastA}m</strong>
              </label>
              <input
                id="mast-a-slider"
                type="range"
                min={1}
                max={50}
                value={mastA}
                onChange={(e) => setMastA(Number(e.target.value))}
              />
            </div>

            <div className="mini-stat">
              <label htmlFor="mast-b-slider" className="mini-stat-label">
                {t('mastB')}: <strong className="mono">+{mastB}m</strong>
              </label>
              <input
                id="mast-b-slider"
                type="range"
                min={1}
                max={50}
                value={mastB}
                onChange={(e) => setMastB(Number(e.target.value))}
              />
            </div>
          </div>

          {analysis && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                {analysis.status === 'clear' ? (
                  <span className="badge badge-good">
                    <CheckCircle2 size={12} aria-hidden="true" />
                    {t('losClear')}
                  </span>
                ) : analysis.status === 'fresnel_partial' ? (
                  <span className="badge badge-mid">
                    <AlertTriangle size={12} aria-hidden="true" />
                    {t('losPartial')}
                  </span>
                ) : (
                  <span className="badge badge-bad">
                    <XOctagon size={12} aria-hidden="true" />
                    {t('losBlocked')}
                  </span>
                )}
                <span className="node-id">
                  {loading
                    ? locale === 'es'
                      ? 'Calculando DEM...'
                      : 'Updating DEM...'
                    : analysis.syntheticFallback
                      ? locale === 'es'
                        ? 'Sin SRTM (offline · terreno plano)'
                        : 'No SRTM (offline · flat terrain)'
                      : 'SRTM 90m DEM'}
                </span>
              </div>

              {renderChart(analysis)}

              <div className="fresnel-metrics">
                <div className="mini-stat">
                  <span className="mini-stat-label">{t('fresnelClearance')}</span>
                  <span className="mini-stat-val">
                    {Math.round(analysis.minClearanceRatio * 100)}%
                  </span>
                </div>
                <div className="mini-stat">
                  <span className="mini-stat-label">{t('diffractionLoss')}</span>
                  <span className="mini-stat-val">
                    {analysis.knifeEdgeLossDb > 0 ? `-${analysis.knifeEdgeLossDb} dB` : '0 dB'}
                  </span>
                </div>
                <div className="mini-stat">
                  <span className="mini-stat-label">{t('freeSpaceLoss')}</span>
                  <span className="mini-stat-val">-{analysis.freeSpacePathLossDb} dB</span>
                </div>
                <div className="mini-stat">
                  <span className="mini-stat-label">{t('mastSuggestion')}</span>
                  <span className="mini-stat-val">
                    {analysis.recommendedExtraMastM > 0
                      ? `+${analysis.recommendedExtraMastM} m`
                      : 'OK'}
                  </span>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </aside>
  );
}
