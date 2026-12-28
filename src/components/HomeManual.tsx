import { useState, type FormEvent } from 'react';
import {
  Activity,
  ArrowUpRight,
  Bluetooth,
  ChevronDown,
  FlaskConical,
  HelpCircle,
  Map as MapIcon,
  MessageSquare,
  Network,
  Radio,
  ShieldCheck,
  Terminal,
  Upload,
  Usb,
  Wifi,
  Zap,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type { AppTab, LabSubTab, RadioStatus } from '../types';

interface HomeManualProps {
  status: RadioStatus;
  webSerialOk: boolean;
  webBleOk: boolean;
  counts: {
    nodes: number;
    online: number;
    gps: number;
    packets: number;
    edges: number;
    antennaSamples: number;
    messages: number;
  };
  onConnectUsb: () => void;
  onReconnectUsb: () => void;
  onConnectBle: () => void;
  onConnectHttp: (address: string) => void;
  onImportSnapshot: () => void;
  onOpenTab: (tab: AppTab, labSub?: LabSubTab) => void;
}

export function HomeManual({
  status,
  webSerialOk,
  webBleOk,
  counts,
  onConnectUsb,
  onReconnectUsb,
  onConnectBle,
  onConnectHttp,
  onImportSnapshot,
  onOpenTab,
}: HomeManualProps) {
  const { locale } = useI18n();
  const isEs = locale === 'es';
  const [wifiHost, setWifiHost] = useState(() => {
    try {
      return localStorage.getItem('meshradar-last-wifi-host') || 'meshtastic.local';
    } catch {
      return 'meshtastic.local';
    }
  });

  const handleWifiSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = wifiHost.trim();
    if (!clean) return;
    try {
      localStorage.setItem('meshradar-last-wifi-host', clean);
    } catch {}
    onConnectHttp(clean);
  };

  const quickTiles: Array<{
    tab: Exclude<AppTab, 'home'>;
    labSub?: LabSubTab;
    icon: typeof Radio;
    accent: string;
    title: string;
    tagline: string;
    stat: string;
  }> = [
    {
      tab: 'radar',
      icon: Radio,
      accent: 'var(--accent-primary)',
      title: isEs ? 'Radar & Mi Radio' : 'Radar & My Radio',
      tagline: isEs
        ? 'Nodos activos reales, Multi-Ping, métricas PA/LDO y control OLED.'
        : 'Real active peers, Multi-Ping sweep, PA/LDO metrics & OLED control.',
      stat: `${counts.online}/${counts.nodes} ${isEs ? 'activos' : 'active'}`,
    },
    {
      tab: 'map',
      icon: MapIcon,
      accent: 'var(--accent-cyan)',
      title: isEs ? 'Mapa 3D & Fresnel' : '3D Map & Fresnel',
      tagline: isEs
        ? 'Mapa vectorial 3D, perfiles SRTM, simulador de mástil y Walk-Test.'
        : '3D vector map, SRTM terrain profiles, mast simulator & Walk-Test.',
      stat: `${counts.gps} GPS`,
    },
    {
      tab: 'comms',
      icon: MessageSquare,
      accent: 'var(--rf-good)',
      title: isEs ? 'Chat ACK & Waypoints' : 'ACK Chat & Waypoints',
      tagline: isEs
        ? 'Canales y DMs con confirmación real (Directo vs Relay) y RTT.'
        : 'Channels & DMs with real delivery status (Direct vs Relay) & RTT.',
      stat: `${counts.messages} msgs`,
    },
    {
      tab: 'lab',
      labSub: 'topology',
      icon: Network,
      accent: 'var(--accent-cyan)',
      title: isEs ? 'Topología & Troncales' : 'Topology & Trunks',
      tagline: isEs
        ? 'Enlaces RF reales, nodos repetidores troncales y asimetría TX/RX.'
        : 'Real RF graph, top trunk repeaters & TX/RX asymmetry detector.',
      stat: `${counts.edges} ${isEs ? 'enlaces' : 'links'}`,
    },
    {
      tab: 'lab',
      labSub: 'antennalab',
      icon: FlaskConical,
      accent: 'var(--rf-mid)',
      title: isEs ? 'Laboratorio Antenas A/B' : 'Antenna A/B Lab',
      tagline: isEs
        ? 'Medí ganancia real en dB entre dos antenas con tarjeta PNG.'
        : 'Measure true paired dB gain between two antennas + PNG scorecard.',
      stat: `${counts.antennaSamples} rx`,
    },
    {
      tab: 'lab',
      labSub: 'console',
      icon: Terminal,
      accent: 'var(--accent-primary)',
      title: isEs ? 'Wireshark, Terminal & Calc' : 'Wireshark, Terminal & Calc',
      tagline: isEs
        ? 'Paquetes Protobuf SX1262, log de comandos en vivo y calculadora ROE.'
        : 'SX1262 Protobuf sniffer, live command log & SWR/dBm calculator.',
      stat: `${counts.packets} pkts`,
    },
  ];

  return (
    <div className="mc-root">
      {/* Compact Mission Control Hero */}
      <section className="mc-hero">
        <div className="mc-hero-head">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span className={`badge ${status.connected ? 'badge-good' : 'badge-accent'}`}>
                <span className={`status-dot ${status.connected ? 'live' : ''}`} aria-hidden="true" />
                {status.connected
                  ? `${status.myNodeId || 'ONLINE'} · ${status.frequency ?? '---'} MHz`
                  : isEs
                    ? 'ESPERANDO RADIO'
                    : 'READY TO CONNECT'}
              </span>
              <span className="badge">
                <ShieldCheck size={11} aria-hidden="true" />
                {isEs ? '100% Local · Sin Docker · Sin MQTT' : '100% Local · No Docker · No MQTT'}
              </span>
            </div>
            <h1 className="mc-title">
              {isEs ? 'Centro de Mando RF para Meshtastic' : 'Meshtastic RF Mission Control'}
            </h1>
            <p className="mc-subtitle">
              {isEs
                ? 'Conectá tu placa por USB, Bluetooth o Wi-Fi local para diagnosticar tu malla en tiempo real.'
                : 'Connect your radio via USB, Bluetooth, or local Wi-Fi to diagnose your mesh in real time.'}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            {status.connected && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onOpenTab('radar')}
              >
                <Activity size={14} aria-hidden="true" />
                {isEs ? 'Ir al Radar en Vivo' : 'Open Live Radar'}
              </button>
            )}
            <button type="button" className="btn" onClick={onImportSnapshot}>
              <Upload size={14} aria-hidden="true" />
              {isEs ? 'Abrir .meshradar.json' : 'Open .meshradar.json'}
            </button>
          </div>
        </div>

        {/* 3 Clean Transport Connection Cards */}
        <div className="mc-transport-grid">
          {/* USB Serial */}
          <div className="mc-transport-card">
            <div className="mc-transport-head">
              <Usb size={16} color="var(--accent-primary)" aria-hidden="true" />
              <strong>USB Serial</strong>
              <span className="node-id">115200</span>
            </div>
            <p className="mc-transport-desc">
              {isEs
                ? 'Conexión directa por cable (Heltec, RAK, LilyGO). Cerrá client.meshtastic.org antes.'
                : 'Direct cable connection (Heltec, RAK, LilyGO). Close other Meshtastic tabs first.'}
            </p>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: 'auto' }}>
              {status.hasAuthorizedUsb && !status.connected && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={status.connecting}
                  onClick={onReconnectUsb}
                >
                  <Zap size={12} aria-hidden="true" />
                  {isEs ? 'Reconectar rápido' : 'Quick Reconnect'}
                </button>
              )}
              <button
                type="button"
                className={status.hasAuthorizedUsb ? 'btn btn-sm' : 'btn btn-primary btn-sm'}
                disabled={status.connecting || !webSerialOk}
                onClick={onConnectUsb}
              >
                <Usb size={12} aria-hidden="true" />
                {webSerialOk
                  ? isEs
                    ? 'Elegir puerto USB'
                    : 'Select USB Port'
                  : isEs
                    ? 'Requiere Chrome/Edge'
                    : 'Requires Chrome/Edge'}
              </button>
            </div>
          </div>

          {/* Bluetooth BLE */}
          <div className="mc-transport-card">
            <div className="mc-transport-head">
              <Bluetooth size={16} color="var(--accent-cyan)" aria-hidden="true" />
              <strong>Bluetooth (BLE)</strong>
              <span className="node-id">{isEs ? 'Sin cables' : 'Wireless'}</span>
            </div>
            <p className="mc-transport-desc">
              {isEs
                ? 'Ideal para escritorio o salir a caminar con Android Chrome en modo Walk-Test.'
                : 'Great for desk use or field Walk-Testing on Android Chrome.'}
            </p>
            <div style={{ marginTop: 'auto' }}>
              <button
                type="button"
                className="btn btn-cyan btn-sm"
                disabled={status.connecting || !webBleOk}
                onClick={onConnectBle}
              >
                <Bluetooth size={12} aria-hidden="true" />
                {webBleOk
                  ? isEs
                    ? 'Emparejar BLE'
                    : 'Pair Bluetooth'
                  : isEs
                    ? 'No disponible'
                    : 'Unavailable'}
              </button>
            </div>
          </div>

          {/* Wi-Fi / HTTP Local */}
          <form className="mc-transport-card" onSubmit={handleWifiSubmit}>
            <div className="mc-transport-head">
              <Wifi size={16} color="var(--rf-mid)" aria-hidden="true" />
              <strong>Wi-Fi / HTTP Local</strong>
              <span className="node-id">LAN</span>
            </div>
            <p className="mc-transport-desc">
              {isEs
                ? 'Conectate a un nodo en tu terraza por su IP local sin tirar cable USB.'
                : 'Connect to a rooftop node over local Wi-Fi IP without a USB cable.'}
            </p>
            <div style={{ display: 'flex', gap: '0.35rem', marginTop: 'auto' }}>
              <input
                type="text"
                className="input"
                style={{ flex: 1, minWidth: 0, minBlockSize: 30, fontSize: '0.76rem' }}
                placeholder="192.168.1.50"
                value={wifiHost}
                onChange={(e) => setWifiHost(e.target.value)}
                aria-label="Meshtastic Wi-Fi IP or hostname"
              />
              <button
                type="submit"
                className="btn btn-sm"
                disabled={status.connecting || !wifiHost.trim()}
              >
                {isEs ? 'Conectar' : 'Connect'}
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Scannable 6-Tile Quick-Launch Grid */}
      <section className="mc-tile-grid" aria-label="Workspaces">
        {quickTiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <button
              key={`${tile.tab}-${tile.labSub ?? 'main'}`}
              type="button"
              className="mc-tile"
              onClick={() => onOpenTab(tile.tab, tile.labSub)}
            >
              <div className="mc-tile-top">
                <span className="mc-tile-icon" style={{ color: tile.accent }}>
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span className="badge">{tile.stat}</span>
                <ArrowUpRight size={14} className="mc-tile-arrow" aria-hidden="true" />
              </div>
              <div className="mc-tile-title">{tile.title}</div>
              <p className="mc-tile-desc">{tile.tagline}</p>
            </button>
          );
        })}
      </section>

      {/* Collapsible Field Manual Accordion (Zero clutter unless user opens it) */}
      <section className="mc-accordion-wrap">
        <details className="mc-accordion">
          <summary className="mc-accordion-summary">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <HelpCircle size={15} color="var(--accent-primary)" aria-hidden="true" />
              {isEs
                ? 'Guía rápida y preguntas frecuentes RF (clic para desplegar)'
                : 'Quick Field Guide & RF FAQ (click to expand)'}
            </span>
            <ChevronDown size={15} aria-hidden="true" />
          </summary>
          <div className="mc-accordion-body">
            <div>
              <strong>{isEs ? '1. ¿Por qué escucho nodos pero el Ping da MAX_RETRANSMIT?' : '1. Hearing nodes but Ping returns MAX_RETRANSMIT?'}</strong>
              <p>
                {isEs
                  ? 'En LoRa los routers altos llegan fácil hacia adentro (RX), pero tu radio con antena chica desde interior no siempre logra volver (TX). Probá sacar la antena 15 cm del marco metálico, usar Multi-Ping Cercanos o medir dos ubicaciones en Antenas A/B.'
                  : 'High rooftop routers easily reach indoors (RX), while a small indoor antenna may not complete the return trip (TX). Keep the antenna vertical away from metal frames or benchmark placements in Antenna A/B Lab.'}
              </p>
            </div>
            <div>
              <strong>{isEs ? '2. ¿Cómo sé si el OLED de mi Heltec se apaga?' : '2. How do I turn off my Heltec OLED screen?'}</strong>
              <p>
                {isEs
                  ? 'En Radar & Radio tocá "Ajustes" → "Apagar OLED (1s)" o "15s". En Meshtastic, poner 0 segundos significa 10 minutos por defecto.'
                  : 'In Radar & Radio click "Config" → "Sleep OLED (1s)" or "15s". In Meshtastic firmware, 0s defaults to 10 minutes.'}
              </p>
            </div>
            <div>
              <strong>{isEs ? '3. Privacidad y uso local' : '3. Privacy & Local Execution'}</strong>
              <p>
                {isEs
                  ? 'Todo se guarda localmente en IndexedDB. Al exportar un .meshradar.json, dejá activo "Difuminar mi GPS (~300m)" para no compartir tu dirección exacta.'
                  : 'All history stays in local IndexedDB. Keep "Fuzz my GPS (~300m)" checked when exporting shareable .meshradar.json snapshots.'}
              </p>
            </div>
          </div>
        </details>
      </section>
    </div>
  );
}
