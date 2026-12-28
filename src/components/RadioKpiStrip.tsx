import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  Battery,
  CheckCircle2,
  Cpu,
  Radio,
  SlidersHorizontal,
  Thermometer,
  Wifi,
  Zap,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type { MeshNode, RadioStatus, TraceRouteResult } from '../types';
import { Sparkline } from './Sparkline';

interface RadioKpiStripProps {
  status: RadioStatus;
  myNode?: MeshNode;
  nodes: MeshNode[];
  onlineCount: number;
  directCount: number;
  traces: TraceRouteResult[];
  onApplySettings: (opts: {
    region?: string;
    modemPreset?: string;
    channelNum?: number;
    rxBoostedGain?: boolean;
    txPower?: number;
    hopLimit?: number;
    screenOnSecs?: number;
    autoScreenCarouselSecs?: number;
    flipScreen?: boolean;
    wakeOnTapOrMotion?: boolean;
  }) => Promise<void>;
  onBroadcastNodeInfo: () => Promise<void>;
  onResetNodeDb: () => Promise<void>;
  onRebootRadio: () => Promise<void>;
}

function dbmToPowerLabel(dbm: number): string {
  const mw = Math.pow(10, dbm / 10);
  if (mw >= 1000) return `${(mw / 1000).toFixed(2)} W`;
  if (mw >= 10) return `${Math.round(mw)} mW`;
  return `${mw.toFixed(1)} mW`;
}

/**
 * Estimates real RF output dBm based on bench measurements (David Lightman / @electgpl / @diegodemunro).
 * Heltec V4 integrates an external PA (8103) that saturates/compresses around ~27.5 dBm (~562 mW)
 * above 20 dBm SX1262 drive. Other SX1262 boards without external PA output close to configured txPower.
 */
function estimateRealRfOutput(hwModel: string | undefined, txPowerDbm: number): {
  estDbm: number;
  femMode: string;
  compressed: boolean;
} {
  const isV4 = Boolean(hwModel?.includes('HELTEC_V4'));
  if (!isV4) {
    return {
      estDbm: txPowerDbm,
      femMode: 'SX1262 DIRECT',
      compressed: false,
    };
  }
  if (txPowerDbm <= 0) return { estDbm: 12.0, femMode: 'PA (8103)', compressed: false };
  if (txPowerDbm <= 10) return { estDbm: Number((12 + txPowerDbm * 1.05).toFixed(1)), femMode: 'PA (8103)', compressed: false };
  if (txPowerDbm <= 18) return { estDbm: Number((22.5 + (txPowerDbm - 10) * 0.6).toFixed(1)), femMode: 'PA (8103)', compressed: false };
  if (txPowerDbm <= 20) return { estDbm: Number((27.3 + (txPowerDbm - 18) * 0.15).toFixed(1)), femMode: 'PA (8103)', compressed: false };
  return { estDbm: 27.6, femMode: 'PA COMPRESIÓN', compressed: true };
}

