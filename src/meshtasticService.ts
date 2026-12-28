import { create, fromBinary } from '@bufbuild/protobuf';
import { MeshDevice, Protobuf, Types } from '@meshtastic/core';
import { TransportHTTP } from '@meshtastic/transport-http';
import { TransportWebBluetooth } from '@meshtastic/transport-web-bluetooth';
import { TransportWebSerial } from '@meshtastic/transport-web-serial';
import { calculateLoRaAirtimeMs, getModemParams, resolveRegionFrequencyMhz } from './rfMath';
import {
  bytesToHex,
  formatNodeId,
  type AckState,
  type CapturedPacket,
  type ChannelInfo,
  type ChatMessage,
  type ConsoleEvent,
  type MeshNode,
  type MeshWaypoint,
  type NeighborEdge,
  type RadioStatus,
  type TraceRouteResult,
} from './types';

export interface MeshtasticCallbacks {
  onStatusChange: (patch: Partial<RadioStatus>) => void;
  onNodeUpsert: (
    node: Partial<MeshNode> & { num: number },
    meta?: { isLivePacket?: boolean; airtimeMs?: number }
  ) => void;
  onPacket: (packet: CapturedPacket) => void;
  onTraceRouteResponse: (
    fromNum: number,
    routeTowards: number[],
    snrTowards: number[],
    routeBack: number[],
    snrBack: number[]
  ) => void;
  onEdge: (edge: NeighborEdge) => void;
  onChatMessage: (msg: ChatMessage) => void;
  onMessageAck: (
    requestId: number,
    ackState: AckState,
    errorReason?: string,
    ackFromNum?: number
  ) => void;
  onMessageRelayEcho?: (packetId: number, relayHex?: string) => void;
  onMessageReceipt?: (replyToPacketId: number, fromNum: number, fromName: string) => void;
  onWaypoint: (wp: MeshWaypoint) => void;
  onConsoleEvent?: (ev: ConsoleEvent) => void;
}

const PORTNUM_LABELS: Record<number, string> = {
  0: 'UNKNOWN',
  1: 'TEXT_MESSAGE',
  2: 'REMOTE_HW',
  3: 'POSITION',
  4: 'NODEINFO',
  5: 'ROUTING',
  6: 'ADMIN',
  7: 'TEXT_COMPRESSED',
  8: 'WAYPOINT',
  9: 'AUDIO',
  10: 'DETECTION_SENSOR',
  32: 'REPLY',
  33: 'IP_TUNNEL',
  34: 'PAXCOUNTER',
  64: 'SERIAL',
  65: 'STORE_FWD',
  66: 'RANGE_TEST',
  67: 'TELEMETRY',
  68: 'ZPS',
  69: 'SIMULATOR',
  70: 'TRACEROUTE',
  71: 'NEIGHBORINFO',
  72: 'ATAK',
  73: 'MAP_REPORT',
  74: 'POWERSTRESS',
};

const HW_MODEL_NAMES = Protobuf.Mesh.HardwareModel as unknown as Record<number, string>;
const ROLE_NAMES = Protobuf.Config.Config_DeviceConfig_Role as unknown as Record<number, string>;
const REGION_NAMES = Protobuf.Config.Config_LoRaConfig_RegionCode as unknown as Record<number, string>;
const MODEM_NAMES = Protobuf.Config.Config_LoRaConfig_ModemPreset as unknown as Record<number, string>;
const ROUTING_ERR_NAMES = Protobuf.Mesh.Routing_Error as unknown as Record<number, string>;
const CH_ROLE_NAMES = Protobuf.Channel.Channel_Role as unknown as Record<number, string>;

const HW_MODEL_FALLBACK: Record<number, string> = {
  88: 'HELTEC_V3',
  92: 'T_DECK',
  93: 'T_ECHO',
  99: 'SEEED_SOLAR_NODE',
  100: 'TRACKER_T1000_E',
  103: 'HELTEC_WIRELESS_TRACKER',
  105: 'SEEED_WIO_TRACKER_L1',
  108: 'HELTEC_MESH_POCKET',
  109: 'T_DECK_PRO',
  110: 'HELTEC_V4',
  111: 'M5STACK_CORES3',
  255: 'PRIVATE_HW',
};

const ROLE_FALLBACK: Record<number, string> = {
  0: 'CLIENT',
  1: 'CLIENT_MUTE',
  2: 'ROUTER',
  3: 'ROUTER_CLIENT',
  4: 'REPEATER',
  5: 'TRACKER',
  6: 'SENSOR',
  7: 'TAK',
  8: 'CLIENT_HIDDEN',
  9: 'LOST_AND_FOUND',
  10: 'TAK_TRACKER',
  11: 'ROUTER_LATE',
  12: 'CLIENT_BASE',
};

const REGION_FALLBACK: Record<number, string> = {
  26: 'BR_902',
  27: 'NP_865',
  28: 'MY_433',
  29: 'MY_919',
  30: 'SG_923',
  31: 'PH_433',
  32: 'PH_868',
  33: 'PH_915',
};

export function formatTransportError(kind: 'usb' | 'ble', err: unknown): string | undefined {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (lower.includes('no port selected') || lower.includes('user cancelled') || lower.includes('cancelled')) {
    return undefined;
  }
  if (kind === 'usb') {
    if (
      lower.includes('failed to open serial port') ||
      lower.includes('already open') ||
      lower.includes('networkerror') ||
      lower.includes('resource busy') ||
      lower.includes('locked')
    ) {
      return 'Puerto USB ocupado o bloqueado: cerrá otras pestañas (client.meshtastic.org) o la app de escritorio de Meshtastic y volvé a conectar. / USB port busy: close other Meshtastic tabs or desktop apps and retry.';
    }
    if (lower.includes('permission') || lower.includes('access denied')) {
      return 'Sin permisos para acceder al puerto USB. En Linux verificá pertenecer al grupo dialout; en macOS/Windows desconectá y reconectá el cable USB. / USB permission denied.';
    }
    return `USB Serial error: ${raw}`;
  }
  if (lower.includes('gatt') || lower.includes('disconnected') || lower.includes('unreachable')) {
    return 'No se pudo enlazar Bluetooth (GATT): acercá la radio, verificá que no esté conectada a la app del celular y volvé a intentar. / BLE GATT error: disconnect from phone app first and retry.';
  }
  return `Bluetooth error: ${raw}`;
}

function enumName(
  map: Record<number, string> | undefined,
  val: number | undefined,
  fallback = 'UNSET',
  extra?: Record<number, string>
): string {
  if (val === undefined || val === null) return fallback;
  return map?.[val] ?? extra?.[val] ?? String(val);
}

