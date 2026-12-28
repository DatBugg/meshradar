import { createContext, createElement, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type Locale = 'en' | 'es';

const DICTIONARY = {
  en: {
    skipToMain: 'Skip to main workspace',
    appSubtitle: 'Meshtastic RF Diagnostics, Fresnel LOS, Coverage & Protocol Analyzer',
    connectUsb: 'Connect USB',
    reconnectUsb: 'Quick USB',
    connectBle: 'Bluetooth',
    connecting: 'Connecting...',
    demoMode: 'Interactive Demo',
    importSnapshot: 'Open Snapshot',
    exportSnapshot: 'Share Snapshot',
    privacyFuzzLabel: 'Fuzz my GPS (~300m)',
    disconnect: 'Disconnect',
    shutdownNode: 'Shutdown Radio',
    commandPaletteBtn: 'Commands',
    themeDarkLabel: 'Obsidian Dark',
    themeLightLabel: 'Sunlight High-Contrast',
    themeToggleTitle: 'Switch between Dark Indoor and High-Contrast Sunlight theme',
    sonarOff: 'Sonar Off',
    sonarBlips: '0-Hop Blips',
    sonarGeiger: 'Geiger Aim',
    webApiUnsupported:
      'Direct USB/Bluetooth requires Chrome, Edge, or Brave (Desktop or Android). You can still inspect any real .meshradar.json snapshot in this browser.',
    kpiNodes: 'Mesh Nodes',
    kpiNodesSub: 'IndexedDB time-series',
    kpiDirect: '0-Hop Direct',
    kpiDirectSub: 'Heard without repeater',
    kpiCoverage: 'GPS / Hex Cells',
    kpiCoverageSub: 'Mapped RF footprint',
    kpiAirtime: 'Packets / Airtime',
    kpiAirtimeSub: 'Decoded SX1262 frames',
    tabRadar: 'Node Radar',
    tabMap: 'RF Map & Fresnel',
    tabSniffer: 'LoRa Wireshark',
    tabTopology: 'Topology & Symmetry',
    tabAntenna: 'Antenna A/B Lab',
    tabComms: 'Comms & Waypoints',
    searchPlaceholder: 'Filter node, !id, or hw...',
    filterAll: 'All',
    filterOnline: 'Online Now',
    onlineWindow15m: '< 15m active',
    onlineWindow60m: '< 1h active',
    onlineWindowLive: 'Live RF session',
    filterDirect: '0-Hop Direct',
    filterGps: 'With GPS',
    filterRouters: 'Routers',
    statusOnline: 'Online',
    statusRecent: 'Recent',
    statusOffline: 'Offline (NodeDB)',
    statusUnknown: 'NodeDB (No clock)',
    silentPingBtn: 'Auto Ping',
    pingingBtn: 'Pinging...',
    newWaypointBtn: '+ Mark Waypoint',
    cancelWaypointBtn: 'Cancel Waypoint',
    waypointPickBanner: 'Click anywhere on the map to drop and broadcast a Waypoint to the mesh.',
    autoAckNote:
      'Automatic Radio Replies: Both "Auto Ping" (silent firmware probe) and "RF Chat Ping" are answered 100% automatically by the remote node\'s LoRa chip—nobody needs to type back manually.',
    sortRecent: 'Recent',
    sortHops: 'Hops',
    sortSnr: 'SNR',
    sortAirtime: 'Airtime',
    colNode: 'Node',
    colHwRole: 'Hardware / Role',
    colHops: 'Hops / Relay',
    colSignal: 'Signal (SNR / RSSI)',
    colDistance: 'Distance',
    colTelemetry: 'Battery / ChUtil',
    colAirtime: 'Airtime',
    colLastHeard: 'Last Heard',
    colActions: 'Actions',
    yourNode: 'YOUR RADIO',
    directBadge: 'Direct 0-hop',
    traceBtn: 'Trace',
    tracingBtn: 'Tracing...',
    inspectBtn: 'Inspect',
    geigerPinBtn: 'Geiger',
    emptyRadar:
      'No nodes match yet. Connect your Meshtastic radio via USB or Bluetooth, or open a real .meshradar.json snapshot.',
    syncBrowserGps: 'Sync Browser GPS → Radio',
    syncingGps: 'Locating...',
    wardriveStart: 'Record Wardrive',
    wardriveStop: 'Stop Wardrive',
    exportGeoJson: 'GeoJSON',
    exportKml: 'KML',
    fresnelTitle: 'Topographic Line-of-Sight & 1st Fresnel Zone',
    fresnelHint: 'Select any two geolocated nodes to compute SRTM terrain clearance, Earth curvature (k=4/3), and knife-edge diffraction loss.',
    nodeA: 'Origin (Node A)',
    nodeB: 'Target (Node B)',
    mastA: 'Mast A (+m AGL)',
    mastB: 'Mast B (+m AGL)',
    losClear: 'Clear 60% Fresnel',
    losPartial: 'Partial Fresnel Zone',
    losBlocked: 'Terrain / Earth Blocked',
    fresnelClearance: 'Min Fresnel Clearance',
    diffractionLoss: 'Knife-Edge Loss',
    freeSpaceLoss: 'Free-Space Loss (FSPL)',
    mastSuggestion: 'Suggested Mast Lift',
    dropWaypointHint: 'Right-click anywhere on the map to broadcast a tactical Waypoint.',
    pauseStream: 'Pause',
    resumeStream: 'Resume',
    airtimeHogsTitle: 'Top Airtime Consumers',
    packetInspectorTitle: 'Deep Protobuf & SX1262 Frame Inspector',
    selectPacketHint: 'Select any frame in the stream to inspect decoded Protobuf fields, LoRa symbol airtime, relay byte, and raw hex payload.',
    autoTraceStart: 'Auto-Traceroute (45s Fair-Use)',
    autoTraceStop: 'Stop Auto-Traceroute',
    tableViewToggle: 'Accessible Table View',
    graphViewToggle: 'Interactive Force Graph',
    asymmetricTitle: 'Asymmetric RF Links Detected',
    asymmetricNone: 'No severe TX/RX SNR imbalance (>5.5 dB) detected across bidirectional links yet.',
    asymmetricExplainPower: 'High-power tower/router heard strongly locally, weak uplink back.',
    asymmetricExplainNoise: 'Local RF noise floor or antenna polarization mismatch.',
    antennaTitle: 'A/B Antenna & Placement Benchmark',
    antennaSubtitle: 'Eliminate guesswork: record Sample A, swap antenna or move your node, record Sample B, and measure paired per-peer dB gain.',
    recordA: 'Record Sample A',
    recordB: 'Record Sample B',
    stopRecording: 'Stop Capture',
    resetSamples: 'Reset Lab',
    exportScorecard: 'Download PNG Scorecard',
    winnerLabel: 'Benchmark Verdict',
    commsTitle: 'Tactical Channels, Direct Ping & ACK Diagnostics',
    broadcastChannel: 'Channel Broadcast',
    sendPlaceholder: 'Type message or RF test (max 200B)...',
    sendBtn: 'Transmit',
    quickPingBtn: 'Send RF Ping',
    ackSending: 'Awaiting RF ACK...',
    ackDirect: 'Direct Node ACK',
    ackImplicit: 'Mesh Relay ACK',
    ackFailed: 'Routing Failed',
    waypointsTitle: 'Active Mesh Waypoints',
    clearDbConfirm: 'Clear all locally persisted IndexedDB nodes, packets, and traces?',
    footerNote:
      'MeshRadar v2 · Open Source MIT · 100% Client-Side Web Serial + Web Bluetooth + IndexedDB · Zero Cloud Telemetry',
  },
  es: {
    skipToMain: 'Saltar al panel principal',
    appSubtitle: 'Diagnóstico RF Meshtastic, Línea de Vista Fresnel, Cobertura e Inspector LoRa',
    connectUsb: 'Conectar USB',
    reconnectUsb: 'Reconectar USB',
    connectBle: 'Bluetooth',
    connecting: 'Conectando...',
    demoMode: 'Modo Demo',
    importSnapshot: 'Abrir Captura',
    exportSnapshot: 'Compartir Captura',
    privacyFuzzLabel: 'Difuminar mi GPS (~300m)',
    disconnect: 'Desconectar',
    shutdownNode: 'Apagar Radio',
    commandPaletteBtn: 'Comandos',
    themeDarkLabel: 'Oscuro Interior',
    themeLightLabel: 'Exterior / Sol Alto Contraste',
    themeToggleTitle: 'Alternar entre modo Oscuro y modo Exterior de Alto Contraste al sol',
    sonarOff: 'Sonar Apagado',
    sonarBlips: 'Pulsos 0-Hop',
    sonarGeiger: 'Geiger Antena',
    webApiUnsupported:
      'La conexión directa USB/Bluetooth requiere Chrome, Edge o Brave (Escritorio o Android). Igual podés abrir e inspeccionar cualquier captura real .meshradar.json en este navegador.',
    kpiNodes: 'Nodos en Malla',
    kpiNodesSub: 'Series en IndexedDB',
    kpiDirect: 'Directos (0-Hop)',
    kpiDirectSub: 'Sin repetidor intermedio',
    kpiCoverage: 'GPS / Celdas Hex',
    kpiCoverageSub: 'Huella RF mapeada',
    kpiAirtime: 'Paquetes / Aire',
    kpiAirtimeSub: 'Tramas SX1262 medidas',
    tabRadar: 'Radar',
    tabMap: 'Mapa & Fresnel',
    tabSniffer: 'Wireshark LoRa',
    tabTopology: 'Topología',
    tabAntenna: 'Antenas A/B',
    tabComms: 'Chat & Waypoints',
    searchPlaceholder: 'Buscar nodo, !id o hw...',
    filterAll: 'Todos',
    filterOnline: 'Encendidos',
    onlineWindow15m: 'Activos < 15m',
    onlineWindow60m: 'Activos < 1h',
    onlineWindowLive: 'Solo RF en Vivo',
    filterDirect: 'Directos 0-hop',
    filterGps: 'Con GPS',
    filterRouters: 'Routers',
    statusOnline: 'Encendido',
    statusRecent: 'Reciente',
    statusOffline: 'Apagado / Viejo',
    statusUnknown: 'NodeDB (sin hora)',
    silentPingBtn: 'Ping Auto',
    pingingBtn: 'Pingeando...',
    newWaypointBtn: '+ Marcar Waypoint',
    cancelWaypointBtn: 'Cancelar Waypoint',
    waypointPickBanner: 'Hacé clic en cualquier punto del mapa para crear y transmitir el Waypoint a la malla.',
    autoAckNote:
      'Respuesta 100% Automática: Tanto el "Ping Auto" (silencioso por firmware, sin abrir chat) como el "Ping de Chat" los contesta automáticamente el chip LoRa del otro dispositivo; nadie tiene que responder a mano.',
    sortRecent: 'Reciente',
    sortHops: 'Saltos',
    sortSnr: 'SNR',
    sortAirtime: 'Airtime',
    colNode: 'Nodo',
    colHwRole: 'Hardware / Rol',
    colHops: 'Saltos / Relay',
    colSignal: 'Señal (SNR / RSSI)',
    colDistance: 'Distancia',
    colTelemetry: 'Batería / ChUtil',
    colAirtime: 'Tiempo Aire',
    colLastHeard: 'Última vez',
    colActions: 'Acciones',
    yourNode: 'TU RADIO',
    directBadge: 'Directo 0-hop',
    traceBtn: 'Trazar',
    tracingBtn: 'Trazando...',
    inspectBtn: 'Ficha',
    geigerPinBtn: 'Geiger',
    emptyRadar:
      'Todavía no hay nodos. Conectá tu radio Meshtastic por USB o Bluetooth, o abrí una captura real .meshradar.json.',
    syncBrowserGps: 'Fijar GPS del Navegador → Nodo',
    syncingGps: 'Ubicando...',
    wardriveStart: 'Grabar Cobertura',
    wardriveStop: 'Detener Grabación',
    exportGeoJson: 'GeoJSON',
    exportKml: 'KML',
    fresnelTitle: 'Línea de Vista Topográfica & 1.ª Zona de Fresnel',
    fresnelHint: 'Elegí dos nodos con GPS para calcular perfil de terreno SRTM, curvatura terrestre (k=4/3) y pérdida por difracción.',
    nodeA: 'Origen (Nodo A)',
    nodeB: 'Destino (Nodo B)',
    mastA: 'Mástil A (+m altura)',
    mastB: 'Mástil B (+m altura)',
    losClear: 'Fresnel 60% Despejada',
    losPartial: 'Zona Fresnel Parcial',
    losBlocked: 'Bloqueado por Terreno',
    fresnelClearance: 'Despeje Mínimo Fresnel',
    diffractionLoss: 'Pérdida Knife-Edge',
    freeSpaceLoss: 'Pérdida Espacio Libre',
    mastSuggestion: 'Elevación Sugerida',
    dropWaypointHint: 'Clic derecho en cualquier punto del mapa para emitir un Waypoint táctico.',
    pauseStream: 'Pausar',
    resumeStream: 'Reanudar',
    airtimeHogsTitle: 'Mayor Consumo de Aire (Airtime)',
    packetInspectorTitle: 'Inspector Profundo Protobuf & Trama SX1262',
    selectPacketHint: 'Seleccioná cualquier paquete para inspeccionar campos Protobuf decodificados, tiempo en aire LoRa, byte de relay y Hex crudo.',
    autoTraceStart: 'Auto-Traceroute (45s Uso Justo)',
    autoTraceStop: 'Detener Auto-Traceroute',
    tableViewToggle: 'Vista Tabular Accesible',
    graphViewToggle: 'Grafo Interactivo con Física',
    asymmetricTitle: 'Enlaces RF Asimétricos Detectados',
    asymmetricNone: 'No se detectaron desbalances severos TX/RX (>5.5 dB) en los enlaces bidireccionales todavía.',
    asymmetricExplainPower: 'Router/torre de alta potencia escuchado fuerte, retorno débil desde tu antena.',
    asymmetricExplainNoise: 'Piso de ruido RF local o diferencia de polarización de antena.',
    antennaTitle: 'Laboratorio Comparador A/B de Antenas y Posición',
    antennaSubtitle: 'Medí ganancia real: grabá la Muestra A, cambiá de antena o ubicación, grabá la Muestra B y compará ΔSNR/ΔRSSI nodo por nodo.',
    recordA: 'Grabar Muestra A',
    recordB: 'Grabar Muestra B',
    stopRecording: 'Detener Captura',
    resetSamples: 'Reiniciar Lab',
    exportScorecard: 'Descargar Tarjeta PNG',
    winnerLabel: 'Veredicto del Benchmark',
    commsTitle: 'Canales Tácticos, Ping Directo & Diagnóstico de ACK',
    broadcastChannel: 'Broadcast de Canal',
    sendPlaceholder: 'Escribí un mensaje o prueba RF (máx 200B)...',
    sendBtn: 'Transmitir',
    quickPingBtn: 'Enviar Ping RF',
    ackSending: 'Esperando ACK RF...',
    ackDirect: 'ACK Directo del Destino',
    ackImplicit: 'ACK Implícito (Retransmitido)',
    ackFailed: 'Fallo de Ruteo',
    waypointsTitle: 'Waypoints Activos en Malla',
    clearDbConfirm: '¿Limpiar todos los nodos, paquetes y trazas guardados en IndexedDB?',
    footerNote:
      'MeshRadar v2 · Open Source MIT · 100% Local en Navegador vía Web Serial + Web Bluetooth + IndexedDB · Cero Telemetría en Nube',
  },
} as const;

export type TranslationKey = keyof typeof DICTIONARY.en;

interface I18nContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: (key: TranslationKey) => string;
  formatAgo: (ts: number, now?: number) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function detectInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem('meshradar-locale');
    if (saved === 'en' || saved === 'es') return saved;
  } catch {
    // ignore
  }
  if (typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('es')) {
    return 'es';
  }
  return 'en';
}

