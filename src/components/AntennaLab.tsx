import { useMemo } from 'react';
import { Award, Download, FlaskConical, Play, RotateCcw, Square } from 'lucide-react';
import { useI18n } from '../i18n';
import { compareAntennaSessions } from '../rfMath';
import type { AntennaSession } from '../types';

interface AntennaLabProps {
  sessionA: AntennaSession;
  sessionB: AntennaSession;
  recordingTarget: 'A' | 'B' | null;
  onChangeLabel: (which: 'A' | 'B', label: string) => void;
  onToggleRecord: (which: 'A' | 'B') => void;
  onReset: () => void;
}

export function AntennaLab({
  sessionA,
  sessionB,
  recordingTarget,
  onChangeLabel,
  onToggleRecord,
  onReset,
}: AntennaLabProps) {
  const { t, locale } = useI18n();

  const summary = useMemo(
    () => compareAntennaSessions(sessionA, sessionB),
    [sessionA, sessionB]
  );

  const hasBoth = sessionA.samples.length > 0 && sessionB.samples.length > 0;

  const downloadScorecardPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 920;
    canvas.height = 500;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0b0f14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 3;
    ctx.strokeRect(16, 16, canvas.width - 32, canvas.height - 32);

    ctx.fillStyle = '#10b981';
    ctx.font = 'bold 26px Inter, sans-serif';
    ctx.fillText('MeshRadar — Antenna A/B RF Benchmark', 44, 64);

    ctx.fillStyle = '#9fb0c3';
    ctx.font = '15px JetBrains Mono, monospace';
    ctx.fillText(`A: ${sessionA.label} (${sessionA.samples.length} rx)   vs   B: ${sessionB.label} (${sessionB.samples.length} rx)`, 44, 98);

    const deltaSign = summary.meanDeltaSnrDb > 0 ? '+' : '';
    const rssiSign = summary.meanDeltaRssiDb > 0 ? '+' : '';
    ctx.fillStyle = '#e6edf3';
    ctx.font = 'bold 22px JetBrains Mono, monospace';
    ctx.fillText(
      `Verdict: ${summary.winner === 'tie' ? 'TIE' : `SETUP ${summary.winner} WINS`}  |  ΔSNR: ${deltaSign}${summary.meanDeltaSnrDb} dB  |  ΔRSSI: ${rssiSign}${summary.meanDeltaRssiDb} dBm`,
      44,
      146
    );
    ctx.font = '16px JetBrains Mono, monospace';
    ctx.fillStyle = '#22d3ee';
    ctx.fillText(
      `0-Hop Direct Peers:  Setup A = ${summary.directNodesA}   →   Setup B = ${summary.directNodesB}   (Shared peers: ${summary.sharedPeerCount})`,
      44,
      180
    );

    ctx.fillStyle = '#9fb0c3';
    ctx.font = 'bold 14px JetBrains Mono, monospace';
    ctx.fillText('PEER NODE                    SNR (A)     SNR (B)     ΔSNR       RSSI (A -> B)', 44, 226);

    summary.peers.slice(0, 7).forEach((p, idx) => {
      const y = 258 + idx * 30;
      ctx.fillStyle = '#e6edf3';
      ctx.font = '14px JetBrains Mono, monospace';
      const name = p.fromName.slice(0, 24).padEnd(26, ' ');
      const sA = (p.avgSnrA !== undefined ? `${p.avgSnrA}dB` : '—').padEnd(11, ' ');
      const sB = (p.avgSnrB !== undefined ? `${p.avgSnrB}dB` : '—').padEnd(11, ' ');
      const dS =
        p.deltaSnr !== undefined
          ? `${p.deltaSnr > 0 ? '+' : ''}${p.deltaSnr}dB`.padEnd(10, ' ')
          : '—         ';
      const rStr = `${p.avgRssiA ?? '—'} -> ${p.avgRssiB ?? '—'} dBm`;
      ctx.fillText(`${name} ${sA} ${sB} ${dS} ${rStr}`, 44, y);
    });

    ctx.fillStyle = '#76899e';
    ctx.font = '12px JetBrains Mono, monospace';
    ctx.fillText(`Generated locally by MeshRadar v2 · ${new Date().toISOString()}`, 44, 468);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `meshradar-antenna-ab-${Date.now()}.png`;
    a.click();
  };

  return (
    <div className="panel-card">
      <div className="toolbar">
        <div>
          <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.02rem', display: 'flex', alignItems: 'center', gap: 7 }}>
            <FlaskConical size={17} color="var(--accent-primary)" aria-hidden="true" />
            {t('antennaTitle')}
          </h2>
          <p className="brand-sub" style={{ marginTop: 3 }}>
            {t('antennaSubtitle')}
          </p>
        </div>

        <div className="toolbar-group">
          {hasBoth && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={downloadScorecardPng}
            >
              <Download size={13} aria-hidden="true" />
              {t('exportScorecard')}
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm"
            onClick={onReset}
            disabled={sessionA.samples.length === 0 && sessionB.samples.length === 0}
          >
            <RotateCcw size={13} aria-hidden="true" />
            {t('resetSamples')}
          </button>
        </div>
      </div>

      {/* Two Capture Cards: Setup A & Setup B */}
      <div className="two-col-grid">
        {(['A', 'B'] as const).map((which) => {
          const sess = which === 'A' ? sessionA : sessionB;
          const isRec = recordingTarget === which;
          return (
            <div key={which} className="fresnel-box">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <label htmlFor={`ant-label-${which}`} className="badge badge-accent">
                  SETUP {which}
                </label>
                <span className="node-id">{sess.samples.length} packets captured</span>
              </div>

              <input
                id={`ant-label-${which}`}
                type="text"
                className="input"
                value={sess.label}
                onChange={(e) => onChangeLabel(which, e.target.value)}
              />

              <button
                type="button"
                className={`btn ${isRec ? 'btn-danger' : 'btn-primary'}`}
                onClick={() => onToggleRecord(which)}
              >
                {isRec ? <Square size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
                {isRec
                  ? t('stopRecording')
                  : which === 'A'
                    ? t('recordA')
                    : t('recordB')}
              </button>
            </div>
          );
        })}
      </div>

      {/* Verdict & Paired Delta Table */}
      {hasBoth && (
        <>
          <div className="kpi-grid">
            <div className="kpi-card">
              <span className="kpi-label">
                <Award size={14} color="var(--accent-primary)" aria-hidden="true" />
                {t('winnerLabel')}
              </span>
              <span className="kpi-value">
                {summary.winner === 'tie'
                  ? locale === 'es'
                    ? 'EMPATE (<0.4dB)'
                    : 'TIE (<0.4dB)'
                  : `SETUP ${summary.winner}`}
              </span>
              <span className="kpi-sub">
                {summary.winner === 'B' ? sessionB.label : summary.winner === 'A' ? sessionA.label : 'Balanced'}
              </span>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">Mean ΔSNR (B vs A)</span>
              <span
                className="kpi-value"
                style={{
                  color:
                    summary.meanDeltaSnrDb > 0
                      ? 'var(--rf-good)'
                      : summary.meanDeltaSnrDb < 0
                        ? 'var(--rf-bad)'
                        : 'var(--text-primary)',
                }}
              >
                {summary.meanDeltaSnrDb > 0 ? `+${summary.meanDeltaSnrDb}` : summary.meanDeltaSnrDb} dB
              </span>
              <span className="kpi-sub">{summary.sharedPeerCount} paired peer nodes</span>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">Mean ΔRSSI (B vs A)</span>
              <span className="kpi-value">
                {summary.meanDeltaRssiDb > 0 ? `+${summary.meanDeltaRssiDb}` : summary.meanDeltaRssiDb} dBm
              </span>
              <span className="kpi-sub">Received power delta</span>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">0-Hop Direct Peers</span>
              <span className="kpi-value">
                {summary.directNodesA} → {summary.directNodesB}
              </span>
              <span className="kpi-sub">Setup A vs Setup B</span>
            </div>
          </div>

          <div className="table-wrapper">
            <table className="data-table">
              <caption className="visually-hidden">Antenna A/B paired peer comparison</caption>
              <thead>
                <tr>
                  <th scope="col">{t('colNode')}</th>
                  <th scope="col">Samples (A / B)</th>
                  <th scope="col">Avg SNR A</th>
                  <th scope="col">Avg SNR B</th>
                  <th scope="col">ΔSNR (B - A)</th>
                  <th scope="col">ΔRSSI (B - A)</th>
                  <th scope="col">0-Hop</th>
                </tr>
              </thead>
              <tbody>
                {summary.peers.map((p) => (
                  <tr key={p.fromNum}>
                    <th scope="row">
                      <div className="node-name">{p.fromName}</div>
                      <div className="node-id">{p.fromId}</div>
                    </th>
                    <td className="mono">
                      {p.countA} / {p.countB}
                    </td>
                    <td className="mono">{p.avgSnrA !== undefined ? `${p.avgSnrA} dB` : '—'}</td>
                    <td className="mono">{p.avgSnrB !== undefined ? `${p.avgSnrB} dB` : '—'}</td>
                    <td>
                      {p.deltaSnr !== undefined ? (
                        <span
                          className={`badge ${
                            p.deltaSnr >= 1
                              ? 'badge-good'
                              : p.deltaSnr <= -1
                                ? 'badge-bad'
                                : 'badge-mid'
                          }`}
                        >
                          {p.deltaSnr > 0 ? `+${p.deltaSnr}` : p.deltaSnr} dB
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="mono">
                      {p.deltaRssi !== undefined
                        ? `${p.deltaRssi > 0 ? `+${p.deltaRssi}` : p.deltaRssi} dBm`
                        : '—'}
                    </td>
                    <td className="mono">
                      {p.directInA ? 'A✓ ' : 'A— '} / {p.directInB ? 'B✓' : 'B—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