export function formatMeshtasticError(err: unknown): { code?: string; message: string } {
  if (err instanceof Error) {
    return { message: err.message };
  }
  if (err && typeof err === 'object' && 'error' in err) {
    const codeNum = (err as { error?: number }).error;
    const codeName =
      typeof codeNum === 'number'
        ? ROUTING_ERR_NAMES[codeNum] ?? `ROUTING_ERROR_${codeNum}`
        : String(codeNum);
    const explanations: Record<string, string> = {
      MAX_RETRANSMIT:
        'Sin ACK de retorno (MAX_RETRANSMIT) — puede estar encendido, pero tu TX no logró ida y vuelta (demasiados saltos vs tu HopLimit, enlace asimétrico o recibido vía MQTT).',
      NO_ROUTE: 'Sin ruta disponible hacia el nodo (NO_ROUTE).',
      GOT_NAK: 'El nodo o repetidor rechazó el paquete (GOT_NAK).',
      TIMEOUT: 'Tiempo de espera RF agotado (TIMEOUT).',
      NO_INTERFACE: 'Interfaz de radio no disponible (NO_INTERFACE).',
      NO_CHANNEL: 'Canal no configurado (NO_CHANNEL).',
      TOO_LARGE: 'Paquete demasiado grande para LoRa (TOO_LARGE).',
      NO_RESPONSE: 'El nodo no devolvió respuesta (NO_RESPONSE).',
      DUTY_CYCLE_LIMIT: 'Límite de ciclo de trabajo LoRa alcanzado (DUTY_CYCLE_LIMIT).',
      PKI_FAILED: 'Error de clave PKI con el nodo destino (PKI_FAILED).',
      PKI_UNKNOWN_PUBKEY: 'Clave pública PKI desconocida (PKI_UNKNOWN_PUBKEY).',
    };
    return {
      code: codeName,
      message: explanations[codeName] ?? `Error de ruteo Meshtastic: ${codeName}`,
    };
  }
  return { message: String(err) };
}

export class MeshtasticService {
  private device: MeshDevice | null = null;
  private transport: Types.Transport | null = null;
  private activeSerialPort: SerialPort | null = null;
  private myNodeNum: number | null = null;
  private lastLoraConfig: Protobuf.Config.Config_LoRaConfig | null = null;
  private lastDisplayConfig: Protobuf.Config.Config_DisplayConfig | null = null;
  private currentRegion = 'US';
  private currentModemPreset = 'LONG_FAST';
  private currentBwKhz?: number;
  private currentSf?: number;
  private currentCr?: number;
  private currentChannelNum?: number;
  private currentOverrideFreq?: number;
  private channelsMap = new Map<number, ChannelInfo>();
  private seenPacketIds = new Map<number, number>();
  private sentChatPacketIds = new Set<number>();
  private traceCooldowns = new Map<number, number>();
  private nodeNameLookup: (num: number) => string;
  private callbacks: MeshtasticCallbacks;

  constructor(callbacks: MeshtasticCallbacks, nodeNameLookup: (num: number) => string) {
    this.callbacks = callbacks;
    this.nodeNameLookup = nodeNameLookup;
    this.watchUsbHotplug();
  }

  private logConsole(level: ConsoleEvent['level'], text: string) {
    this.callbacks.onConsoleEvent?.({
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ts: Date.now(),
      level,
      text,
    });
  }

  static isWebSerialSupported(): boolean {
    return typeof navigator !== 'undefined' && 'serial' in navigator;
  }

  static isWebBluetoothSupported(): boolean {
    return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  }

  private watchUsbHotplug() {
    if (!MeshtasticService.isWebSerialSupported()) return;
    const serial = (navigator as Navigator & { serial: Serial }).serial;
    void this.checkAuthorizedPorts();
    serial.addEventListener?.('connect', () => {
      void this.checkAuthorizedPorts();
    });
    serial.addEventListener?.('disconnect', () => {
      void this.checkAuthorizedPorts();
    });
  }

  async checkAuthorizedPorts(): Promise<boolean> {
    if (!MeshtasticService.isWebSerialSupported()) return false;
    try {
      const serial = (navigator as Navigator & { serial: Serial }).serial;
      const ports = await serial.getPorts();
      const has = ports.length > 0;
      this.callbacks.onStatusChange({ hasAuthorizedUsb: has });
      return has;
    } catch {
      return false;
    }
  }

  /**
   * 1-Click instant reconnect to a previously authorized USB port without opening the chooser dialog.
   */
  async reconnectAuthorizedSerial(): Promise<boolean> {
    if (!MeshtasticService.isWebSerialSupported()) return false;
    try {
      const serial = (navigator as Navigator & { serial: Serial }).serial;
      const ports = await serial.getPorts();
      if (ports.length === 0) return false;
      await this.openSerialPort(ports[0]);
      return true;
    } catch (err) {
      const msg = formatTransportError('usb', err);
      this.callbacks.onStatusChange({
        connecting: false,
        connected: false,
        transportKind: 'none',
        statusLabel: 'Disconnected',
        error: msg,
      });
      return false;
    }
  }

  async connectSerial(): Promise<void> {
    if (!MeshtasticService.isWebSerialSupported()) {
      this.callbacks.onStatusChange({
        error:
          'Web Serial API is not supported in this browser. Use Chrome, Edge, or Brave on desktop (or Web Bluetooth / .meshradar.json snapshot).',
      });
      return;
    }

    await this.disconnect();

    this.callbacks.onStatusChange({
      connecting: true,
      connected: false,
      transportKind: 'usb',
      statusLabel: 'Selecting USB Serial port...',
      error: undefined,
    });

    try {
      const serial = (navigator as Navigator & { serial: Serial }).serial;
      const port = await serial.requestPort();
      await this.openSerialPort(port);
      void this.checkAuthorizedPorts();
    } catch (err) {
      this.callbacks.onStatusChange({
        connecting: false,
        connected: false,
        transportKind: 'none',
        statusLabel: 'Disconnected',
        error: formatTransportError('usb', err),
      });
      await this.disconnect();
    }
  }

  private async openSerialPort(port: SerialPort): Promise<void> {
    await this.disconnect();

    this.callbacks.onStatusChange({
      connecting: true,
      connected: false,
      transportKind: 'usb',
      statusLabel: 'Opening USB Serial (115200)...',
      error: undefined,
    });

    let transport: TransportWebSerial;
    if (port.readable || port.writable) {
      if (port.readable?.locked || port.writable?.locked) {
        throw new Error(
          'Serial port is already locked in this tab. Reload the page (Cmd+R / Ctrl+R) and click Connect USB.'
        );
      }
      transport = new TransportWebSerial(port);
    } else {
      transport = await TransportWebSerial.createFromPort(port, 115200);
    }

    this.activeSerialPort = port;
    this.logConsole('cmd', '> OPEN USB SERIAL 115200 baud');
    this.attachDevice(transport, 'usb', 'USB open — Syncing NodeDB & Channels...');
  }

  async connectBluetooth(): Promise<void> {
    if (!MeshtasticService.isWebBluetoothSupported()) {
      this.callbacks.onStatusChange({
        error:
          'Web Bluetooth API is unavailable. Use Chrome, Edge, or Brave on macOS, Windows, Linux, or Android.',
      });
      return;
    }

    await this.disconnect();

    this.callbacks.onStatusChange({
      connecting: true,
      connected: false,
      transportKind: 'ble',
      statusLabel: 'Pairing Meshtastic BLE radio...',
      error: undefined,
    });

    try {
      const transport = await TransportWebBluetooth.create();
      this.logConsole('cmd', '> PAIR BLE MESHTASTIC GATT');
      this.attachDevice(transport, 'ble', 'BLE connected — Syncing NodeDB...');
    } catch (err) {
      this.callbacks.onStatusChange({
        connecting: false,
        connected: false,
        transportKind: 'none',
        statusLabel: 'Disconnected',
        error: formatTransportError('ble', err),
      });
      await this.disconnect();
    }
  }

  async connectHttp(rawAddress: string, tls = false): Promise<void> {
    const clean = rawAddress
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/+$/, '');
    if (!clean) {
      this.callbacks.onStatusChange({
        error: 'Ingresá la IP o hostname local de tu radio (ej. 192.168.1.50 o meshtastic.local).',
      });
      return;
    }

    await this.disconnect();
    const useTls = tls || rawAddress.trim().toLowerCase().startsWith('https://');

