import { useMemo, useState } from 'react';
import { Calculator, Terminal, Trash2 } from 'lucide-react';
import { useI18n } from '../i18n';
import type { ConsoleEvent } from '../types';

interface RfConsoleCalcProps {
  events: ConsoleEvent[];
  defaultFreqMhz: number;
  onClearEvents: () => void;
}

export function RfConsoleCalc({
  events,
  defaultFreqMhz,
  onClearEvents,
}: RfConsoleCalcProps) {
  const { locale } = useI18n();
  const isEs = locale === 'es';

  // RF Bench Calculator state (dBm <-> mW, SWR/ROE, FSPL)
  const [dbmInput, setDbmInput] = useState('20');
  const [swrInput, setSwrInput] = useState('1.5');
  const [freqInput, setFreqInput] = useState(String(defaultFreqMhz || 926.125));
  const [distKmInput, setDistKmInput] = useState('5');

  const powerCalc = useMemo(() => {
    const dbm = Number(dbmInput);
    if (!Number.isFinite(dbm)) return null;
    const mw = Math.pow(10, dbm / 10);
    return {
      mw: mw >= 100 ? mw.toFixed(0) : mw.toFixed(2),
      watts: (mw / 1000).toFixed(3),
    };
  }, [dbmInput]);

  const swrCalc = useMemo(() => {
    const swr = Math.max(1.001, Number(swrInput) || 1.001);
    const gamma = (swr - 1) / (swr + 1);
    const reflectedPct = gamma * gamma * 100;
    const deliveredPct = 100 - reflectedPct;
    const returnLossDb = -20 * Math.log10(gamma);
    const mismatchLossDb = -10 * Math.log10(1 - gamma * gamma);
    const verdict =
      swr <= 1.5
        ? isEs
          ? 'Excelente (sintonizada)'
          : 'Excellent (well tuned)'
        : swr <= 2.2
          ? isEs
            ? 'Aceptable en campo'
            : 'Acceptable in field'
          : isEs
            ? 'ROE alto — antena desintonizada o conector flojo'
            : 'High SWR — mistuned antenna or loose pigtail';
    return {
      reflectedPct: reflectedPct.toFixed(1),
      deliveredPct: deliveredPct.toFixed(1),
      returnLossDb: returnLossDb.toFixed(1),
      mismatchLossDb: mismatchLossDb.toFixed(2),
      verdict,
      bad: swr > 2.2,
    };
  }, [swrInput, isEs]);

  const fsplDb = useMemo(() => {
    const f = Math.max(100, Number(freqInput) || 915);
    const d = Math.max(0.05, Number(distKmInput) || 1);
    return (32.44 + 20 * Math.log10(d) + 20 * Math.log10(f)).toFixed(1);
  }, [freqInput, distKmInput]);

  return (
    <div className="two-col-grid">
      {/* Left: Diego de Munro-style Live RF Command & Event Terminal */}
      <div className="panel-card" style={{ gap: '0.6rem' }}>
        <div className="toolbar">
          <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.96rem', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Terminal size={15} color="var(--accent-primary)" aria-hidden="true" />
            {isEs ? 'Terminal de Comandos & Eventos RF' : 'Live RF Command & Event Terminal'}
          </h2>
          <button
            type="button"
            className="btn btn-sm"
            disabled={events.length === 0}
            onClick={onClearEvents}
          >
            <Trash2 size={12} aria-hidden="true" />
            {isEs ? 'Limpiar' : 'Clear'}
          </button>
        </div>

        <div
          style={{
            background: 'var(--bg-inset)',
            border: '1px solid var(--border-default)',
            borderRadius: 'var(--radius-md)',
            padding: '0.7rem 0.8rem',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.75rem',
            lineHeight: 1.6,
            minHeight: 330,
            maxHeight: 420,
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.2rem',
          }}
        >
          {events.length === 0 ? (
            <div style={{ color: 'var(--text-muted)' }}>
              {isEs
                ? '> En espera. Conectá tu radio o enviá un Ping/Ajuste para ver el log en vivo...'
                : '> Standing by. Connect your radio or send a Ping/Config command to view live log...'}
            </div>
          ) : (
            events.map((ev) => {
              const color =
                ev.level === 'ok'
                  ? 'var(--rf-good)'
                  : ev.level === 'err'
                    ? 'var(--rf-bad)'
                    : ev.level === 'warn'
                      ? 'var(--rf-mid)'
                      : ev.level === 'cmd'
                        ? 'var(--accent-cyan)'
                        : 'var(--text-secondary)';
              return (
                <div key={ev.id} style={{ display: 'flex', gap: '0.55rem' }}>
                  <span style={{ color: 'var(--text-muted)', flexShrink: 0 }}>
                    {new Date(ev.ts).toLocaleTimeString()}
                  </span>
                  <span style={{ color, wordBreak: 'break-word' }}>{ev.text}</span>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Right: RF Bench Calculator (dBm <-> mW, SWR/ROE, FSPL) */}
      <div className="panel-card" style={{ gap: '0.75rem' }}>
        <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.96rem', display: 'flex', alignItems: 'center', gap: 6 }}>
          <Calculator size={15} color="var(--accent-cyan)" aria-hidden="true" />
          {isEs ? 'Calculadora RF de Banco (dBm · ROE · FSPL)' : 'RF Bench Calculator (dBm · SWR · FSPL)'}
        </h2>

        {/* 1. dBm <-> mW / W */}
        <div className="fresnel-box">
          <div className="manual-label">1. {isEs ? 'CONVERSOR DE POTENCIA (dBm → mW / W)' : 'POWER CONVERTER (dBm → mW / W)'}</div>
          <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              type="number"
              step="0.5"
              className="input"
              style={{ width: 95 }}
              value={dbmInput}
              onChange={(e) => setDbmInput(e.target.value)}
            />
            <span className="node-id">dBm =</span>
            <strong className="mono" style={{ color: 'var(--accent-primary)', fontSize: '0.95rem' }}>
              {powerCalc ? `${powerCalc.mw} mW (${powerCalc.watts} W)` : '—'}
            </strong>
          </div>
          <div className="node-id">
            {isEs
              ? 'Referencia Heltec V4 medida en banco: 20 dBm drive ≈ 27.5 dBm (562 mW) reales en salida PA.'
              : 'Bench reference for Heltec V4: 20 dBm SX drive ≈ 27.5 dBm (562 mW) real PA output.'}
          </div>
        </div>

        {/* 2. SWR / ROE */}
        <div className="fresnel-box">
          <div className="manual-label">2. {isEs ? 'IMPACTO DE ROE / SWR EN ANTENA' : 'ANTENNA SWR / RETURN LOSS IMPACT'}</div>
          <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <label htmlFor="calc-swr" className="node-id">ROE / SWR:</label>
            <input
              id="calc-swr"
              type="number"
              min="1.01"
              max="20"
              step="0.1"
              className="input"
              style={{ width: 90 }}
              value={swrInput}
              onChange={(e) => setSwrInput(e.target.value)}
            />
            <span className={`badge ${swrCalc.bad ? 'badge-bad' : 'badge-good'}`}>
              {swrCalc.verdict}
            </span>
          </div>
          <div className="fresnel-metrics">
            <div className="mini-stat">
              <span className="mini-stat-label">{isEs ? 'Potencia entregada' : 'Delivered power'}</span>
              <span className="mini-stat-val">{swrCalc.deliveredPct}%</span>
            </div>
            <div className="mini-stat">
              <span className="mini-stat-label">{isEs ? 'Reflejada / Pérdida' : 'Reflected / Mismatch'}</span>
              <span className="mini-stat-val">
                {swrCalc.reflectedPct}% (-{swrCalc.mismatchLossDb} dB)
              </span>
            </div>
          </div>
        </div>

        {/* 3. FSPL */}
        <div className="fresnel-box">
          <div className="manual-label">3. {isEs ? 'PÉRDIDA EN ESPACIO LIBRE (FSPL)' : 'FREE-SPACE PATH LOSS (FSPL)'}</div>
          <div style={{ display: 'flex', gap: '0.55rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              type="number"
              step="0.1"
              className="input"
              style={{ width: 95 }}
              value={freqInput}
              onChange={(e) => setFreqInput(e.target.value)}
              aria-label="Frequency MHz"
            />
            <span className="node-id">MHz ·</span>
            <input
              type="number"
              step="0.5"
              min="0.05"
              className="input"
              style={{ width: 80 }}
              value={distKmInput}
              onChange={(e) => setDistKmInput(e.target.value)}
              aria-label="Distance km"
            />
            <span className="node-id">km →</span>
            <strong className="mono" style={{ color: 'var(--accent-cyan)', fontSize: '0.95rem' }}>
              {fsplDb} dB
            </strong>
          </div>
        </div>
      </div>
    </div>
  );
}