export function I18nProvider({
  children,
  activeTabTitle,
}: {
  children: ReactNode;
  activeTabTitle?: string;
}) {
  const [locale, setLocaleState] = useState<Locale>(detectInitialLocale);

  const setLocale = (next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem('meshradar-locale', next);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    const base =
      locale === 'es'
        ? 'MeshRadar — Analizador RF & Cobertura Meshtastic'
        : 'MeshRadar — Meshtastic RF Analyzer & Coverage Studio';
    document.title = activeTabTitle ? `${activeTabTitle} | ${base}` : base;
  }, [locale, activeTabTitle]);

  const value = useMemo<I18nContextValue>(() => {
    const dict = DICTIONARY[locale];
    return {
      locale,
      setLocale,
      t: (key) => dict[key] ?? DICTIONARY.en[key],
      formatAgo: (ts: number, now = Date.now()) => {
        if (!ts || ts <= 0) return locale === 'es' ? 'sin hora (NodeDB)' : 'no clock (NodeDB)';
        const diffSec = Math.max(0, Math.floor((now - ts) / 1000));
        if (diffSec < 5) return locale === 'es' ? 'ahora' : 'just now';
        if (diffSec < 60) return locale === 'es' ? `hace ${diffSec}s` : `${diffSec}s ago`;
        const diffMin = Math.floor(diffSec / 60);
        if (diffMin < 60) return locale === 'es' ? `hace ${diffMin}m` : `${diffMin}m ago`;
        const diffHr = Math.floor(diffMin / 60);
        if (diffHr < 24) return locale === 'es' ? `hace ${diffHr}h` : `${diffHr}h ago`;
        const days = Math.floor(diffHr / 24);
        return locale === 'es' ? `hace ${days}d` : `${days}d ago`;
      },
    };
  }, [locale]);

  return createElement(I18nContext.Provider, { value }, children);
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