function formatUptime(secs?: number): string {
  if (!secs || secs <= 0) return '—';
  const d = Math.floor(secs / 86400);
  const h = Math.floor((secs % 86400) / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function RadioKpiStrip({
  status,
  myNode,
  nodes,
  onlineCount,
  directCount,
  traces,
  onApplySettings,
  onBroadcastNodeInfo,
  onResetNodeDb,
  onRebootRadio,
}: RadioKpiStripProps) {
  const { locale } = useI18n();
  const isEs = locale === 'es';
  const [showSettings, setShowSettings] = useState(false);
  const [regionDraft, setRegionDraft] = useState(status.region ?? 'ANZ');
  const [presetDraft, setPresetDraft] = useState(status.modemPreset ?? 'MEDIUM_FAST');
  const [slotDraft, setSlotDraft] = useState(String(status.channelNum ?? 0));
  const [rxBoostDraft, setRxBoostDraft] = useState(status.rxBoostedGain ?? true);
  const [txPowerDraft, setTxPowerDraft] = useState(String(status.txPower ?? 20));
  const [hopLimitDraft, setHopLimitDraft] = useState(String(status.hopLimit ?? 3));
  const [screenSecsDraft, setScreenSecsDraft] = useState(String(status.screenOnSecs ?? 15));
  const [carouselSecsDraft, setCarouselSecsDraft] = useState(String(status.autoScreenCarouselSecs ?? 0));
  const [flipScreenDraft, setFlipScreenDraft] = useState(Boolean(status.flipScreen));
  const [wakeOnTapDraft, setWakeOnTapDraft] = useState(Boolean(status.wakeOnTapOrMotion));
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  // Track real session VBAT min/max to detect LDO voltage sag during TX bursts
  const vbatBoundsRef = useRef<{ min: number; max: number } | null>(null);
  const liveVoltage = status.voltage ?? myNode?.voltage;
  if (liveVoltage !== undefined && liveVoltage > 0) {
    if (!vbatBoundsRef.current) {
      vbatBoundsRef.current = { min: liveVoltage, max: liveVoltage };
    } else {
      vbatBoundsRef.current.min = Math.min(vbatBoundsRef.current.min, liveVoltage);
      vbatBoundsRef.current.max = Math.max(vbatBoundsRef.current.max, liveVoltage);
    }
  }
  const vbatSagMv =
    vbatBoundsRef.current && vbatBoundsRef.current.max > vbatBoundsRef.current.min
      ? Math.round((vbatBoundsRef.current.max - vbatBoundsRef.current.min) * 1000)
      : 0;

  useEffect(() => {
    if (status.region) setRegionDraft(status.region);
  }, [status.region]);
  useEffect(() => {
    if (status.modemPreset) setPresetDraft(status.modemPreset);
  }, [status.modemPreset]);
  useEffect(() => {
    if (status.channelNum !== undefined) setSlotDraft(String(status.channelNum));
  }, [status.channelNum]);
  useEffect(() => {
    if (status.rxBoostedGain !== undefined) setRxBoostDraft(status.rxBoostedGain);
  }, [status.rxBoostedGain]);
  useEffect(() => {
    if (status.txPower !== undefined) setTxPowerDraft(String(status.txPower));
  }, [status.txPower]);
  useEffect(() => {
    if (status.hopLimit !== undefined) setHopLimitDraft(String(status.hopLimit));
  }, [status.hopLimit]);
  useEffect(() => {
    if (status.screenOnSecs !== undefined) setScreenSecsDraft(String(status.screenOnSecs));
  }, [status.screenOnSecs]);
  useEffect(() => {
    if (status.autoScreenCarouselSecs !== undefined) {
      setCarouselSecsDraft(String(status.autoScreenCarouselSecs));
    }
  }, [status.autoScreenCarouselSecs]);
  useEffect(() => {
    if (status.flipScreen !== undefined) setFlipScreenDraft(status.flipScreen);
  }, [status.flipScreen]);
  useEffect(() => {
    if (status.wakeOnTapOrMotion !== undefined) setWakeOnTapDraft(status.wakeOnTapOrMotion);
  }, [status.wakeOnTapOrMotion]);

  const rfEst =
    status.txPower !== undefined
      ? estimateRealRfOutput(status.hwModel, status.txPower)
      : null;

  // Automatic RF Health Diagnostic ("Escucho pero no me escuchan" — Diego de Munro / David Lightman check)
  const rfDiagnosis = useMemo(() => {
    if (!status.connected) return null;
    const peers = nodes.filter((n) => !n.isMyNode);
    const finished = traces.filter((tr) => tr.status === 'completed' || tr.status === 'timeout');
    const okCount = finished.filter((tr) => tr.status === 'completed').length;
    const failCount = finished.filter((tr) => tr.status === 'timeout').length;

    const snrs = peers
      .map((n) => n.snr)
      .filter((v): v is number => v !== undefined);
    const avgSnr = snrs.length ? snrs.reduce((a, b) => a + b, 0) / snrs.length : null;

    if (peers.length >= 3 && failCount >= 2 && okCount === 0) {
      return {
        level: 'warn' as const,
        title: isEs
          ? 'Diagnóstico RF: Escuchás nodos (RX) pero 0% de tus TX obtienen respuesta'
          : 'RF Diagnosis: Receiving peers (RX) but 0% of TX pings get replies',
        detail: isEs
          ? `Recibís ${peers.length} nodos${avgSnr !== null ? ` (SNR promedio ${avgSnr.toFixed(1)} dB)` : ''}, pero ${failCount} pings fallaron sin retorno. Causas típicas en campo: antena desintonizada en ${status.frequency ?? 915} MHz (ROE alto), atenuación interior o Hop Limit (${status.hopLimit ?? 3}) menor a los saltos del nodo.`
          : `Hearing ${peers.length} peers${avgSnr !== null ? ` (avg SNR ${avgSnr.toFixed(1)} dB)` : ''}, but ${failCount} pings failed. Common field causes: antenna mistuned for ${status.frequency ?? 915} MHz (high SWR), indoor shielding, or Hop Limit (${status.hopLimit ?? 3}) too low.`,
      };
    }

    if (liveVoltage !== undefined && liveVoltage > 0 && liveVoltage < 3.55) {
      return {
        level: 'warn' as const,
        title: isEs
          ? `Alerta de alimentación: VBAT bajo (${liveVoltage.toFixed(2)} V)`
          : `Power alert: Low VBAT (${liveVoltage.toFixed(2)} V)`,
        detail: isEs
          ? 'El regulador LDO / batería puede caer durante picos de TX en alta potencia y reducir el alcance real. Probá alimentarlo con un power bank o cable USB corto.'
          : 'LDO / battery voltage may sag during high-power TX bursts and cut real RF range. Try a high-current power bank or shorter USB cable.',
      };
    }

    return null;
  }, [status, nodes, traces, liveVoltage, isEs]);

  const isHeltecV4HighTx =
    status.hwModel?.includes('HELTEC_V4') && Number(txPowerDraft) > 22;

  const handleApply = async (e: FormEvent) => {
    e.preventDefault();
    const tx = Number(txPowerDraft);
    const hops = Number(hopLimitDraft);
    const slot = Number(slotDraft);
    const scr = Number(screenSecsDraft);
    const car = Number(carouselSecsDraft);
    if (Number.isNaN(tx) || Number.isNaN(hops) || Number.isNaN(slot) || Number.isNaN(scr) || Number.isNaN(car)) return;

    const confirmMsg = isEs
      ? `¿Aplicar ajustes a tu radio (${status.myNodeId || 'Meshtastic'})?\n\n• LoRa: ${regionDraft} · ${presetDraft} · Slot ${slot} · RX Boost ${rxBoostDraft ? 'ON' : 'OFF'}\n• TX: ${tx} dBm (${dbmToPowerLabel(tx)}) · Hop Limit: ${hops}\n• Display: ${scr === 1 ? 'Apagado rápido (1s)' : scr === 0 ? 'Default 10m (0)' : `${scr}s`} · Carrusel ${car}s · Flip ${flipScreenDraft ? 'Sí' : 'No'}\n\nLa radio puede reiniciarse brevemente al guardar.`
      : `Apply settings to your radio (${status.myNodeId || 'Meshtastic'})?\n\n• LoRa: ${regionDraft} · ${presetDraft} · Slot ${slot} · RX Boost ${rxBoostDraft ? 'ON' : 'OFF'}\n• TX: ${tx} dBm (${dbmToPowerLabel(tx)}) · Hop Limit: ${hops}\n• Display: ${scr}s · Carousel ${car}s · Flip ${flipScreenDraft ? 'Yes' : 'No'}\n\nThe radio may briefly reboot on commit.`;

    if (!window.confirm(confirmMsg)) return;

    setSaving(true);
    setSaveFeedback(null);
    try {
      await onApplySettings({
        region: regionDraft,
        modemPreset: presetDraft,
        channelNum: slot,
        rxBoostedGain: rxBoostDraft,
        txPower: tx,
        hopLimit: hops,
        screenOnSecs: scr,
        autoScreenCarouselSecs: car,
        flipScreen: flipScreenDraft,
        wakeOnTapOrMotion: wakeOnTapDraft,
      });
      setSaveFeedback(isEs ? 'Ajustes aplicados a la radio.' : 'Settings committed to radio.');
    } catch (err) {
      setSaveFeedback(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const applyQuickDisplayPreset = async (secs: number, label: string) => {
    setSaving(true);
    setSaveFeedback(null);
    setScreenSecsDraft(String(secs));
    setCarouselSecsDraft('0');
    try {
      await onApplySettings({
        screenOnSecs: secs,
        autoScreenCarouselSecs: 0,
        wakeOnTapOrMotion: false,
      });
      setSaveFeedback(
        isEs
          ? `Display actualizado: ${label} (Carrusel OFF, Wake-on-Tap OFF).`
          : `Display updated: ${label} (Carousel OFF, Wake-on-Tap OFF).`
      );
    } catch (err) {
      setSaveFeedback(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
      {/* Diego de Munro-inspired 6-card RF & Hardware Metrics Strip */}
      <div className="radio-kpi-strip">
        {/* 1. MHz */}
        <div className="kpi-card">
          <span className="kpi-label">
            <Radio size={12} color="var(--accent-primary)" aria-hidden="true" />
            {isEs ? 'Frecuencia · MHz' : 'Frequency · MHz'}
          </span>
          <span className="kpi-value" style={{ color: 'var(--accent-primary)' }}>
            {status.frequency ? `${status.frequency}` : '---'}
            <span style={{ fontSize: '0.76rem', fontWeight: 500, marginLeft: 3 }}>MHz</span>
          </span>
          <span className="kpi-sub">
            {status.region || 'STANDBY'} {status.modemPreset ? `· ${status.modemPreset}` : ''}
          </span>
        </div>

        {/* 2. SX1262 Drive + FEM Mode */}
        <div className="kpi-card">
          <span className="kpi-label">
            <Cpu size={12} color="var(--accent-cyan)" aria-hidden="true" />
            SX1262 · FEM
          </span>
          <span className="kpi-value">
            {status.txPower !== undefined ? `${status.txPower} dBm` : '—'}
          </span>
          <span className="kpi-sub" style={{ color: rfEst?.compressed ? 'var(--rf-mid)' : undefined }}>
            {rfEst ? `${rfEst.femMode}` : isEs ? 'Conectá tu radio' : 'Connect radio'}
          </span>
        </div>

        {/* 3. Estimated Real RF Output (dBm + mW) */}
        <div className="kpi-card">
          <span className="kpi-label">
            <Zap size={12} color="var(--rf-good)" aria-hidden="true" />
            {isEs ? 'Salida est. RF' : 'Est. RF Output'}
          </span>
          <span className="kpi-value" style={{ color: rfEst?.compressed ? 'var(--rf-mid)' : 'var(--text-primary)' }}>
            {rfEst ? `${rfEst.estDbm} dBm` : '—'}
          </span>
          <span className="kpi-sub">
            {rfEst ? `≈ ${dbmToPowerLabel(rfEst.estDbm)}` : '—'}
          </span>
        </div>

        {/* 4. VBAT & LDO Sag Monitor */}
        <div className="kpi-card">
          <span className="kpi-label">
            <Battery size={12} color="var(--rf-good)" aria-hidden="true" />
            VBAT / LDO
          </span>
          <span className="kpi-value">
            {liveVoltage !== undefined
              ? `${liveVoltage.toFixed(2)} V`
              : status.batteryLevel !== undefined
                ? status.batteryLevel > 100
                  ? 'USB'
                  : `${status.batteryLevel}%`
                : '—'}
          </span>
          <span className="kpi-sub">
            {vbatBoundsRef.current
              ? `min ${vbatBoundsRef.current.min.toFixed(2)}V${vbatSagMv >= 80 ? ` (Δ-${vbatSagMv}mV)` : ''}`
              : isEs
                ? 'Sin telemetría aún'
                : 'Awaiting telemetry'}
          </span>
        </div>

        {/* 5. Temperature / Sensor + ChUtil */}
        <div className="kpi-card">
          <span className="kpi-label">
            <Thermometer size={12} color="var(--rf-mid)" aria-hidden="true" />
            {isEs ? 'Temp · Canal' : 'Temp · Channel'}
          </span>
          <span className="kpi-value">
            {myNode?.temperature !== undefined
              ? `${myNode.temperature.toFixed(1)} °C`
              : status.channelUtilization !== undefined
                ? `${status.channelUtilization.toFixed(1)}%`
                : '—'}
          </span>
          <span className="kpi-sub">
            {myNode?.temperature !== undefined
              ? `ChUtil ${status.channelUtilization?.toFixed(1) ?? '—'}% · AirTX ${status.airUtilTx?.toFixed(1) ?? '—'}%`
              : `AirTX ${status.airUtilTx !== undefined ? `${status.airUtilTx.toFixed(1)}%` : '—'} · ${isEs ? 'Sin sensor temp' : 'No temp sensor'}`}
          </span>
        </div>

        {/* 6. Active Nodes + Quick Settings trigger */}
        <div className="kpi-card" style={{ justifyContent: 'space-between' }}>
          <span className="kpi-label">
            <Wifi size={12} color="var(--accent-primary)" aria-hidden="true" />
            {isEs ? 'Nodos Activos' : 'Active Nodes'}
          </span>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 }}>
            <span className="kpi-value">
              {onlineCount}
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                /{Math.max(0, nodes.length - (status.myNodeNum ? 1 : 0))}
              </span>
            </span>
            <button
              type="button"
              className={`btn btn-sm ${showSettings ? 'btn-cyan' : ''}`}
              disabled={!status.connected}
              title={isEs ? 'Ajustar TX, Hop Limit y Pantalla del radio' : 'Adjust radio TX, Hop Limit & Screen'}
              onClick={() => setShowSettings((v) => !v)}
            >
              <SlidersHorizontal size={12} aria-hidden="true" />
              {isEs ? 'Ajustes' : 'Config'}
            </button>
          </div>
          <span className="kpi-sub">
            {directCount} {isEs ? 'directos 0-hop' : 'direct 0-hop'}
          </span>
        </div>
      </div>

      {/* Diego de Munro-style Secondary Hardware Metadata Strip */}
      {status.connected && (
        <div
          className="node-id"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.75rem',
            alignItems: 'center',
            padding: '0.38rem 0.7rem',
            background: 'var(--bg-inset)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-sm)',
          }}
        >
          <span>
            <Activity size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} aria-hidden="true" />
            <strong>{status.hwModel || 'MESHTASTIC'}</strong>
            {status.firmwareVersion ? ` · FW ${status.firmwareVersion}` : ''}
          </span>
          <span>
            TX {status.txEnabled === false ? 'OFF' : 'ON'} · Hops {status.hopLimit ?? '—'}
          </span>
          <span>
            {isEs ? 'Pantalla' : 'Screen'}: {status.screenOnSecs !== undefined ? `${status.screenOnSecs}s` : '—'}
          </span>
          <span>Uptime: {formatUptime(myNode?.uptimeSeconds)}</span>
          {status.spreadFactor && status.bandwidthKhz && (
            <span>
              SF{status.spreadFactor} / {status.bandwidthKhz}kHz / CR4/{status.codingRate ?? 5}
            </span>
          )}
          {myNode && myNode.chUtilHistory.length >= 2 && (
            <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span>ChUtil:</span>
              <Sparkline
                label="ChUtil"
                points={myNode.chUtilHistory}
                stroke="var(--accent-primary)"
                unit="%"
              />
            </span>
          )}
        </div>
      )}

      {/* Collapsible Radio Quick Settings Bar (Diego de Munro style: clean inputs + Aplicar) */}
      {showSettings && status.connected && (
        <form onSubmit={(e) => void handleApply(e)} className="panel-card" style={{ gap: '0.6rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <strong style={{ fontSize: '0.84rem', fontFamily: 'var(--font-display)' }}>
              {isEs
                ? `Ajustes Rápidos del Radio (${status.myNodeId || 'Local'})`
                : `Quick Radio Settings (${status.myNodeId || 'Local'})`}
            </strong>
            <span className="node-id">
              {isEs
                ? 'Envía config real vía @meshtastic/core preservando tu región y canales.'
                : 'Writes real config via @meshtastic/core while preserving region & channels.'}
            </span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.7rem', alignItems: 'flex-end' }}>
            <div>
              <label htmlFor="qs-region" className="mini-stat-label">
                {isEs ? 'Región' : 'Region'}
              </label>
              <select
                id="qs-region"
                className="select-input"
                style={{ display: 'block', marginTop: 3 }}
                value={regionDraft}
                onChange={(e) => setRegionDraft(e.target.value)}
              >
                {['ANZ', 'US', 'EU_868', 'EU_433', 'BR_902', 'CN', 'JP', 'KR', 'TW', 'IN', 'NZ_865', 'TH', 'UA_868', 'LORA_24'].map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="qs-preset" className="mini-stat-label">
                Modem Preset
              </label>
              <select
                id="qs-preset"
                className="select-input"
                style={{ display: 'block', marginTop: 3 }}
                value={presetDraft}
                onChange={(e) => setPresetDraft(e.target.value)}
              >
                {['LONG_FAST', 'LONG_SLOW', 'LONG_MODERATE', 'MEDIUM_FAST', 'MEDIUM_SLOW', 'SHORT_FAST', 'SHORT_SLOW', 'SHORT_TURBO'].map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="qs-slot" className="mini-stat-label">
                Freq Slot (0=auto)
              </label>
              <input
                id="qs-slot"
                type="number"
                min={0}
                max={104}
                className="input"
                style={{ width: 95, display: 'block', marginTop: 3 }}
                value={slotDraft}
                onChange={(e) => setSlotDraft(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="qs-tx" className="mini-stat-label">
                TX Power (dBm) · ≈ {dbmToPowerLabel(Number(txPowerDraft) || 0)}
              </label>
              <input
                id="qs-tx"
                type="number"
                min={0}
                max={30}
                className="input"
                style={{ width: 110, display: 'block', marginTop: 3 }}
                value={txPowerDraft}
                onChange={(e) => setTxPowerDraft(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="qs-hops" className="mini-stat-label">
                Hop Limit (1–7)
              </label>
              <input
                id="qs-hops"
                type="number"
                min={1}
                max={7}
                className="input"
                style={{ width: 95, display: 'block', marginTop: 3 }}
                value={hopLimitDraft}
                onChange={(e) => setHopLimitDraft(e.target.value)}
              />
            </div>

            <label className="node-id" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', paddingBottom: 6 }}>
              <input
                type="checkbox"
                checked={rxBoostDraft}
                onChange={(e) => setRxBoostDraft(e.target.checked)}
              />
              RX Boosted Gain
            </label>

            <div>
              <label htmlFor="qs-screen" className="mini-stat-label">
                {isEs ? 'OLED Timeout (seg · 0=10m)' : 'OLED Timeout (sec · 0=10m)'}
              </label>
              <input
                id="qs-screen"
                type="number"
                min={0}
                max={31536000}
                className="input"
                style={{ width: 135, display: 'block', marginTop: 3 }}
                value={screenSecsDraft}
                onChange={(e) => setScreenSecsDraft(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="qs-carousel" className="mini-stat-label">
                {isEs ? 'Carrusel (0=OFF)' : 'Carousel (0=OFF)'}
              </label>
              <input
                id="qs-carousel"
                type="number"
                min={0}
                max={3600}
                className="input"
                style={{ width: 105, display: 'block', marginTop: 3 }}
                value={carouselSecsDraft}
                onChange={(e) => setCarouselSecsDraft(e.target.value)}
              />
            </div>

            <label className="node-id" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', paddingBottom: 6 }}>
              <input
                type="checkbox"
                checked={flipScreenDraft}
                onChange={(e) => setFlipScreenDraft(e.target.checked)}
              />
              {isEs ? 'Rotar 180°' : 'Flip 180°'}
            </label>

            <label className="node-id" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', paddingBottom: 6 }}>
              <input
                type="checkbox"
                checked={wakeOnTapDraft}
                onChange={(e) => setWakeOnTapDraft(e.target.checked)}
              />
              {isEs ? 'Despertar al mover' : 'Wake on tap'}
            </label>

            <button type="submit" className="btn btn-primary" disabled={saving}>
              <CheckCircle2 size={13} aria-hidden="true" />
              {saving
                ? isEs
                  ? 'Aplicando...'
                  : 'Applying...'
                : isEs
                  ? 'Aplicar al Radio'
                  : 'Apply to Radio'}
            </button>
          </div>

          {/* 1-Click OLED Display Presets */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center', paddingTop: '0.2rem', borderTop: '1px solid var(--border-subtle)' }}>
            <span className="manual-label">
              {isEs ? 'DISPLAY OLED RÁPIDO:' : 'QUICK OLED DISPLAY:'}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              disabled={saving}
              onClick={() => void applyQuickDisplayPreset(1, isEs ? 'Apagado rápido (1s)' : 'Fast Sleep (1s)')}
            >
              {isEs ? '🌙 Apagar OLED (1s)' : '🌙 Sleep OLED (1s)'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={saving}
              onClick={() => void applyQuickDisplayPreset(15, '15s')}
            >
              15s
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={saving}
              onClick={() => void applyQuickDisplayPreset(60, '60s')}
            >
              60s
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={saving}
              onClick={() => void applyQuickDisplayPreset(31536000, isEs ? 'Siempre ON' : 'Always ON')}
            >
              {isEs ? '☀ Siempre ON' : '☀ Always ON'}
            </button>
            <span className="node-id" style={{ marginLeft: 'auto', display: 'inline-flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-sm"
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  try {
                    await onBroadcastNodeInfo();
                    setSaveFeedback(isEs ? 'NodeInfo enviado a la malla.' : 'NodeInfo broadcast sent.');
                  } catch (e) {
                    setSaveFeedback(e instanceof Error ? e.message : String(e));
                  } finally {
                    setSaving(false);
                  }
                }}
              >
                {isEs ? '📡 Enviar NodeInfo' : '📡 Send NodeInfo'}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={saving}
                onClick={async () => {
                  if (!window.confirm(isEs ? '¿Reiniciar la radio ahora?' : 'Reboot connected radio now?')) return;
                  await onRebootRadio();
                }}
              >
                {isEs ? '↻ Reiniciar Radio' : '↻ Reboot Radio'}
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={saving}
                onClick={async () => {
                  if (!window.confirm(isEs ? '¿Borrar todos los nodos guardados en la memoria flash del radio (Reset NodeDB)?' : 'Clear all cached nodes from radio flash (Reset NodeDB)?')) return;
                  setSaving(true);
                  try {
                    await onResetNodeDb();
                    setSaveFeedback(isEs ? 'NodeDB reseteada en la radio.' : 'Radio NodeDB reset sent.');
                  } catch (e) {
                    setSaveFeedback(e instanceof Error ? e.message : String(e));
                  } finally {
                    setSaving(false);
                  }
                }}
              >
                {isEs ? '🗑 Reset NodeDB' : '🗑 Reset NodeDB'}
              </button>
            </span>
          </div>

          {isHeltecV4HighTx && (
            <div className="node-id" style={{ color: 'var(--rf-mid)' }}>
              ⚠{' '}
              {isEs
                ? 'Nota Heltec V4: arriba de 20–22 dBm el amplificador PA entra en compresión (~27.5 dBm / 560 mW reales) y aumenta el consumo sobre el LDO sin ganar alcance real.'
                : 'Heltec V4 note: above 20–22 dBm drive the PA enters compression (~27.5 dBm / 560 mW real output) and increases LDO current sag without extra range.'}
            </div>
          )}

          {saveFeedback && (
            <div className="node-id" style={{ color: 'var(--accent-primary)' }}>
              {saveFeedback}
            </div>
          )}
        </form>
      )}

      {/* Automatic RF Health Diagnostic Banner */}
      {rfDiagnosis && (
        <div
          className="info-banner"
          style={{ borderColor: 'var(--rf-mid)', background: 'var(--rf-mid-bg)', fontSize: '0.8rem' }}
        >
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}>
            <AlertTriangle size={15} color="var(--rf-mid)" style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <div>
              <strong>{rfDiagnosis.title}</strong>
              <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>{rfDiagnosis.detail}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