    this.callbacks.onStatusChange({
      connecting: true,
      connected: false,
      transportKind: 'http',
      statusLabel: `Connecting Wi-Fi (${clean})...`,
      error: undefined,
    });

    try {
      const transport = await TransportHTTP.create(clean, useTls);
      this.logConsole('cmd', `> CONNECT WIFI/HTTP ${useTls ? 'https' : 'http'}://${clean}`);
      this.attachDevice(transport, 'http', `Wi-Fi connected (${clean}) — Syncing NodeDB...`);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      this.logConsole('err', `✗ WIFI/HTTP ${clean} → ${raw}`);
      this.callbacks.onStatusChange({
        connecting: false,
        connected: false,
        transportKind: 'none',
        statusLabel: 'Disconnected',
        error: `No se pudo conectar por Wi-Fi a ${clean}: verificá que el nodo esté en tu misma red local con Wi-Fi activo (y si corrés bajo HTTPS, probá desde http://localhost). (${raw})`,
      });
      await this.disconnect();
    }
  }

  private attachDevice(
    transport: Types.Transport,
    kind: 'usb' | 'ble' | 'http',
    initialLabel: string
  ) {
    this.transport = transport;
    const device = new MeshDevice(transport);
    this.device = device;
    this.channelsMap.clear();
    this.bindEvents(device, kind);

    this.callbacks.onStatusChange({
      connected: true,
      connecting: false,
      transportKind: kind,
      statusLabel: initialLabel,
      error: undefined,
    });

    // Keep serial/BLE alive while minimized (firmware disconnects after 15m idle; 10m avoids resetting short OLED sleep timers)
    device.setHeartbeatInterval(10 * 60 * 1000);
    void device.configure().catch((cfgErr) => {
      console.warn('Meshtastic configure warning:', cfgErr);
    });
  }

  private computePacketAirtime(byteLength: number): number {
    const params = getModemParams(
      this.currentModemPreset,
      this.currentBwKhz,
      this.currentSf,
      this.currentCr
    );
    return calculateLoRaAirtimeMs(byteLength, params);
  }

  private decodeDeepFields(
    portNum: number,
    bytes: Uint8Array
  ): { summary: string; fields: Record<string, string | number | boolean> } {
    const fields: Record<string, string | number | boolean> = {};
    try {
      switch (portNum) {
        case 1: {
          const txt = new TextDecoder().decode(bytes);
          fields.text = txt;
          fields.utf8Bytes = bytes.byteLength;
          return { summary: `"${txt.slice(0, 110)}"`, fields };
        }
        case 3: {
          const pos = fromBinary(Protobuf.Mesh.PositionSchema, bytes);
          const lat = pos.latitudeI ? Number((pos.latitudeI / 1e7).toFixed(6)) : undefined;
          const lon = pos.longitudeI ? Number((pos.longitudeI / 1e7).toFixed(6)) : undefined;
          if (lat !== undefined) fields.latitude = lat;
          if (lon !== undefined) fields.longitude = lon;
          if (pos.altitude) fields.altitudeM = pos.altitude;
          if (pos.satsInView) fields.satsInView = pos.satsInView;
          if (pos.groundSpeed) fields.groundSpeedKmh = pos.groundSpeed;
          if (pos.precisionBits) fields.precisionBits = pos.precisionBits;
          const summary =
            lat !== undefined && lon !== undefined
              ? `GPS ${lat.toFixed(4)}, ${lon.toFixed(4)}${pos.altitude ? ` · ${pos.altitude}m` : ''}${pos.satsInView ? ` · ${pos.satsInView} sats` : ''}`
              : 'Position packet (no fix)';
          return { summary, fields };
        }
        case 4: {
          const user = fromBinary(Protobuf.Mesh.UserSchema, bytes);
          fields.id = user.id;
          fields.longName = user.longName;
          fields.shortName = user.shortName;
          fields.hwModel = enumName(HW_MODEL_NAMES, user.hwModel, 'UNSET', HW_MODEL_FALLBACK);
          fields.role = enumName(ROLE_NAMES, user.role, 'CLIENT', ROLE_FALLBACK);
          fields.isLicensed = user.isLicensed;
          if (user.publicKey?.byteLength) {
            fields.pkiPublicKeyBytes = user.publicKey.byteLength;
          }
          return {
            summary: `${user.longName} (${user.shortName}) · ${fields.hwModel} · ${fields.role}`,
            fields,
          };
        }
        case 5: {
          const routing = fromBinary(Protobuf.Mesh.RoutingSchema, bytes);
          fields.variant = routing.variant.case ?? 'unknown';
          if (routing.variant.case === 'errorReason') {
            const errName = enumName(ROUTING_ERR_NAMES, routing.variant.value, 'NONE');
            fields.routingStatus = errName;
            return {
              summary: errName === 'NONE' ? 'ACK (Routing OK)' : `NAK / Error: ${errName}`,
              fields,
            };
          }
          return { summary: `Routing ${fields.variant}`, fields };
        }
        case 8: {
          const wp = fromBinary(Protobuf.Mesh.WaypointSchema, bytes);
          const lat = wp.latitudeI ? wp.latitudeI / 1e7 : 0;
          const lon = wp.longitudeI ? wp.longitudeI / 1e7 : 0;
          fields.waypointId = wp.id;
          fields.name = wp.name;
          fields.description = wp.description;
          fields.latitude = Number(lat.toFixed(5));
          fields.longitude = Number(lon.toFixed(5));
          return {
            summary: `Waypoint "${wp.name}" (${lat.toFixed(4)}, ${lon.toFixed(4)})`,
            fields,
          };
        }
        case 34: {
          const pax = fromBinary(Protobuf.PaxCount.PaxcountSchema, bytes);
          fields.wifiCount = pax.wifi;
          fields.bleCount = pax.ble;
          fields.uptimeSec = pax.uptime;
          return {
            summary: `Paxcounter WiFi:${pax.wifi} BLE:${pax.ble}`,
            fields,
          };
        }
        case 66: {
          const txt = new TextDecoder().decode(bytes);
          fields.rangeTestSeq = txt;
          return { summary: `RangeTest: ${txt}`, fields };
        }
        case 67: {
          const tel = fromBinary(Protobuf.Telemetry.TelemetrySchema, bytes);
          fields.telemetryType = tel.variant.case ?? 'unknown';
          if (tel.variant.case === 'deviceMetrics') {
            const dm = tel.variant.value;
            if (dm.batteryLevel !== undefined) fields.batteryPct = dm.batteryLevel;
            if (dm.voltage !== undefined) fields.voltageV = Number(dm.voltage.toFixed(2));
            if (dm.channelUtilization !== undefined)
              fields.channelUtilPct = Number(dm.channelUtilization.toFixed(2));
            if (dm.airUtilTx !== undefined)
              fields.airUtilTxPct = Number(dm.airUtilTx.toFixed(2));
            if (dm.uptimeSeconds) fields.uptimeSec = dm.uptimeSeconds;
            const batStr =
              dm.batteryLevel !== undefined
                ? dm.batteryLevel > 100
                  ? 'USB'
                  : `${dm.batteryLevel}%`
                : '—';
            return {
              summary: `Device · Bat ${batStr}${dm.voltage ? ` (${dm.voltage.toFixed(2)}V)` : ''}${dm.channelUtilization !== undefined ? ` · ChUtil ${dm.channelUtilization.toFixed(1)}%` : ''}`,
              fields,
            };
          }
          if (tel.variant.case === 'environmentMetrics') {
            const em = tel.variant.value;
            if (em.temperature !== undefined)
              fields.temperatureC = Number(em.temperature.toFixed(1));
            if (em.relativeHumidity !== undefined)
              fields.humidityPct = Number(em.relativeHumidity.toFixed(1));
            if (em.barometricPressure !== undefined)
              fields.pressureHpa = Number(em.barometricPressure.toFixed(1));
            if (em.iaq !== undefined && em.iaq > 0) fields.iaq = em.iaq;
            return {
              summary: `Env · ${em.temperature?.toFixed(1) ?? '—'}°C · ${em.relativeHumidity?.toFixed(0) ?? '—'}% RH${em.barometricPressure ? ` · ${em.barometricPressure.toFixed(0)} hPa` : ''}`,
              fields,
            };
          }
          if (tel.variant.case === 'localStats') {
            const ls = tel.variant.value;
            fields.numPacketsTx = ls.numPacketsTx;
            fields.numPacketsRx = ls.numPacketsRx;
            fields.numPacketsRxBad = ls.numPacketsRxBad;
            fields.numOnlineNodes = ls.numOnlineNodes;
            return {
              summary: `LocalStats · TX:${ls.numPacketsTx} RX:${ls.numPacketsRx} Bad:${ls.numPacketsRxBad}`,
              fields,
            };
          }
          return { summary: `Telemetry (${fields.telemetryType})`, fields };
        }
        case 70: {
          const rd = fromBinary(Protobuf.Mesh.RouteDiscoverySchema, bytes);
          const fwd = (rd.route ?? []).map((n) => formatNodeId(n).slice(-4)).join(' → ');
          const back = (rd.routeBack ?? []).map((n) => formatNodeId(n).slice(-4)).join(' → ');
          fields.hopsForward = rd.route?.length ?? 0;
          fields.hopsBack = rd.routeBack?.length ?? 0;
          if (fwd) fields.routeTowards = fwd;
          if (back) fields.routeBack = back;
          return {
            summary: `Traceroute · Fwd:[${fwd || 'direct'}] Back:[${back || 'direct'}]`,
            fields,
          };
        }
        case 71: {
          const ni = fromBinary(Protobuf.Mesh.NeighborInfoSchema, bytes);
          fields.neighborCount = ni.neighbors.length;
          fields.broadcastIntervalSec = ni.nodeBroadcastIntervalSecs;
          const list = ni.neighbors
            .slice(0, 5)
            .map((n) => `${formatNodeId(n.nodeId).slice(-4)}(${n.snr.toFixed(1)}dB)`)
            .join(', ');
          if (list) fields.topNeighbors = list;
          return {
            summary: `NeighborInfo · ${ni.neighbors.length} peers${list ? `: ${list}` : ''}`,
            fields,
          };
        }
        default: {
          fields.payloadBytes = bytes.byteLength;
          return {
            summary: `${PORTNUM_LABELS[portNum] ?? `PORT_${portNum}`} (${bytes.byteLength} bytes)`,
            fields,
          };
        }
      }
    } catch {
      fields.payloadBytes = bytes.byteLength;
      return {
        summary: `${PORTNUM_LABELS[portNum] ?? `PORT_${portNum}`} (${bytes.byteLength} bytes)`,
        fields,
      };
    }
  }

  private bindEvents(device: MeshDevice, kind: 'usb' | 'ble' | 'http') {
    const labelPrefix = kind === 'ble' ? 'BLE' : 'USB';

    device.events.onDeviceStatus.subscribe((status: Types.DeviceStatusEnum) => {
      if (status === Types.DeviceStatusEnum.DeviceConfigured) {
        this.callbacks.onStatusChange({
          connected: true,
          connecting: false,
          transportKind: kind,
          statusLabel: `Connected via ${labelPrefix} (Live)`,
          error: undefined,
        });
      } else if (status === Types.DeviceStatusEnum.DeviceConfiguring) {
        this.callbacks.onStatusChange({
          connecting: true,
          statusLabel: `${labelPrefix} — Downloading NodeDB & Config...`,
        });
      } else if (status === Types.DeviceStatusEnum.DeviceConnected) {
        this.callbacks.onStatusChange({
          connected: true,
          connecting: false,
          statusLabel: `${labelPrefix} connected (awaiting config)...`,
        });
      } else if (status === Types.DeviceStatusEnum.DeviceDisconnected) {
        this.callbacks.onStatusChange({
          connected: false,
          connecting: false,
          transportKind: 'none',
          statusLabel: 'Disconnected',
        });
      }
    });

    device.events.onMyNodeInfo.subscribe((info: Protobuf.Mesh.MyNodeInfo) => {
      this.myNodeNum = info.myNodeNum;
      const id = formatNodeId(info.myNodeNum);
      this.callbacks.onStatusChange({
        myNodeNum: info.myNodeNum,
        myNodeId: id,
      });
      this.callbacks.onNodeUpsert(
        {
          num: info.myNodeNum,
          id,
          isMyNode: true,
          hopsAway: 0,
          lastHeard: Date.now(),
        },
        { isLivePacket: false }
      );
    });

    device.events.onDeviceMetadataPacket.subscribe(
      (meta: Types.PacketMetadata<Protobuf.Mesh.DeviceMetadata>) => {
        this.callbacks.onStatusChange({
          firmwareVersion: meta.data.firmwareVersion,
          hwModel: enumName(HW_MODEL_NAMES, meta.data.hwModel, 'UNSET', HW_MODEL_FALLBACK),
        });
      }
    );

    device.events.onChannelPacket.subscribe((ch: Protobuf.Channel.Channel) => {
      const roleStr = enumName(CH_ROLE_NAMES, ch.role, 'DISABLED');
      if (roleStr === 'DISABLED') return;
      const defaultName =
        ch.settings?.name ||
        (ch.index === 0
          ? this.currentModemPreset
              .toLowerCase()
              .replace(/(^|_)([a-z])/g, (_, __, c: string) => c.toUpperCase())
          : `Ch ${ch.index}`);
      this.channelsMap.set(ch.index, {
        index: ch.index,
        name: defaultName,
        role: roleStr === 'PRIMARY' ? 'PRIMARY' : 'SECONDARY',
        pskConfigured: Boolean(ch.settings?.psk && ch.settings.psk.byteLength > 1),
      });
      const channels = Array.from(this.channelsMap.values()).sort((a, b) => a.index - b.index);
      const primary = channels.find((c) => c.role === 'PRIMARY');
      const frequency = resolveRegionFrequencyMhz(
        this.currentRegion,
        this.currentModemPreset,
        this.currentChannelNum,
        this.currentOverrideFreq,
        primary?.name || 'LongFast'
      );
      this.callbacks.onStatusChange({ channels, frequency });
    });

    device.events.onConfigPacket.subscribe((cfg: Protobuf.Config.Config) => {
      if (cfg.payloadVariant.case === 'lora') {
        const lora = cfg.payloadVariant.value;
        this.lastLoraConfig = lora;
        this.currentRegion = enumName(REGION_NAMES, lora.region, 'US', REGION_FALLBACK);
        this.currentModemPreset = enumName(MODEM_NAMES, lora.modemPreset, 'LONG_FAST');
        this.currentBwKhz = lora.bandwidth || undefined;
        this.currentSf = lora.spreadFactor || undefined;
        this.currentCr = lora.codingRate || undefined;
        this.currentChannelNum = lora.channelNum || undefined;
        this.currentOverrideFreq = lora.overrideFrequency || undefined;

        const params = getModemParams(
          this.currentModemPreset,
          this.currentBwKhz,
          this.currentSf,
          this.currentCr
        );
        const primary = Array.from(this.channelsMap.values()).find((c) => c.role === 'PRIMARY');
        const frequency = resolveRegionFrequencyMhz(
          this.currentRegion,
          this.currentModemPreset,
          this.currentChannelNum,
          this.currentOverrideFreq,
          primary?.name || 'LongFast'
        );

        this.logConsole(
          'ok',
          `LORA SYNC: ${this.currentRegion} · ${this.currentModemPreset} · ${frequency} MHz · TX ${lora.txPower} dBm · HOPS ${lora.hopLimit}`
        );

        this.callbacks.onStatusChange({
          region: this.currentRegion,
          modemPreset: this.currentModemPreset,
          bandwidthKhz: params.bwKhz,
          spreadFactor: params.sf,
          codingRate: params.cr,
          channelNum: this.currentChannelNum,
          txPower: lora.txPower,
          hopLimit: lora.hopLimit,
          txEnabled: lora.txEnabled,
          rxBoostedGain: lora.sx126xRxBoostedGain,
          frequency,
        });
      } else if (cfg.payloadVariant.case === 'display') {
        const disp = cfg.payloadVariant.value;
        this.lastDisplayConfig = disp;
        this.callbacks.onStatusChange({
          screenOnSecs: disp.screenOnSecs,
          autoScreenCarouselSecs: disp.autoScreenCarouselSecs,
          flipScreen: disp.flipScreen,
          wakeOnTapOrMotion: disp.wakeOnTapOrMotion,
        });
      }
    });

    device.events.onNodeInfoPacket.subscribe((nodeInfo: Protobuf.Mesh.NodeInfo) => {
      const num = nodeInfo.num;
      const id = nodeInfo.user?.id || formatNodeId(num);
      const lat =
        nodeInfo.position?.latitudeI && nodeInfo.position.latitudeI !== 0
          ? nodeInfo.position.latitudeI / 1e7
          : undefined;
      const lon =
        nodeInfo.position?.longitudeI && nodeInfo.position.longitudeI !== 0
          ? nodeInfo.position.longitudeI / 1e7
          : undefined;

      const isMine = this.myNodeNum === num;
      const lastHeardMs = isMine
        ? Date.now()
        : nodeInfo.lastHeard
          ? nodeInfo.lastHeard * 1000
          : 0;

      this.callbacks.onNodeUpsert(
        {
          num,
          id,
          longName: nodeInfo.user?.longName || `Meshtastic ${id.slice(-4)}`,
          shortName: nodeInfo.user?.shortName || id.slice(-4),
          hwModel: enumName(HW_MODEL_NAMES, nodeInfo.user?.hwModel, 'UNSET', HW_MODEL_FALLBACK),
          role: enumName(ROLE_NAMES, nodeInfo.user?.role, 'CLIENT', ROLE_FALLBACK),
          isMyNode: isMine,
          hopsAway: isMine ? 0 : nodeInfo.hopsAway,
          snr: nodeInfo.snr !== 0 ? nodeInfo.snr : undefined,
          lastHeard: lastHeardMs,
          latitude: lat,
          longitude: lon,
          altitude: nodeInfo.position?.altitude || undefined,
          satsInView: nodeInfo.position?.satsInView || undefined,
          batteryLevel: nodeInfo.deviceMetrics?.batteryLevel || undefined,
          voltage: nodeInfo.deviceMetrics?.voltage || undefined,
          channelUtilization: nodeInfo.deviceMetrics?.channelUtilization,
          airUtilTx: nodeInfo.deviceMetrics?.airUtilTx,
          uptimeSeconds: nodeInfo.deviceMetrics?.uptimeSeconds || undefined,
        },
        { isLivePacket: false }
      );

      if (isMine && nodeInfo.deviceMetrics) {
        this.callbacks.onStatusChange({
          batteryLevel: nodeInfo.deviceMetrics.batteryLevel,
          voltage: nodeInfo.deviceMetrics.voltage,
          channelUtilization: nodeInfo.deviceMetrics.channelUtilization,
          airUtilTx: nodeInfo.deviceMetrics.airUtilTx,
        });
      }

      if (!isMine && nodeInfo.hopsAway === 0 && this.myNodeNum) {
        this.callbacks.onEdge({
          id: `${this.myNodeNum}->${num}`,
          fromNum: this.myNodeNum,
          toNum: num,
          snr: nodeInfo.snr || undefined,
          source: 'direct',
          lastSeen: lastHeardMs,
        });
      }
    });

    device.events.onMeshPacket.subscribe((pkt: Protobuf.Mesh.MeshPacket) => {
      const fromNum = pkt.from;
      const toNum = pkt.to;
      const hops =
        pkt.hopStart && pkt.hopStart >= pkt.hopLimit ? pkt.hopStart - pkt.hopLimit : undefined;
      const rssi = pkt.rxRssi !== 0 ? pkt.rxRssi : undefined;
      const snr = pkt.rxSnr !== 0 ? pkt.rxSnr : undefined;
      const now = pkt.rxTime ? pkt.rxTime * 1000 : Date.now();

      const rawRelay = (pkt as unknown as { relayNode?: number }).relayNode;
      const relayNodeHex =
        rawRelay && rawRelay > 0 ? `0x${rawRelay.toString(16).padStart(2, '0')}` : undefined;
      const viaMqtt = Boolean((pkt as unknown as { viaMqtt?: boolean }).viaMqtt);

      const prevCount = pkt.id ? (this.seenPacketIds.get(pkt.id) ?? 0) : 0;
      const duplicateCount = prevCount + 1;
      if (pkt.id) {
        this.seenPacketIds.set(pkt.id, duplicateCount);
        if (this.seenPacketIds.size > 2000) {
          const firstKey = this.seenPacketIds.keys().next().value;
          if (firstKey !== undefined) this.seenPacketIds.delete(firstKey);
        }
      }

      let portNum = 0;
      let portName = 'ENCRYPTED';
      let byteLength = 0;
      let rawHex = '';
      let summary = 'Encrypted payload (foreign channel PSK)';
      let decodedFields: Record<string, string | number | boolean> = {
        encrypted: true,
      };

      if (pkt.payloadVariant.case === 'decoded') {
        const dec = pkt.payloadVariant.value;
        portNum = dec.portnum;
        portName = PORTNUM_LABELS[portNum] ?? `PORT_${portNum}`;
        byteLength = dec.payload.byteLength;
        rawHex = bytesToHex(dec.payload);
        const deep = this.decodeDeepFields(portNum, dec.payload);
        summary = deep.summary;
        decodedFields = deep.fields;
        if (dec.requestId) {
          decodedFields.requestId = dec.requestId;
        }
        if (dec.replyId) {
          decodedFields.replyId = dec.replyId;
        }

        // Real-time Routing ACK / NAK correlation for outgoing messages
        if (portNum === 5 && dec.requestId) {
          try {
            const routing = fromBinary(Protobuf.Mesh.RoutingSchema, dec.payload);
            if (routing.variant.case === 'errorReason') {
              const code = routing.variant.value;
              if (code === Protobuf.Mesh.Routing_Error.NONE) {
                const isImplicit = this.myNodeNum !== null && fromNum === this.myNodeNum;
                this.callbacks.onMessageAck(
                  dec.requestId,
                  isImplicit ? 'ack_implicit' : 'ack_direct',
                  undefined,
                  fromNum
                );
              } else {
                this.callbacks.onMessageAck(
                  dec.requestId,
                  'failed',
                  enumName(ROUTING_ERR_NAMES, code, 'ROUTING_ERROR'),
                  fromNum
                );
              }
            }
          } catch {
            // ignore
          }
        }
      } else if (pkt.payloadVariant.case === 'encrypted') {
        byteLength = pkt.payloadVariant.value.byteLength;
        rawHex = bytesToHex(pkt.payloadVariant.value);
        decodedFields.ciphertextBytes = byteLength;
      }

      const airtimeMs = this.computePacketAirtime(byteLength);

      this.callbacks.onNodeUpsert(
        {
          num: fromNum,
          id: formatNodeId(fromNum),
          rssi,
          snr,
          lastRelayHex: relayNodeHex,
          hopsAway: fromNum === this.myNodeNum ? 0 : hops,
          lastHeard: now,
          heardLiveRf: true,
        },
        { isLivePacket: true, airtimeMs }
      );

      if (hops === 0 && this.myNodeNum && fromNum !== this.myNodeNum) {
        this.callbacks.onEdge({
          id: `${this.myNodeNum}->${fromNum}`,
          fromNum: this.myNodeNum,
          toNum: fromNum,
          snr,
          source: 'direct',
          lastSeen: now,
        });
      }

      this.callbacks.onPacket({
        id: `${pkt.id}-${now}-${Math.random().toString(36).slice(2, 6)}`,
        packetId: pkt.id,
        timestamp: now,
        fromNum,
        fromId: formatNodeId(fromNum),
        fromName: this.nodeNameLookup(fromNum),
        toNum,
        toId: toNum === 0xffffffff ? 'BROADCAST' : formatNodeId(toNum),
        portNum,
        portName,
        summary,
        rssi,
        snr,
        hops,
        hopLimit: pkt.hopLimit,
        hopStart: pkt.hopStart,
        channel: pkt.channel,
        byteLength,
        airtimeMs,
        relayNodeHex,
        wantAck: pkt.wantAck,
        viaMqtt,
        duplicateCount,
        rawHex,
        decodedFields,
      });

      // Level 1: Passive RF relay echo detection for our own outgoing broadcast messages (0% extra airtime)
      if (pkt.id && this.sentChatPacketIds.has(pkt.id) && duplicateCount > 1) {
        this.callbacks.onMessageRelayEcho?.(pkt.id, relayNodeHex);
      }

      // Text message capture (both incoming and echoed outgoing) + Level 3 ✓ group receipt capture
      if (portNum === 1 && pkt.payloadVariant.case === 'decoded') {
        const decVal = pkt.payloadVariant.value;
        const text = new TextDecoder().decode(decVal.payload);
        const isOutgoing = this.myNodeNum !== null && fromNum === this.myNodeNum;
        if (isOutgoing && pkt.id) {
          this.sentChatPacketIds.add(pkt.id);
        }

        // Level 3: Compact ✓ / ✅ reaction receipt referencing an existing message via replyId
        const isReceiptReaction =
          Boolean(decVal.replyId) &&
          (text.trim() === '✓' || text.trim() === '✅' || decVal.emoji === 1);

        if (isReceiptReaction && decVal.replyId) {
          if (!isOutgoing) {
            this.callbacks.onMessageReceipt?.(
              decVal.replyId,
              fromNum,
              this.nodeNameLookup(fromNum)
            );
          }
        } else {
          this.callbacks.onChatMessage({
            id: `msg-${pkt.id || now}`,
            packetId: pkt.id,
            timestamp: now,
            fromNum,
            fromId: formatNodeId(fromNum),
            fromName: isOutgoing ? 'You' : this.nodeNameLookup(fromNum),
            toNum,
            channel: pkt.channel,
            text,
            isOutgoing,
            ackState: isOutgoing ? 'sending' : 'ack_direct',
            snr,
            rssi,
            hops,
          });
        }
      }
    });

    device.events.onWaypointPacket.subscribe(
      (pkt: Types.PacketMetadata<Protobuf.Mesh.Waypoint>) => {
        const wp = pkt.data;
        if (!wp.latitudeI || !wp.longitudeI) return;
        this.callbacks.onWaypoint({
          id: wp.id,
          name: wp.name || `WP ${wp.id}`,
          description: wp.description || '',
          latitude: wp.latitudeI / 1e7,
          longitude: wp.longitudeI / 1e7,
          expire: wp.expire ? wp.expire * 1000 : undefined,
          fromNum: pkt.from,
          updatedAt: Date.now(),
        });
      }
    );

    device.events.onPositionPacket.subscribe(
      (pkt: Types.PacketMetadata<Protobuf.Mesh.Position>) => {
        const lat = pkt.data.latitudeI ? pkt.data.latitudeI / 1e7 : undefined;
        const lon = pkt.data.longitudeI ? pkt.data.longitudeI / 1e7 : undefined;
        if (lat !== undefined && lon !== undefined) {
          this.callbacks.onNodeUpsert(
            {
              num: pkt.from,
              id: formatNodeId(pkt.from),
              latitude: lat,
              longitude: lon,
              altitude: pkt.data.altitude || undefined,
              satsInView: pkt.data.satsInView || undefined,
              groundSpeed: pkt.data.groundSpeed || undefined,
              precisionBits: pkt.data.precisionBits || undefined,
              lastHeard: Date.now(),
            },
            { isLivePacket: false }
          );
        }
      }
    );

    device.events.onTelemetryPacket.subscribe(
      (pkt: Types.PacketMetadata<Protobuf.Telemetry.Telemetry>) => {
        const v = pkt.data.variant;
        if (v.case === 'deviceMetrics') {
          const dm = v.value;
          this.callbacks.onNodeUpsert(
            {
              num: pkt.from,
              id: formatNodeId(pkt.from),
              batteryLevel: dm.batteryLevel,
              voltage: dm.voltage,
              channelUtilization: dm.channelUtilization,
              airUtilTx: dm.airUtilTx,
              uptimeSeconds: dm.uptimeSeconds,
              lastHeard: Date.now(),
            },
            { isLivePacket: false }
          );
          if (pkt.from === this.myNodeNum) {
            this.callbacks.onStatusChange({
              batteryLevel: dm.batteryLevel,
              voltage: dm.voltage,
              channelUtilization: dm.channelUtilization,
              airUtilTx: dm.airUtilTx,
            });
          }
        } else if (v.case === 'environmentMetrics') {
          const em = v.value;
          this.callbacks.onNodeUpsert(
            {
              num: pkt.from,
              id: formatNodeId(pkt.from),
              temperature: em.temperature,
              relativeHumidity: em.relativeHumidity,
              barometricPressure: em.barometricPressure,
              iaq: em.iaq,
              lastHeard: Date.now(),
            },
            { isLivePacket: false }
          );
        }
      }
    );

    device.events.onNeighborInfoPacket.subscribe(
      (pkt: Types.PacketMetadata<Protobuf.Mesh.NeighborInfo>) => {
        const origin = pkt.data.nodeId || pkt.from;
        const now = Date.now();
        for (const n of pkt.data.neighbors) {
          this.callbacks.onEdge({
            id: `${origin}->${n.nodeId}`,
            fromNum: origin,
            toNum: n.nodeId,
            snr: n.snr,
            source: 'neighborinfo',
            lastSeen: now,
          });
        }
      }
    );

    device.events.onTraceRoutePacket.subscribe(
      (pkt: Types.PacketMetadata<Protobuf.Mesh.RouteDiscovery>) => {
        const routeTowards = [...(pkt.data.route ?? [])];
        const snrTowards = (pkt.data.snrTowards ?? []).map((v: number) => v / 4);
        const routeBack = [...(pkt.data.routeBack ?? [])];
        const snrBack = (pkt.data.snrBack ?? []).map((v: number) => v / 4);

        this.callbacks.onTraceRouteResponse(
          pkt.from,
          routeTowards,
          snrTowards,
          routeBack,
          snrBack
        );

        // Build bidirectional topology edges (crucial for Asymmetric Link detection!)
        if (this.myNodeNum) {
          const now = Date.now();
          const fullForward = [this.myNodeNum, ...routeTowards, pkt.from];
          for (let i = 0; i < fullForward.length - 1; i++) {
            this.callbacks.onEdge({
              id: `${fullForward[i]}->${fullForward[i + 1]}`,
              fromNum: fullForward[i],
              toNum: fullForward[i + 1],
              snr: snrTowards[i],
              source: 'traceroute',
              lastSeen: now,
            });
          }
          const fullBack = [pkt.from, ...routeBack, this.myNodeNum];
          for (let i = 0; i < fullBack.length - 1; i++) {
            if (snrBack[i] !== undefined) {
              this.callbacks.onEdge({
                id: `${fullBack[i]}->${fullBack[i + 1]}`,
                fromNum: fullBack[i],
                toNum: fullBack[i + 1],
                snr: snrBack[i],
                source: 'traceroute',
                lastSeen: now,
              });
            }
          }
        }
      }
    );
  }

  async sendTraceRoute(destinationNum: number, currentChUtil = 0): Promise<number | undefined> {
    // LoRa Fair-Use Guard: prevent channel saturation
    if (currentChUtil > 28) {
      throw new Error(
        `LoRa Fair-Use Guard: Channel utilization is high (${currentChUtil.toFixed(1)}%). Waiting before sending Traceroute.`
      );
    }
    const lastTrace = this.traceCooldowns.get(destinationNum) ?? 0;
    const elapsed = Date.now() - lastTrace;
    if (elapsed < 15_000) {
      throw new Error(
        `Cooldown active for ${formatNodeId(destinationNum)} (${Math.ceil((15_000 - elapsed) / 1000)}s remaining).`
      );
    }
    this.traceCooldowns.set(destinationNum, Date.now());

    if (!this.device) {
      throw new Error('Connect your Meshtastic radio via USB or Bluetooth first.');
    }
    this.logConsole('cmd', `> TRACEROUTE ${formatNodeId(destinationNum)} (${this.nodeNameLookup(destinationNum)})`);
    try {
      const ackId = await this.device.traceRoute(destinationNum);
      this.logConsole('ok', `✓ ACK TRACEROUTE ${formatNodeId(destinationNum)} (id=${ackId})`);
      return ackId;
    } catch (err) {
      const formatted = formatMeshtasticError(err);
      this.logConsole('err', `✗ TRACEROUTE ${formatNodeId(destinationNum)} → ${formatted.code || formatted.message}`);
      throw new Error(formatted.message);
    }
  }

  async applyRadioQuickSettings(opts: {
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
  }): Promise<void> {
    if (!this.device) {
      throw new Error('Connect your Meshtastic radio via USB or Bluetooth first.');
    }

    const hasLoraChange =
      opts.region !== undefined ||
      opts.modemPreset !== undefined ||
      opts.channelNum !== undefined ||
      opts.rxBoostedGain !== undefined ||
      opts.txPower !== undefined ||
      opts.hopLimit !== undefined;

    if (hasLoraChange) {
      if (!this.lastLoraConfig) {
        throw new Error('Wait a few seconds for LoRa config sync to finish before applying settings.');
      }
      const regionVal =
        opts.region !== undefined
          ? (Protobuf.Config.Config_LoRaConfig_RegionCode as unknown as Record<string, number>)[opts.region] ??
            this.lastLoraConfig.region
          : this.lastLoraConfig.region;
      const presetVal =
        opts.modemPreset !== undefined
          ? (Protobuf.Config.Config_LoRaConfig_ModemPreset as unknown as Record<string, number>)[opts.modemPreset] ??
            this.lastLoraConfig.modemPreset
          : this.lastLoraConfig.modemPreset;
      const nextChannelNum =
        opts.channelNum !== undefined
          ? Math.max(0, Math.min(104, Math.round(opts.channelNum)))
          : this.lastLoraConfig.channelNum;

      const nextLora = create(Protobuf.Config.Config_LoRaConfigSchema, {
        ...this.lastLoraConfig,
        region: regionVal,
        modemPreset: presetVal,
        usePreset: true,
        channelNum: nextChannelNum,
        overrideFrequency: opts.channelNum !== undefined ? 0 : this.lastLoraConfig.overrideFrequency,
        sx126xRxBoostedGain:
          opts.rxBoostedGain !== undefined
            ? opts.rxBoostedGain
            : this.lastLoraConfig.sx126xRxBoostedGain,
        txPower: opts.txPower !== undefined ? Math.max(0, Math.min(30, Math.round(opts.txPower))) : this.lastLoraConfig.txPower,
        hopLimit: opts.hopLimit !== undefined ? Math.max(1, Math.min(7, Math.round(opts.hopLimit))) : this.lastLoraConfig.hopLimit,
      });
      this.logConsole(
        'cmd',
        `> SET LORA REG=${opts.region ?? this.currentRegion} PRESET=${opts.modemPreset ?? this.currentModemPreset} SLOT=${nextLora.channelNum} TX=${nextLora.txPower}dBm HOPS=${nextLora.hopLimit} RXBOOST=${nextLora.sx126xRxBoostedGain}`
      );
      const cfg = create(Protobuf.Config.ConfigSchema, {
        payloadVariant: { case: 'lora', value: nextLora },
      });
      await this.device.setConfig(cfg);
      this.lastLoraConfig = nextLora;
      if (opts.region) this.currentRegion = opts.region;
      if (opts.modemPreset) this.currentModemPreset = opts.modemPreset;
      this.currentChannelNum = nextLora.channelNum || undefined;
      this.currentOverrideFreq = nextLora.overrideFrequency || undefined;
      const primary = Array.from(this.channelsMap.values()).find((c) => c.role === 'PRIMARY');
      const frequency = resolveRegionFrequencyMhz(
        this.currentRegion,
        this.currentModemPreset,
        this.currentChannelNum,
        this.currentOverrideFreq,
        primary?.name || 'LongFast'
      );
      this.callbacks.onStatusChange({
        region: this.currentRegion,
        modemPreset: this.currentModemPreset,
        channelNum: this.currentChannelNum,
        txPower: nextLora.txPower,
        hopLimit: nextLora.hopLimit,
        rxBoostedGain: nextLora.sx126xRxBoostedGain,
        frequency,
      });
    }

    const hasDisplayChange =
      opts.screenOnSecs !== undefined ||
      opts.autoScreenCarouselSecs !== undefined ||
      opts.flipScreen !== undefined ||
      opts.wakeOnTapOrMotion !== undefined;

    if (hasDisplayChange) {
      const patch = {
        screenOnSecs:
          opts.screenOnSecs !== undefined
            ? Math.max(0, Math.min(31536000, Math.round(opts.screenOnSecs)))
            : (this.lastDisplayConfig?.screenOnSecs ?? 15),
        autoScreenCarouselSecs:
          opts.autoScreenCarouselSecs !== undefined
            ? Math.max(0, Math.min(3600, Math.round(opts.autoScreenCarouselSecs)))
            : (this.lastDisplayConfig?.autoScreenCarouselSecs ?? 0),
        flipScreen:
          opts.flipScreen !== undefined
            ? opts.flipScreen
            : (this.lastDisplayConfig?.flipScreen ?? false),
        wakeOnTapOrMotion:
          opts.wakeOnTapOrMotion !== undefined
            ? opts.wakeOnTapOrMotion
            : (this.lastDisplayConfig?.wakeOnTapOrMotion ?? false),
      };
      const nextDisp = this.lastDisplayConfig
        ? create(Protobuf.Config.Config_DisplayConfigSchema, {
            ...this.lastDisplayConfig,
            ...patch,
          })
        : create(Protobuf.Config.Config_DisplayConfigSchema, patch);

      this.logConsole(
        'cmd',
        `> SET DISPLAY SCREEN=${nextDisp.screenOnSecs}s CAROUSEL=${nextDisp.autoScreenCarouselSecs}s FLIP=${nextDisp.flipScreen}`
      );
      const dispCfg = create(Protobuf.Config.ConfigSchema, {
        payloadVariant: { case: 'display', value: nextDisp },
      });
      await this.device.setConfig(dispCfg);
      this.lastDisplayConfig = nextDisp;
      this.callbacks.onStatusChange({
        screenOnSecs: nextDisp.screenOnSecs,
        autoScreenCarouselSecs: nextDisp.autoScreenCarouselSecs,
        flipScreen: nextDisp.flipScreen,
        wakeOnTapOrMotion: nextDisp.wakeOnTapOrMotion,
      });
    }

    await this.device.commitEditSettings();
    this.logConsole('ok', '✓ CONFIG COMMITTED TO RADIO');
  }

  async sendChatText(
    text: string,
    destination: number | 'broadcast' = 'broadcast',
    channel = 0
  ): Promise<{ ok: boolean; packetId?: number; error?: string }> {
    const clean = text.trim();
    if (!clean) return { ok: false };

    if (!this.device) {
      throw new Error('Connect your Meshtastic radio via USB or Bluetooth first.');
    }

    try {
      const ackId = await this.device.sendText(clean, destination, true, channel);
      if (ackId) {
        this.sentChatPacketIds.add(ackId);
        this.callbacks.onMessageAck(
          ackId,
          destination === 'broadcast' ? 'ack_implicit' : 'ack_direct'
        );
      }
      return { ok: true, packetId: ackId };
    } catch (err) {
      const maybePktErr = err as { id?: number; error?: number };
      if (maybePktErr && typeof maybePktErr.id === 'number') {
        const reason = enumName(ROUTING_ERR_NAMES, maybePktErr.error, 'MAX_RETRANSMIT');
        this.callbacks.onMessageAck(maybePktErr.id, 'failed', reason);
        return { ok: false, packetId: maybePktErr.id, error: reason };
      }
      throw err;
    }
  }

  /**
   * Level 3 optional auto-receipt: sends a tiny 3-byte ✓ emoji reply (wantAck=false to avoid flooding).
   */
  async sendGroupReceiptReaction(replyToPacketId: number, channel = 0): Promise<void> {
    if (!this.device || !replyToPacketId) return;
    try {
      await this.device.sendText('✓', 'broadcast', false, channel, replyToPacketId, 1);
      this.logConsole('rx', `✓ AUTO-RECEIPT SENT (replyId=${replyToPacketId}, ch#${channel})`);
    } catch {
      // Best-effort only; never disturb user with background receipt errors
    }
  }

  async sendMapWaypoint(opts: {
    name: string;
    description: string;
    latitude: number;
    longitude: number;
    channel?: number;
  }): Promise<void> {
    const expireEpoch = Math.floor(Date.now() / 1000) + 24 * 3600;
    const localId = Math.floor(Math.random() * 1e8);

    if (!this.device) {
      throw new Error('Connect your Meshtastic radio via USB or Bluetooth first.');
    }

    const wpMsg = create(Protobuf.Mesh.WaypointSchema, {
      id: localId,
      name: opts.name.slice(0, 30),
      description: opts.description.slice(0, 100),
      latitudeI: Math.round(opts.latitude * 1e7),
      longitudeI: Math.round(opts.longitude * 1e7),
      expire: expireEpoch,
    });

    await this.device.sendWaypoint(wpMsg, 'broadcast', opts.channel ?? 0);
    this.callbacks.onWaypoint({
      id: wpMsg.id || localId,
      name: opts.name,
      description: opts.description,
      latitude: opts.latitude,
      longitude: opts.longitude,
      expire: expireEpoch * 1000,
      fromNum: this.myNodeNum ?? 0,
      updatedAt: Date.now(),
    });
  }

  async requestNodePosition(destinationNum: number): Promise<void> {
    if (!this.device) {
      throw new Error('Connect your Meshtastic radio via USB or Bluetooth first.');
    }
    await this.device.requestPosition(destinationNum);
  }

  async setMyFixedPosition(latitude: number, longitude: number): Promise<void> {
    if (!this.device || this.myNodeNum === null) {
      throw new Error('Connect your Meshtastic radio via USB or Bluetooth first.');
    }
    const myNum = this.myNodeNum;
    await this.device.setFixedPosition(latitude, longitude);
    this.callbacks.onNodeUpsert({
      num: myNum,
      id: formatNodeId(myNum),
      latitude,
      longitude,
      lastHeard: Date.now(),
    });
  }

  async rebootRadio(): Promise<void> {
    if (!this.device) return;
    this.logConsole('cmd', '> REBOOT RADIO (2s)');
    await this.device.reboot(2);
    await this.disconnect();
  }

  async resetNodeDb(): Promise<void> {
    if (!this.device) {
      throw new Error('Connect your Meshtastic radio via USB or Bluetooth first.');
    }
    this.logConsole('cmd', '> ADMIN RESET NODEDB');
    await this.device.resetNodes();
    this.logConsole('ok', '✓ NODEDB RESET SENT');
  }

  async broadcastNodeInfo(): Promise<void> {
    if (!this.device || this.myNodeNum === null) {
      throw new Error('Connect your Meshtastic radio via USB or Bluetooth first.');
    }
    this.logConsole('cmd', '> BROADCAST NODEINFO (Request peers)');
    await this.device.sendPacket(
      new Uint8Array(),
      Protobuf.Portnums.PortNum.NODEINFO_APP,
      'broadcast',
      0,
      false,
      true
    );
    this.logConsole('ok', '✓ NODEINFO BROADCAST SENT');
  }

  async shutdownRadio(): Promise<void> {
    if (!this.device) return;
    await this.device.shutdown(2);
    await this.disconnect();
  }

  async disconnect(): Promise<void> {
    if (this.device) {
      try {
        await this.device.disconnect();
      } catch {
        // ignore close errors
      }
      this.device = null;
    }
    if (this.transport) {
      try {
        await this.transport.disconnect();
      } catch {
        // ignore
      }
      this.transport = null;
    }
    if (this.activeSerialPort) {
      try {
        await this.activeSerialPort.close();
      } catch {
        // ignore if already closed
      }
      this.activeSerialPort = null;
    }
    this.callbacks.onStatusChange({
      connected: false,
      connecting: false,
      transportKind: 'none',
      statusLabel: 'Disconnected',
    });
  }

}

export function createPendingTrace(target: MeshNode): TraceRouteResult {
  return {
    id: `tr-${target.num}-${Date.now()}`,
    timestamp: Date.now(),
    targetNum: target.num,
    targetId: target.id,
    targetName: target.longName || target.id,
    status: 'pending',
    routeTowards: [],
    snrTowards: [],
    routeBack: [],
    snrBack: [],
  };
}
