import { useMemo, useState } from 'react';
import { Flame, Pause, Play } from 'lucide-react';
import { useI18n } from '../i18n';
import type { CapturedPacket, MeshNode } from '../types';

interface PacketStreamProps {
  packets: CapturedPacket[];
  nodes: MeshNode[];
  onSelectNodeNum?: (num: number) => void;
}

export function PacketStream({ packets, nodes, onSelectNodeNum }: PacketStreamProps) {
  const { t, locale } = useI18n();
  const [portFilter, setPortFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [paused, setPaused] = useState(false);
  const [frozenPackets, setFrozenPackets] = useState<CapturedPacket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const sourceList = paused ? frozenPackets : packets;

  const portTypes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of sourceList) {
      counts.set(p.portName, (counts.get(p.portName) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [sourceList]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sourceList.filter((p) => {
      if (portFilter !== 'ALL' && p.portName !== portFilter) return false;
      if (!q) return true;
      return (
        p.fromName.toLowerCase().includes(q) ||
        p.fromId.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.portName.toLowerCase().includes(q)
      );
    });
  }, [sourceList, portFilter, query]);

  const topAirtimeHogs = useMemo(() => {
    return [...nodes]
      .filter((n) => n.airtimeMsTotal > 0)
      .sort((a, b) => b.airtimeMsTotal - a.airtimeMsTotal)
      .slice(0, 5);
  }, [nodes]);

  const selectedPacket = useMemo(
    () => visible.find((p) => p.id === selectedId) ?? visible[0] ?? null,
    [visible, selectedId]
  );

  const togglePause = () => {
    if (!paused) {
      setFrozenPackets(packets);
      setPaused(true);
    } else {
      setPaused(false);
    }
  };

  return (
    <div className="panel-card">
      {/* Top Airtime Hogs Strip */}
      {topAirtimeHogs.length > 0 && (
        <div
          className="status-bar"
          style={{ background: 'var(--bg-inset)' }}
        >
          <div className="status-left">
            <Flame size={14} color="var(--rf-mid)" aria-hidden="true" />
            <strong style={{ fontSize: '0.77rem' }}>{t('airtimeHogsTitle')}:</strong>
          </div>
          <div className="status-specs">
            {topAirtimeHogs.map((n) => (
              <button
                key={n.num}
                type="button"
                className="filter-pill"
                onClick={() => onSelectNodeNum?.(n.num)}
              >
                <span className="mono">{n.shortName}</span>
                <span className="mono" style={{ color: 'var(--rf-mid)' }}>
                  {(n.airtimeMsTotal / 1000).toFixed(2)}s
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="toolbar">
        <div className="toolbar-group">
          <label htmlFor="wireshark-filter" className="visually-hidden">
            {t('searchPlaceholder')}
          </label>
          <input
            id="wireshark-filter"
            type="search"
            className="input"
            placeholder={
              locale === 'es'
                ? 'Buscar paquete o !id...'
                : 'Filter frame or !id...'
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          <button
            type="button"
            className={`btn btn-sm ${paused ? 'btn-cyan' : ''}`}
            aria-pressed={paused}
            onClick={togglePause}
          >
            {paused ? <Play size={13} aria-hidden="true" /> : <Pause size={13} aria-hidden="true" />}
            {paused ? t('resumeStream') : t('pauseStream')}
          </button>

          <button
            type="button"
            className={`filter-pill ${portFilter === 'ALL' ? 'active' : ''}`}
            aria-pressed={portFilter === 'ALL'}
            onClick={() => setPortFilter('ALL')}
          >
            {t('filterAll')} ({sourceList.length})
          </button>
          {portTypes.map(([port, count]) => (
            <button
              key={port}
              type="button"
              className={`filter-pill ${portFilter === port ? 'active' : ''}`}
              aria-pressed={portFilter === port}
              onClick={() => setPortFilter(port)}
            >
              {port} ({count})
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="empty-state" role="status">
          {locale === 'es'
            ? 'Esperando tramas LoRa en el aire... (Telemetría, Posición, NodeInfo, Routing ACK y Traceroutes se decodifican en vivo).'
            : 'Listening for LoRa frames over the air... (Telemetry, Position, NodeInfo, Routing ACK, and Traceroute frames decode automatically).'}
        </div>
      ) : (
        <div className="wireshark-grid">
          <div className="packet-list" role="listbox" aria-label="Captured LoRa frames">
            {visible.map((pkt) => {
              const isSel = selectedPacket?.id === pkt.id;
              return (
                <button
                  key={pkt.id}
                  type="button"
                  role="option"
                  aria-selected={isSel}
                  className={`packet-row ${isSel ? 'selected' : ''}`}
                  onClick={() => setSelectedId(pkt.id)}
                >
                  <span className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                    {new Date(pkt.timestamp).toLocaleTimeString()}
                  </span>
                  <span
                    className={`badge ${
                      pkt.portName === 'TRACEROUTE' || pkt.portName === 'ROUTING'
                        ? 'badge-cyan'
                        : pkt.portName === 'TELEMETRY'
                          ? 'badge-good'
                          : pkt.portName === 'POSITION'
                            ? 'badge-mid'
                            : pkt.portName === 'ENCRYPTED'
                              ? 'badge-bad'
                              : ''
                    }`}
                  >
                    {pkt.portName}
                  </span>
                  <div>
                    <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {pkt.fromName}
                    </div>
                    <div className="node-id">
                      {pkt.fromId} → {pkt.toId}
                    </div>
                  </div>
                  <div
                    className="mono"
                    style={{
                      fontSize: '0.75rem',
                      color: 'var(--text-secondary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {pkt.summary}
                  </div>
                  <div style={{ display: 'flex', gap: '0.28rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                    {pkt.airtimeMs > 0 && <span className="badge">{pkt.airtimeMs}ms</span>}
                    {pkt.hops !== undefined && <span className="badge">{pkt.hops}h</span>}
                    {pkt.snr !== undefined && <span className="badge">{pkt.snr.toFixed(1)}dB</span>}
                    {pkt.duplicateCount > 1 && (
                      <span className="badge badge-mid">×{pkt.duplicateCount}</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Deep Protobuf & SX1262 Frame Inspector */}
          <aside className="inspector-pane" aria-label={t('packetInspectorTitle')}>
            <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.94rem' }}>
              {t('packetInspectorTitle')}
            </h2>

            {!selectedPacket ? (
              <p className="node-id">{t('selectPacketHint')}</p>
            ) : (
              <>
                <div className="kv-grid">
                  <span className="kv-key">Packet ID:</span>
                  <span className="kv-val">0x{(selectedPacket.packetId >>> 0).toString(16)}</span>

                  <span className="kv-key">PortNum:</span>
                  <span className="kv-val">
                    {selectedPacket.portName} ({selectedPacket.portNum})
                  </span>

                  <span className="kv-key">From → To:</span>
                  <span className="kv-val">
                    {selectedPacket.fromName} ({selectedPacket.fromId}) → {selectedPacket.toId}
                  </span>

                  <span className="kv-key">SX1262 Airtime:</span>
                  <span className="kv-val">
                    {selectedPacket.airtimeMs} ms ({selectedPacket.byteLength}B payload + 16B hdr)
                  </span>

                  <span className="kv-key">Hop Budget:</span>
                  <span className="kv-val">
                    {selectedPacket.hops !== undefined
                      ? `${selectedPacket.hops} hops consumed (start ${selectedPacket.hopStart ?? '?'} → limit ${selectedPacket.hopLimit ?? '?'})`
                      : 'Local / N/A'}
                  </span>

                  <span className="kv-key">Relay Byte / Ch:</span>
                  <span className="kv-val">
                    {selectedPacket.relayNodeHex ?? 'direct'} · Ch {selectedPacket.channel}
                    {selectedPacket.viaMqtt ? ' · via MQTT' : ''}
                    {selectedPacket.wantAck ? ' · wantAck' : ''}
                  </span>

                  <span className="kv-key">RF Signal:</span>
                  <span className="kv-val">
                    SNR {selectedPacket.snr !== undefined ? `${selectedPacket.snr} dB` : '—'} · RSSI{' '}
                    {selectedPacket.rssi !== undefined ? `${selectedPacket.rssi} dBm` : '—'}
                  </span>
                </div>

                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.55rem' }}>
                  <strong style={{ fontSize: '0.76rem', display: 'block', marginBottom: 6 }}>
                    {locale === 'es' ? 'Campos Protobuf Decodificados' : 'Decoded Protobuf Fields'}
                  </strong>
                  <div className="kv-grid">
                    {Object.entries(selectedPacket.decodedFields).map(([k, v]) => (
                      <div key={k} style={{ display: 'contents' }}>
                        <span className="kv-key">{k}:</span>
                        <span className="kv-val">{String(v)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {selectedPacket.rawHex && (
                  <div>
                    <strong style={{ fontSize: '0.76rem', display: 'block', marginBottom: 5 }}>
                      Raw Payload (Hex)
                    </strong>
                    <div className="hex-dump">{selectedPacket.rawHex}</div>
                  </div>
                )}
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
