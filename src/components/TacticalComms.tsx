import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCheck,
  Clock,
  Download,
  Hash,
  MapPin,
  MessageSquare,
  Radio,
  Send,
  User,
  Users,
  Zap,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { downloadFile } from '../storage';
import type { ChannelInfo, ChatMessage, MeshNode, MeshWaypoint } from '../types';

interface TacticalCommsProps {
  messages: ChatMessage[];
  waypoints: MeshWaypoint[];
  nodes: MeshNode[];
  channels: ChannelInfo[];
  myNode?: MeshNode;
  canAct: boolean;
  selectedDmTargetNum: number | null;
  autoGroupReceipt: boolean;
  onToggleAutoGroupReceipt: () => void;
  onChangeDmTarget: (num: number | null) => void;
  onSilentPingNode: (node: MeshNode) => void;
  onSendMessage: (text: string, dest: number | 'broadcast', channel: number) => Promise<void>;
  onSendMultiDmGroup: (text: string, targetNums: number[], channel: number) => Promise<void>;
  onSendWaypoint: (name: string, desc: string, lat: number, lon: number) => Promise<void>;
}

export function TacticalComms({
  messages,
  waypoints,
  nodes,
  channels,
  myNode,
  canAct,
  selectedDmTargetNum,
  autoGroupReceipt,
  onToggleAutoGroupReceipt,
  onChangeDmTarget,
  onSilentPingNode,
  onSendMessage,
  onSendMultiDmGroup,
  onSendWaypoint,
}: TacticalCommsProps) {
  const { t, locale, formatAgo } = useI18n();
  const isEs = locale === 'es';
  const [subView, setSubView] = useState<'chat' | 'waypoints'>('chat');
  const [channelIdx, setChannelIdx] = useState(0);
  const [groupMode, setGroupMode] = useState(false);
  const [ackGroupNums, setAckGroupNums] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem('meshradar-ack-group');
      return raw ? (JSON.parse(raw) as number[]) : [];
    } catch {
      return [];
    }
  });
  const [peerSearch, setPeerSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [wpName, setWpName] = useState('');
  const [wpDesc, setWpDesc] = useState('');
  const [wpLat, setWpLat] = useState('');
  const [wpLon, setWpLon] = useState('');
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  // If user jumped here to DM a node from Radar/Topology, always switch to Chat subview
  useEffect(() => {
    if (selectedDmTargetNum !== null) {
      setSubView('chat');
      setGroupMode(false);
    }
  }, [selectedDmTargetNum]);

  const toggleGroupMember = (num: number) => {
    setAckGroupNums((prev) => {
      const exists = prev.includes(num);
      const next = exists ? prev.filter((x) => x !== num) : [...prev, num].slice(0, 8);
      try {
        localStorage.setItem('meshradar-ack-group', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    if (myNode?.latitude !== undefined && !wpLat) {
      setWpLat(myNode.latitude.toFixed(5));
      setWpLon((myNode.longitude ?? 0).toFixed(5));
    }
  }, [myNode, wpLat]);

  const byteLen = useMemo(() => new TextEncoder().encode(draft).byteLength, [draft]);
  const availableChannels: ChannelInfo[] =
    channels.length > 0
      ? channels
      : [{ index: 0, name: 'Primary (Ch 0)', role: 'PRIMARY', pskConfigured: true }];

  const dmCountByNode = useMemo(() => {
    const map = new Map<number, number>();
    for (const m of messages) {
      if (m.toNum === 0xffffffff) continue;
      const peer = m.isOutgoing ? m.toNum : m.fromNum;
      map.set(peer, (map.get(peer) ?? 0) + 1);
    }
    return map;
  }, [messages]);

  const chCountByIdx = useMemo(() => {
    const map = new Map<number, number>();
    for (const m of messages) {
      if (m.toNum === 0xffffffff) {
        map.set(m.channel, (map.get(m.channel) ?? 0) + 1);
      }
    }
    return map;
  }, [messages]);

  const peerNodes = useMemo(() => {
    const q = peerSearch.trim().toLowerCase();
    return nodes
      .filter((n) => !n.isMyNode)
      .filter((n) => {
        if (!q) return true;
        return (
          n.longName.toLowerCase().includes(q) ||
          n.shortName.toLowerCase().includes(q) ||
          n.id.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.num === selectedDmTargetNum) return -1;
        if (b.num === selectedDmTargetNum) return 1;
        const aHasDm = (dmCountByNode.get(a.num) ?? 0) > 0 ? 1 : 0;
        const bHasDm = (dmCountByNode.get(b.num) ?? 0) > 0 ? 1 : 0;
        if (aHasDm !== bHasDm) return bHasDm - aHasDm;
        return b.lastHeard - a.lastHeard;
      });
  }, [nodes, peerSearch, selectedDmTargetNum, dmCountByNode]);

  const activePeer = useMemo(
    () => (selectedDmTargetNum !== null ? nodes.find((n) => n.num === selectedDmTargetNum) : undefined),
    [nodes, selectedDmTargetNum]
  );

  const activeChannel =
    availableChannels.find((c) => c.index === channelIdx) ?? availableChannels[0];

  const visibleMessages = useMemo(() => {
    if (groupMode) {
      return messages.filter((m) => m.toNum === -2);
    }
    if (selectedDmTargetNum !== null) {
      return messages.filter(
        (m) =>
          m.toNum !== 0xffffffff &&
          m.toNum !== -2 &&
          (m.fromNum === selectedDmTargetNum || m.toNum === selectedDmTargetNum)
      );
    }
    return messages.filter((m) => m.toNum === 0xffffffff && m.channel === channelIdx);
  }, [messages, selectedDmTargetNum, channelIdx, groupMode]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [visibleMessages.length, selectedDmTargetNum, channelIdx, groupMode]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || byteLen > 200) return;
    const textToSend = draft;
    setDraft('');
    if (groupMode) {
      await onSendMultiDmGroup(textToSend, ackGroupNums, channelIdx);
      return;
    }
    const target = selectedDmTargetNum !== null ? selectedDmTargetNum : 'broadcast';
    await onSendMessage(textToSend, target, channelIdx);
  };

  const handleQuickPing = async () => {
    const ts = new Date().toLocaleTimeString();
    if (groupMode) {
      await onSendMultiDmGroup(`PING ${ts}`, ackGroupNums, channelIdx);
      return;
    }
    const target = selectedDmTargetNum !== null ? selectedDmTargetNum : 'broadcast';
    await onSendMessage(`PING ${ts}`, target, channelIdx);
  };

  const handleWaypointSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const lat = Number(wpLat);
    const lon = Number(wpLon);
    if (!wpName.trim() || Number.isNaN(lat) || Number.isNaN(lon)) return;
    await onSendWaypoint(wpName.trim(), wpDesc.trim(), lat, lon);
    setWpName('');
    setWpDesc('');
  };

  const renderAckBadge = (msg: ChatMessage) => {
    if (!msg.isOutgoing) return null;
    if (msg.ackState === 'sending') {
      return (
        <span className="badge badge-mid">
          <Clock size={11} aria-hidden="true" />
          {t('ackSending')}
        </span>
      );
    }
    if (msg.ackState === 'ack_direct') {
      return (
        <span className="badge badge-good">
          <CheckCheck size={11} aria-hidden="true" />
          {t('ackDirect')}
          {msg.rttMs ? ` · ${(msg.rttMs / 1000).toFixed(1)}s` : ''}
        </span>
      );
    }
    if (msg.ackState === 'ack_implicit') {
      return (
        <span className="badge badge-cyan">
          <CheckCheck size={11} aria-hidden="true" />
          {t('ackImplicit')}
          {msg.rttMs ? ` · ${(msg.rttMs / 1000).toFixed(1)}s` : ''}
        </span>
      );
    }
    return (
      <span className="badge badge-bad">
        <AlertCircle size={11} aria-hidden="true" />
        {t('ackFailed')}
        {msg.errorReason ? `: ${msg.errorReason}` : ''}
      </span>
    );
  };

  const handleExportChatLog = () => {
    const lines = messages.map((m) => {
      const ts = new Date(m.timestamp).toISOString();
      const dest =
        m.toNum === 0xffffffff
          ? `CH#${m.channel}`
          : m.toNum === -2
            ? 'MULTI-DM-GROUP'
            : `DM:${m.toNum}`;
      const ack = m.isOutgoing ? ` [${m.ackState}${m.errorReason ? ':' + m.errorReason : ''}]` : '';
      const rf = m.snr !== undefined ? ` (SNR ${m.snr}dB, ${m.hops ?? '?'}h)` : '';
      return `[${ts}] ${dest} <${m.fromName}> ${m.text}${ack}${rf}`;
    });
    downloadFile(
      `meshradar-chat-log-${Date.now()}.txt`,
      lines.join('\n') || '# Empty chat log\n',
      'text/plain'
    );
  };

  return (
    <div className="panel-card">
      {/* Top Sub-Mode Switch: Chat vs Waypoints */}
      <div className="toolbar">
        <div className="toolbar-group">
          <button
            type="button"
            className={`filter-pill ${subView === 'chat' ? 'active' : ''}`}
            onClick={() => setSubView('chat')}
          >
            <MessageSquare size={12} aria-hidden="true" />
            {isEs ? 'Chat & Mensajes Directos' : 'Chat & Direct Messages'} ({messages.length})
          </button>
          <button
            type="button"
            className={`filter-pill ${subView === 'waypoints' ? 'active' : ''}`}
            onClick={() => setSubView('waypoints')}
          >
            <MapPin size={12} aria-hidden="true" />
            {t('waypointsTitle')} ({waypoints.length})
          </button>
        </div>
        <div className="toolbar-group">
          <button
            type="button"
            className={`filter-pill ${autoGroupReceipt ? 'active' : ''}`}
            aria-pressed={autoGroupReceipt}
            title={
              isEs
                ? 'Nivel 3 (Opcional): responde automáticamente un ✓ de 3 bytes con delay aleatorio (3-9s) al recibir mensajes de canal para confirmar lectura a otros usuarios MeshRadar (solo si ChUtil < 25%).'
                : 'Level 3 (Optional): automatically sends a 3-byte ✓ reply with 3-9s jitter on incoming channel messages so MeshRadar senders see who received it (only when ChUtil < 25%).'
            }
            onClick={onToggleAutoGroupReceipt}
          >
            <CheckCheck size={12} aria-hidden="true" />
            {isEs
              ? `Auto-recibo ✓ en grupo: ${autoGroupReceipt ? 'ON' : 'OFF'}`
              : `Group Auto-Receipt ✓: ${autoGroupReceipt ? 'ON' : 'OFF'}`}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={messages.length === 0}
            title={isEs ? 'Descargar historial de mensajes (.txt)' : 'Download message log (.txt)'}
            onClick={handleExportChatLog}
          >
            <Download size={12} aria-hidden="true" />
            {isEs ? 'Log .txt' : 'Log .txt'}
          </button>
          <span className="node-id">
            {canAct
              ? isEs
                ? 'Radio lista'
                : 'Radio ready'
              : isEs
                ? 'Solo lectura'
                : 'Read-only'}
          </span>
        </div>
      </div>

      {subView === 'chat' ? (
        <div className="comms-messenger-grid">
          {/* Left Sidebar: Channels + Direct Message Peers */}
          <aside className="comms-sidebar" aria-label="Chat destinations">
            <div className="manual-label">{isEs ? 'CANALES (BROADCAST)' : 'CHANNELS (BROADCAST)'}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
              {availableChannels.map((c) => {
                const isSelected = !groupMode && selectedDmTargetNum === null && channelIdx === c.index;
                const cnt = chCountByIdx.get(c.index) ?? 0;
                return (
                  <button
                    key={`ch-${c.index}`}
                    type="button"
                    className={`comms-thread-btn ${isSelected ? 'active' : ''}`}
                    onClick={() => {
                      setGroupMode(false);
                      onChangeDmTarget(null);
                      setChannelIdx(c.index);
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                      <Hash size={13} color="var(--accent-primary)" aria-hidden="true" />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {c.index} · {c.name}
                      </span>
                    </span>
                    {cnt > 0 && <span className="badge">{cnt}</span>}
                  </button>
                );
              })}

              {/* Level 2: Multi-DM Real-ACK Group */}
              <button
                type="button"
                className={`comms-thread-btn ${groupMode ? 'active' : ''}`}
                onClick={() => {
                  setGroupMode(true);
                  onChangeDmTarget(null);
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  <Users size={13} color="var(--accent-cyan)" aria-hidden="true" />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {isEs ? 'Grupo ACK (Multi-DM)' : 'ACK Group (Multi-DM)'}
                  </span>
                </span>
                <span className="badge badge-cyan">{ackGroupNums.length}</span>
              </button>
            </div>

            <div className="manual-label" style={{ marginTop: '0.45rem' }}>
              {isEs ? 'MENSAJES DIRECTOS (DM)' : 'DIRECT MESSAGES (DM)'}
            </div>
            <input
              type="search"
              className="input"
              style={{ width: '100%', minWidth: 0 }}
              placeholder={isEs ? 'Buscar nodo para DM...' : 'Search node for DM...'}
              value={peerSearch}
              onChange={(e) => setPeerSearch(e.target.value)}
            />
            <div className="comms-peer-list">
              {peerNodes.slice(0, 40).map((n) => {
                const isSelected = !groupMode && selectedDmTargetNum === n.num;
                const inGroup = ackGroupNums.includes(n.num);
                const cnt = dmCountByNode.get(n.num) ?? 0;
                return (
                  <div key={`dm-${n.num}`} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    {groupMode && (
                      <input
                        type="checkbox"
                        checked={inGroup}
                        onChange={() => toggleGroupMember(n.num)}
                        aria-label={`Include ${n.longName} in ACK Group`}
                      />
                    )}
                    <button
                      type="button"
                      className={`comms-thread-btn ${isSelected ? 'active' : ''}`}
                      onClick={() => {
                        if (groupMode) toggleGroupMember(n.num);
                        else onChangeDmTarget(n.num);
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', minWidth: 0 }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            maxWidth: '100%',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          <User size={11} color="var(--accent-cyan)" aria-hidden="true" />
                          {n.longName}
                        </span>
                        <span className="node-id" style={{ fontSize: '0.67rem' }}>
                          {n.id} · {n.hopsAway !== undefined ? `${n.hopsAway}h` : '?'}
                          {n.snr !== undefined ? ` · ${n.snr.toFixed(1)}dB` : ''}
                        </span>
                      </div>
                      {cnt > 0 && <span className="badge badge-cyan">{cnt}</span>}
                    </button>
                  </div>
                );
              })}
              {peerNodes.length === 0 && (
                <div className="node-id" style={{ padding: '0.5rem 0.2rem' }}>
                  {isEs ? 'Sin nodos disponibles todavía.' : 'No peers available yet.'}
                </div>
              )}
            </div>
          </aside>

          {/* Right Pane: Active Conversation */}
          <div className="comms-chat-pane">
            <div className="comms-chat-header">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                  {groupMode ? (
                    <>
                      <span className="badge badge-cyan">MULTI-DM ACK</span>
                      <strong style={{ fontSize: '0.95rem' }}>
                        {isEs
                          ? `Grupo con Confirmación Real (${ackGroupNums.length} nodos)`
                          : `Verified ACK Group (${ackGroupNums.length} nodes)`}
                      </strong>
                      <span className="node-id">
                        {isEs
                          ? 'Tildá hasta 8 nodos a la izquierda · confirma entrega real por nodo (firmware stock)'
                          : 'Check up to 8 peers on the left · verifies real per-node firmware ACK'}
                      </span>
                    </>
                  ) : activePeer ? (
                    <>
                      <span className="badge badge-cyan">DM</span>
                      <strong style={{ fontSize: '0.95rem' }}>{activePeer.longName}</strong>
                      <span className="node-id">{activePeer.id}</span>
                      {activePeer.hopsAway !== undefined && (
                        <span className="badge">{activePeer.hopsAway}-HOP</span>
                      )}
                      {activePeer.snr !== undefined && (
                        <span className="badge">SNR {activePeer.snr.toFixed(1)} dB</span>
                      )}
                    </>
                  ) : (
                    <>
                      <span className="badge badge-accent">#{activeChannel.index}</span>
                      <strong style={{ fontSize: '0.95rem' }}>{activeChannel.name}</strong>
                      <span className="node-id">BROADCAST · {activeChannel.role}</span>
                    </>
                  )}
                </div>
              </div>

              <div className="toolbar-group">
                {activePeer && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={!canAct}
                    onClick={() => onSilentPingNode(activePeer)}
                  >
                    <Zap size={12} aria-hidden="true" />
                    {t('silentPingBtn')}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-cyan btn-sm"
                  disabled={!canAct}
                  onClick={() => void handleQuickPing()}
                >
                  <Zap size={12} aria-hidden="true" />
                  {t('quickPingBtn')}
                </button>
              </div>
            </div>

            <div className="chat-feed" style={{ minHeight: 360, maxHeight: 460 }} role="log" aria-live="polite">
              {visibleMessages.length === 0 ? (
                <div className="empty-state">
                  {activePeer
                    ? isEs
                      ? `Sin mensajes directos con ${activePeer.longName} todavía. Escribí abajo o tocá "Enviar Ping RF" para probar llegada directa.`
                      : `No direct messages with ${activePeer.longName} yet. Type below or click "Send RF Ping" to test delivery.`
                    : isEs
                      ? `Sin mensajes en #${activeChannel.index} ${activeChannel.name} todavía.`
                      : `No messages in #${activeChannel.index} ${activeChannel.name} yet.`}
                </div>
              ) : (
                visibleMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`chat-bubble ${msg.isOutgoing ? 'outgoing' : ''}`}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                      <strong style={{ fontSize: '0.76rem' }}>{msg.fromName}</strong>
                      <span className="node-id">
                        {new Date(msg.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <div style={{ wordBreak: 'break-word' }}>{msg.text}</div>
                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', alignItems: 'center' }}>
                      {renderAckBadge(msg)}
                      {/* Level 1: Passive RF Relay Echoes overheard on the air (0% extra traffic) */}
                      {msg.isOutgoing && (msg.relayEchoCount ?? 0) > 0 && (
                        <span className="badge badge-accent" title={isEs ? 'Rebotes reales escuchados en el aire sin emitir tráfico extra' : 'Overheard RF retransmissions (0 extra traffic)'}>
                          <Radio size={10} aria-hidden="true" />
                          {isEs ? `Rebotes RF: ${msg.relayEchoCount}` : `RF Echoes: ${msg.relayEchoCount}`}
                          {msg.relayHexes && msg.relayHexes.length > 0 ? ` (${msg.relayHexes.join(', ')})` : ''}
                        </span>
                      )}
                      {!msg.isOutgoing && msg.snr !== undefined && (
                        <span className="badge">SNR {msg.snr} dB</span>
                      )}
                      {!msg.isOutgoing && msg.hops !== undefined && (
                        <span className="badge">{msg.hops} hops</span>
                      )}
                    </div>

                    {/* Level 2 (Multi-DM per-node ACK) & Level 3 (✓ Channel Receipts) */}
                    {msg.confirmedBy && msg.confirmedBy.length > 0 && (
                      <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap', marginTop: 3 }}>
                        <span className="node-id" style={{ alignSelf: 'center' }}>
                          {isEs
                            ? `Recibieron ${msg.confirmedBy.filter((r) => r.status === 'ack').length}/${msg.confirmedBy.length}:`
                            : `Received ${msg.confirmedBy.filter((r) => r.status === 'ack').length}/${msg.confirmedBy.length}:`}
                        </span>
                        {msg.confirmedBy.map((r) => (
                          <span
                            key={r.num}
                            className={`badge ${
                              r.status === 'ack'
                                ? 'badge-good'
                                : r.status === 'pending'
                                  ? 'badge-mid'
                                  : 'badge-bad'
                            }`}
                          >
                            {r.status === 'ack' ? '✓' : r.status === 'pending' ? '⏳' : '✗'} {r.name}
                            {r.status === 'ack' && r.rttMs ? ` (${(r.rttMs / 1000).toFixed(1)}s)` : ''}
                            {r.status === 'failed' && r.error ? ` · ${r.error}` : ''}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
              <div ref={feedEndRef} />
            </div>

            <form
              onSubmit={(e) => void handleSubmit(e)}
              style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}
            >
              <label htmlFor="chat-draft-input" className="visually-hidden">
                {t('sendPlaceholder')}
              </label>
              <input
                id="chat-draft-input"
                type="text"
                className="input"
                style={{ flex: 1 }}
                placeholder={
                  activePeer
                    ? isEs
                      ? `Mensaje directo para ${activePeer.longName}...`
                      : `Direct message to ${activePeer.longName}...`
                    : t('sendPlaceholder')
                }
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                disabled={!canAct}
              />
              <span className="spec-chip">{byteLen}/200B</span>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!canAct || !draft.trim() || byteLen > 200 || (groupMode && ackGroupNums.length === 0)}
              >
                <Send size={14} aria-hidden="true" />
                {t('sendBtn')}
              </button>
            </form>
          </div>
        </div>
      ) : (
        /* Dedicated Waypoints Sub-View */
        <div className="two-col-grid">
          <div className="fresnel-box">
            <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.94rem', display: 'flex', alignItems: 'center', gap: 6 }}>
              <MapPin size={15} color="var(--accent-cyan)" aria-hidden="true" />
              {isEs ? 'Crear y Emitir Waypoint' : 'Create & Broadcast Waypoint'}
            </h3>

            <form onSubmit={(e) => void handleWaypointSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              <div>
                <label htmlFor="wp-name" className="mini-stat-label">
                  {isEs ? 'Nombre del Waypoint' : 'Waypoint Title'}
                </label>
                <input
                  id="wp-name"
                  type="text"
                  className="input"
                  style={{ width: '100%', marginTop: 2 }}
                  maxLength={30}
                  required
                  placeholder="Solar Relay North"
                  value={wpName}
                  onChange={(e) => setWpName(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="wp-desc" className="mini-stat-label">
                  {isEs ? 'Descripción / Notas RF' : 'Description / RF Notes'}
                </label>
                <input
                  id="wp-desc"
                  type="text"
                  className="input"
                  style={{ width: '100%', marginTop: 2 }}
                  maxLength={100}
                  placeholder="18m AGL · clear Fresnel south"
                  value={wpDesc}
                  onChange={(e) => setWpDesc(e.target.value)}
                />
              </div>

              <div className="fresnel-metrics">
                <div>
                  <label htmlFor="wp-lat" className="mini-stat-label">Latitude</label>
                  <input
                    id="wp-lat"
                    type="number"
                    step="any"
                    required
                    className="input"
                    style={{ width: '100%', minWidth: 0, marginTop: 2 }}
                    value={wpLat}
                    onChange={(e) => setWpLat(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="wp-lon" className="mini-stat-label">Longitude</label>
                  <input
                    id="wp-lon"
                    type="number"
                    step="any"
                    required
                    className="input"
                    style={{ width: '100%', minWidth: 0, marginTop: 2 }}
                    value={wpLon}
                    onChange={(e) => setWpLon(e.target.value)}
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-primary" disabled={!canAct}>
                <MapPin size={14} aria-hidden="true" />
                {isEs ? 'Emitir Waypoint a la Malla' : 'Broadcast Waypoint to Mesh'}
              </button>
            </form>
          </div>

          <div className="fresnel-box">
            <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.94rem' }}>
              {isEs ? `Waypoints Recibidos (${waypoints.length})` : `Received Waypoints (${waypoints.length})`}
            </h3>
            <div className="trace-list" style={{ maxHeight: 340 }}>
              {waypoints.length === 0 ? (
                <div className="empty-state">
                  {isEs
                    ? 'Todavía no hay Waypoints. Podés crear uno acá o desde [F2] Mapa RF.'
                    : 'No waypoints yet. Create one here or from [F2] RF Map.'}
                </div>
              ) : (
                waypoints.map((wp) => (
                  <div key={wp.id} className="trace-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <strong>📍 {wp.name}</strong>
                      <span className="node-id">{formatAgo(wp.updatedAt)}</span>
                    </div>
                    {wp.description && (
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {wp.description}
                      </div>
                    )}
                    <div className="node-id">
                      {wp.latitude.toFixed(5)}, {wp.longitude.toFixed(5)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
