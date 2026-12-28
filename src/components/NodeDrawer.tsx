import { useEffect, useId, useRef } from 'react';
import { Crosshair, MapPin, MessageSquare, Radio, Route, Trash2, Volume2, X } from 'lucide-react';
import { useI18n } from '../i18n';
import type { MeshNode, NeighborEdge } from '../types';
import { Sparkline } from './Sparkline';

interface NodeDrawerProps {
  node: MeshNode | null;
  myNode?: MeshNode;
  edges: NeighborEdge[];
  canAct: boolean;
  isTracing: boolean;
  geigerTargetNum: number | null;
  onClose: () => void;
  onTraceRoute: (node: MeshNode) => void;
  onRequestPosition: (node: MeshNode) => void;
  onPinGeiger: (node: MeshNode) => void;
  onDeleteNode: (nodeNum: number) => void;
  onOpenFresnel: (node: MeshNode) => void;
  onOpenDm: (node: MeshNode) => void;
}

export function NodeDrawer({
  node,
  myNode,
  edges,
  canAct,
  isTracing,
  geigerTargetNum,
  onClose,
  onTraceRoute,
  onRequestPosition,
  onPinGeiger,
  onDeleteNode,
  onOpenFresnel,
  onOpenDm,
}: NodeDrawerProps) {
  const { locale, formatAgo } = useI18n();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (node) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [node]);

  // Mandatory fallback for browsers without native <dialog closedby="any"> support
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    const handleBackdropClick = (event: MouseEvent) => {
      if ('closedBy' in HTMLDialogElement.prototype) return;
      if (event.target !== dlg) return;
      const rect = dlg.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dlg.close();
    };
    dlg.addEventListener('click', handleBackdropClick);
    return () => dlg.removeEventListener('click', handleBackdropClick);
  }, []);

  if (!node) {
    return (
      <dialog
        ref={dialogRef}
        className="native-dialog drawer-dialog"
        {...({ closedby: 'any' } as Record<string, string>)}
        onClose={onClose}
      />
    );
  }

  const outEdge = myNode
    ? edges.find((e) => e.fromNum === myNode.num && e.toNum === node.num)
    : undefined;
  const inEdge = myNode
    ? edges.find((e) => e.fromNum === node.num && e.toNum === myNode.num)
    : undefined;
  const isGeigerPinned = geigerTargetNum === node.num;

  return (
    <dialog
      ref={dialogRef}
      className="native-dialog drawer-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={onClose}
    >
      <div className="dialog-inner">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <h2 id={titleId} style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.12rem' }}>
                {node.longName}
              </h2>
              <span className="badge badge-accent">{node.shortName}</span>
            </div>
            <div className="node-id" style={{ marginTop: 3 }}>
              {node.id} · {node.hwModel} · {node.role} · {formatAgo(node.lastHeard)}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => dialogRef.current?.close()}
            aria-label={locale === 'es' ? 'Cerrar ficha de nodo' : 'Close node inspector'}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        {/* Quick Tactical Actions */}
        {!node.isMyNode && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!canAct || isTracing}
              onClick={() => onTraceRoute(node)}
            >
              <Route size={13} aria-hidden="true" />
              {isTracing
                ? locale === 'es'
                  ? 'Trazando...'
                  : 'Tracing...'
                : 'Traceroute'}
            </button>

            <button
              type="button"
              className={`btn btn-sm ${isGeigerPinned ? 'btn-cyan' : ''}`}
              onClick={() => onPinGeiger(node)}
            >
              <Volume2 size={13} aria-hidden="true" />
              {isGeigerPinned
                ? locale === 'es'
                  ? 'Geiger Activo'
                  : 'Geiger Locked'
                : locale === 'es'
                  ? 'Apuntar con Geiger'
                  : 'Aim via Geiger'}
            </button>

            {node.latitude !== undefined && myNode?.latitude !== undefined && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  onOpenFresnel(node);
                  dialogRef.current?.close();
                }}
              >
                <Crosshair size={13} aria-hidden="true" />
                {locale === 'es' ? 'Estudio Fresnel LOS' : 'Fresnel LOS'}
              </button>
            )}

            <button
              type="button"
              className="btn btn-sm"
              disabled={!canAct}
              onClick={() => {
                onOpenDm(node);
                dialogRef.current?.close();
              }}
            >
              <MessageSquare size={13} aria-hidden="true" />
              DM / Ping
            </button>

            <button
              type="button"
              className="btn btn-sm"
              disabled={!canAct}
              onClick={() => onRequestPosition(node)}
            >
              <MapPin size={13} aria-hidden="true" />
              {locale === 'es' ? 'Pedir GPS' : 'Req GPS'}
            </button>

            <button
              type="button"
              className="btn btn-danger btn-sm"
              title={locale === 'es' ? 'Quitar nodo del historial local' : 'Remove node from local history'}
              onClick={() => {
                onDeleteNode(node.num);
                dialogRef.current?.close();
              }}
            >
              <Trash2 size={13} aria-hidden="true" />
              {locale === 'es' ? 'Quitar' : 'Remove'}
            </button>
          </div>
        )}

        {/* Bidirectional Link Symmetry Card */}
        {!node.isMyNode && (outEdge || inEdge) && (
          <div className="trace-card">
            <strong style={{ fontSize: '0.78rem' }}>
              <Radio size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} aria-hidden="true" />
              {locale === 'es' ? 'Simetría de Enlace Directo' : 'Direct Link Symmetry'}
            </strong>
            <div className="kv-grid">
              <span className="kv-key">{locale === 'es' ? 'Ellos → Vos (RX):' : 'Peer → You (RX):'}</span>
              <span className="kv-val">
                {inEdge?.snr !== undefined
                  ? `${inEdge.snr.toFixed(2)} dB`
                  : node.snr !== undefined
                    ? `${node.snr.toFixed(2)} dB`
                    : '—'}
              </span>
              <span className="kv-key">{locale === 'es' ? 'Vos → Ellos (TX):' : 'You → Peer (TX):'}</span>
              <span className="kv-val">
                {outEdge?.snr !== undefined
                  ? `${outEdge.snr.toFixed(2)} dB`
                  : locale === 'es'
                    ? 'Corré Traceroute para medir'
                    : 'Run Traceroute to measure'}
              </span>
            </div>
          </div>
        )}

        {/* Historical Telemetry Sparklines */}
        <div className="fresnel-metrics">
          <Sparkline
            label="SNR"
            unit=" dB"
            points={node.snrHistory}
            stroke="var(--rf-good)"
          />
          <Sparkline
            label="RSSI"
            unit=" dBm"
            points={node.rssiHistory}
            stroke="var(--accent-cyan)"
          />
          <Sparkline
            label={locale === 'es' ? 'Batería' : 'Battery'}
            unit="%"
            points={node.batteryHistory}
            stroke="var(--accent-primary)"
          />
          <Sparkline
            label="Channel Util"
            unit="%"
            points={node.chUtilHistory}
            stroke="var(--rf-mid)"
          />
        </div>

        {/* Detailed Metadata Table */}
        <div className="trace-card">
          <strong style={{ fontSize: '0.78rem' }}>
            {locale === 'es' ? 'Telemetría & Metadatos RF' : 'RF Telemetry & Metadata'}
          </strong>
          <div className="kv-grid">
            <span className="kv-key">{locale === 'es' ? 'Saltos:' : 'Hops Away:'}</span>
            <span className="kv-val">{node.hopsAway ?? '—'}</span>

            <span className="kv-key">{locale === 'es' ? 'Último Relay:' : 'Last Relay Byte:'}</span>
            <span className="kv-val">{node.lastRelayHex ?? '—'}</span>

            <span className="kv-key">{locale === 'es' ? 'Paquetes / Aire:' : 'Packets / Airtime:'}</span>
            <span className="kv-val">
              {node.packetCount} pkts · {(node.airtimeMsTotal / 1000).toFixed(2)}s
            </span>

            <span className="kv-key">{locale === 'es' ? 'Voltaje / AirTx:' : 'Voltage / AirUtilTx:'}</span>
            <span className="kv-val">
              {node.voltage ? `${node.voltage.toFixed(2)}V` : '—'} ·{' '}
              {node.airUtilTx !== undefined ? `${node.airUtilTx.toFixed(2)}%` : '—'}
            </span>

            <span className="kv-key">GPS:</span>
            <span className="kv-val">
              {node.latitude !== undefined && node.longitude !== undefined
                ? `${node.latitude.toFixed(5)}, ${node.longitude.toFixed(5)}${node.altitude ? ` (${node.altitude}m)` : ''}`
                : locale === 'es'
                  ? 'Sin posición reportada'
                  : 'No position reported'}
            </span>

            {(node.temperature !== undefined || node.barometricPressure !== undefined) && (
              <>
                <span className="kv-key">{locale === 'es' ? 'Ambiente:' : 'Environment:'}</span>
                <span className="kv-val">
                  {node.temperature !== undefined ? `${node.temperature.toFixed(1)}°C ` : ''}
                  {node.relativeHumidity !== undefined ? `· ${node.relativeHumidity.toFixed(0)}% RH ` : ''}
                  {node.barometricPressure !== undefined
                    ? `· ${node.barometricPressure.toFixed(1)} hPa`
                    : ''}
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
