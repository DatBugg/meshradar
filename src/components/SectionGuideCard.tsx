import { BookOpen, HelpCircle, X } from 'lucide-react';
import { useI18n } from '../i18n';

export type GuideKey = 'radar' | 'map' | 'sniffer' | 'topology' | 'antennalab' | 'comms' | 'console';

interface SectionGuideCardProps {
  activeTab: GuideKey;
  onHide: () => void;
}

interface GuideEntry {
  title: string;
  summary: string;
  steps: string[];
  legend: Array<{ color: string; label: string }>;
  tip: string;
}

const GUIDES: Record<'es' | 'en', Record<GuideKey, GuideEntry>> = {
  es: {
    radar: {
      title: 'Radar de Nodos',
      summary:
        'Es tu tablero principal: a la izquierda ves un radar circular con los nodos alrededor de tu radio; a la derecha, la lista con su señal real y estado.',
      steps: [
        'Activá el filtro "Encendidos" para ocultar nodos viejos guardados en la memoria del Heltec.',
        'Tocá [PING AUTO] en un nodo cercano (0-hop o 1-hop) para probar si hay ida y vuelta real sin mandar mensajes al chat.',
        'Hacé clic en cualquier blip del radar o en [FICHA] para ver gráficos históricos de SNR y batería.',
      ],
      legend: [
        { color: 'var(--rf-good)', label: 'Encendido / Bidireccional (buena señal)' },
        { color: 'var(--rf-mid)', label: 'Reciente o Solo RX (lo escuchás pero tu TX no vuelve)' },
        { color: 'var(--text-muted)', label: 'Historial viejo (apagado o fuera de alcance)' },
      ],
      tip: 'Si todos tus nodos marcan -13 a -15 dB, estás en piso de ruido interior: separá la antena 15 cm del marco metálico o acercala a la ventana.',
    },
    map: {
      title: 'Mapa RF & Fresnel',
      summary:
        'Muestra la ubicación geográfica de los nodos con GPS y calcula si hay línea de vista real entre dos puntos usando relieve topográfico.',
      steps: [
        'Tocá "Fijar GPS del Navegador → Nodo" para darle tu ubicación a placas sin GPS como el Heltec V4.',
        'Elegí Origen y Destino a la derecha y mové los sliders de Mástil (+m) para simular cuánto subir tu antena y despejar la Zona de Fresnel.',
        'Usá "+ Marcar Waypoint" o "Grabar Cobertura" para pintar un mapa hexagonal mientras te movés.',
      ],
      legend: [
        { color: '#10b981', label: 'Tu radio / Nodos directos 0-hop' },
        { color: '#22d3ee', label: 'Routers y enlaces verificados por Traceroute' },
        { color: '#facc15', label: 'Línea de análisis Fresnel seleccionada' },
      ],
      tip: 'Para un enlace LoRa limpio en 926 MHz necesitás al menos 60% de la 1.ª Zona de Fresnel libre de obstáculos.',
    },
    sniffer: {
      title: 'Wireshark LoRa',
      summary:
        'Es un analizador de tráfico en vivo: captura y decodifica cada paquete LoRa que pasa por el aire (telemetría, GPS, textos, ACKs y errores).',
      steps: [
        'Dejá el radio escuchando y filtrá por tipo (TELEMETRY, POSITION, ROUTING, TRACEROUTE).',
        'Hacé clic en cualquier fila para ver a la derecha todos los campos Protobuf decodificados y el Hex crudo.',
        'Mirá la barra superior "Mayor Consumo de Aire" para detectar nodos que saturan el canal.',
      ],
      legend: [
        { color: 'var(--rf-good)', label: 'TELEMETRY (batería, voltaje, ChUtil)' },
        { color: 'var(--rf-mid)', label: 'POSITION (coordenadas, altura, satélites)' },
        { color: 'var(--accent-cyan)', label: 'TRACEROUTE / ROUTING (ACK y errores)' },
      ],
      tip: 'Usá "Pausar" para congelar la lista e inspeccionar un paquete sin que se mueva la pantalla.',
    },
    topology: {
      title: 'Topología & Simetría',
      summary:
        'Muestra cómo se conectan los nodos entre sí mediante saltos. Cada círculo punteado representa una distancia en saltos desde tu radio en el centro.',
      steps: [
        'El círculo del centro es TU RADIO. El 1.er anillo son nodos directos (0-hop); el 2.º anillo son nodos a 1 salto; el 3.er anillo a 2+ saltos.',
        'Hacé clic en cualquier nodo del grafo y tocá "Trazar" (o arrastralo con el mouse / hacé zoom con la rueda) para ver qué repetidores usa.',
        'Revisá "Enlaces RF Asimétricos": te avisa cuando escuchás fuerte a una torre pero ella casi no te escucha a vos.',
      ],
      legend: [
        { color: 'var(--accent-primary)', label: 'Centro: Tu radio local' },
        { color: 'var(--rf-good)', label: 'Verde: Nodo directo 0-hop / Enlace directo' },
        { color: 'var(--accent-cyan)', label: 'Celeste: Router / Ruta confirmada por Traceroute' },
        { color: 'var(--rf-mid)', label: 'Ámbar: Enlace asimétrico (TX vs RX desbalanceado)' },
      ],
      tip: 'Si preferís leer los enlaces en formato lista, tocá "Vista Tabular Accesible" arriba.',
    },
    antennalab: {
      title: 'Laboratorio Antenas A/B',
      summary:
        'Sirve para comparar científicamente dos antenas o dos ubicaciones (ej. escritorio vs balcón) midiendo ganancia real en dB contra los mismos vecinos.',
      steps: [
        'Poné un nombre a Setup A (ej. "Antena stock") y tocá "Grabar Muestra A" durante 2–3 minutos.',
        'Detené la captura, cambiá la antena o mové el nodo, y tocá "Grabar Muestra B".',
        'Revisá el veredicto (ΔSNR, ΔRSSI y nodos 0-hop ganados) y descargá la tarjeta PNG.',
      ],
      legend: [
        { color: 'var(--rf-good)', label: 'Ganancia positiva (+dB) en Setup B' },
        { color: 'var(--rf-bad)', label: 'Pérdida (-dB) respecto a Setup A' },
      ],
      tip: 'Mantené la misma duración de grabación (5–10 min) en Setup A y Setup B para que el promedio por nodo compartido sea justo.',
    },
    comms: {
      title: 'Chat ACK & Waypoints',
      summary:
        'Te permite mandar mensajes de prueba a canales públicos, DMs directos y marcar puntos tácticos (Waypoints) en el mapa de toda la malla.',
      steps: [
        'Elegí el Canal #0 (Broadcast) o un nodo puntual (DM) en la barra izquierda.',
        'Tocá "Enviar Ping RF" para comprobar si tu transmisión sale al aire (los radios responden ACK automáticamente).',
        'Usá la pestaña "Waypoints" arriba para crear o revisar puntos compartidos en el mapa.',
      ],
      legend: [
        { color: 'var(--rf-good)', label: 'ACK Directo: el nodo destino confirmó recepción' },
        { color: 'var(--accent-cyan)', label: 'ACK Implícito: un repetidor rebotó tu mensaje' },
        { color: 'var(--rf-bad)', label: 'Fallo de Ruteo: ningún nodo pudo retransmitirlo' },
      ],
      tip: 'Para saber rápido si tu antena llega a la malla, probá primero un Broadcast en Canal #0 antes que un DM directo.',
    },
    console: {
      title: 'Terminal RF & Calc',
      summary:
        'Consola en vivo de comandos enviados al radio y respuestas recibidas, más calculadora RF de banco (dBm↔mW, ROE/SWR y FSPL).',
      steps: [
        'Mirá la terminal izquierda para confirmar en tiempo real cada comando TX, Traceroute y cambio de configuración.',
        'Usá la calculadora derecha para convertir dBm a mW/W y estimar el impacto real del ROE (SWR) en tu antena.',
      ],
      legend: [
        { color: 'var(--accent-cyan)', label: 'Comando enviado al radio (>)' },
        { color: 'var(--rf-good)', label: 'Confirmación / ACK recibido (✓)' },
        { color: 'var(--rf-bad)', label: 'Error o sin retorno RF (✗)' },
      ],
      tip: 'En Heltec V4, 20 dBm de drive SX1262 equivale a ~27.5 dBm (560 mW) reales; subir más solo comprime el PA.',
    },
  },
  en: {
    radar: {
      title: 'Node Radar',
      summary:
        'Your primary RF command view: a live circular radar scope on the left and a clean directory of nearby mesh nodes with SNR bargraphs on the right.',
      steps: [
        'Enable the "Online Now" filter to hide stale historical nodes from the radio Flash NodeDB.',
        'Click [AUTO PING] on a 0-hop or 1-hop peer to verify real 2-way RF reachability silently without spamming chat.',
        'Click any radar blip or [INSPECT] to open historical SNR, RSSI, and battery sparklines.',
      ],
      legend: [
        { color: 'var(--rf-good)', label: 'Online / 2-Way Verified (strong link)' },
        { color: 'var(--rf-mid)', label: 'Recent or RX-Only (heard one-way, no TX return)' },
        { color: 'var(--text-muted)', label: 'Offline / Stale NodeDB history' },
      ],
      tip: 'If all peers sit around -13 to -15 dB, you are at the indoor noise floor—keep the antenna vertical and clear of window frames.',
    },
    map: {
      title: 'RF Map & Fresnel',
      summary:
        'Plots geolocated mesh nodes and computes real topographic Line-of-Sight and 1st Fresnel Zone clearance between any two nodes.',
      steps: [
        'Click "Sync Browser GPS → Radio" to give GPS-less boards (like Heltec V4) exact coordinates.',
        'Pick Origin and Target on the right and slide Mast A/B (+m) to simulate roof height clearance.',
        'Use "+ Mark Waypoint" or "Record Wardrive" to log hexagonal RF coverage cells.',
      ],
      legend: [
        { color: '#10b981', label: 'Your radio / Direct 0-hop nodes' },
        { color: '#22d3ee', label: 'Routers & Traceroute-verified links' },
        { color: '#facc15', label: 'Active Fresnel LOS analysis vector' },
      ],
      tip: 'Aim for at least 60% clearance of the 1st Fresnel Zone for a reliable 915/926 MHz LoRa link.',
    },
    sniffer: {
      title: 'LoRa Wireshark',
      summary:
        'Live passive protocol analyzer: decodes every over-the-air Meshtastic frame, Protobuf fields, SX1262 airtime in ms, and raw hex.',
      steps: [
        'Filter the live stream by port type (TELEMETRY, POSITION, ROUTING, TRACEROUTE).',
        'Click any row to inspect decoded fields, hop budget, relay byte, and raw hex payload.',
        'Watch "Top Airtime Consumers" to spot noisy nodes congesting the channel.',
      ],
      legend: [
        { color: 'var(--rf-good)', label: 'TELEMETRY (battery, voltage, ChUtil)' },
        { color: 'var(--rf-mid)', label: 'POSITION (GPS, altitude, satellites)' },
        { color: 'var(--accent-cyan)', label: 'TRACEROUTE / ROUTING (ACKs & errors)' },
      ],
      tip: 'Use "Pause" to freeze incoming frames while inspecting a packet.',
    },
    topology: {
      title: 'Topology & Symmetry',
      summary:
        'Visualizes how nodes connect across hops. Each concentric dashed ring represents hop distance outward from your radio at the center.',
      steps: [
        'The center dot is YOUR RADIO. Ring 1 = direct 0-hop peers; Ring 2 = 1-hop peers; Ring 3 = 2+ hops.',
        'Click any node to Trace its route, drag nodes to untangle overlaps, or scroll to zoom.',
        'Check "Asymmetric RF Links" to spot high-power towers you hear strongly that cannot hear you back.',
      ],
      legend: [
        { color: 'var(--accent-primary)', label: 'Center: Your local radio' },
        { color: 'var(--rf-good)', label: 'Green: Direct 0-hop peer / Direct link' },
        { color: 'var(--accent-cyan)', label: 'Cyan: Router / Traceroute path' },
        { color: 'var(--rf-mid)', label: 'Amber: Asymmetric TX/RX link imbalance' },
      ],
      tip: 'Switch to "Accessible Table View" anytime if you prefer inspecting links as a flat list.',
    },
    antennalab: {
      title: 'Antenna A/B Lab',
      summary:
        'Measures real dB gain between two antennas or placements by comparing paired SNR and RSSI against the same peer nodes.',
      steps: [
        'Label Setup A (e.g. "Stock Stubby") and click "Record Sample A" for 2–3 minutes.',
        'Stop capture, swap antenna or move to the balcony, and click "Record Sample B".',
        'Check the verdict (ΔSNR, ΔRSSI, 0-hop gain) and download a shareable PNG scorecard.',
      ],
      legend: [
        { color: 'var(--rf-good)', label: 'Positive dB gain in Setup B' },
        { color: 'var(--rf-bad)', label: 'Signal loss vs Setup A' },
      ],
      tip: 'Keep the same recording duration (5–10 min) for Setup A and Setup B so paired per-peer averages stay comparable.',
    },
    comms: {
      title: 'Comms & Waypoints',
      summary:
        'Send channel broadcasts, direct unicast pings with real LoRa ACK diagnostics, and shared tactical map Waypoints.',
      steps: [
        'Select Channel #0 (Broadcast) or a specific peer node (DM).',
        'Click "Send RF Ping" to test transmit reachability—remote radios return ACKs automatically.',
        'Use the right form to broadcast a named GPS Waypoint to the mesh.',
      ],
      legend: [
        { color: 'var(--rf-good)', label: 'Direct Node ACK: destination confirmed receipt' },
        { color: 'var(--accent-cyan)', label: 'Mesh Relay ACK: a neighbor rebroadcasted your packet' },
        { color: 'var(--rf-bad)', label: 'Routing Failed: no relay or peer acknowledged' },
      ],
      tip: 'Testing Channel #0 Broadcast first is the fastest way to verify your radio is reaching the local mesh.',
    },
    console: {
      title: 'RF Terminal & Calc',
      summary:
        'Live command & event console showing every packet/config sent to your radio, paired with a dBm↔mW, SWR/ROE, and FSPL bench calculator.',
      steps: [
        'Watch the left terminal to verify every TX, Traceroute, and radio config commit in real time.',
        'Use the bench calculator on the right to convert dBm to mW/W and compute antenna SWR mismatch loss.',
      ],
      legend: [
        { color: 'var(--accent-cyan)', label: 'Command sent to radio (>)' },
        { color: 'var(--rf-good)', label: 'ACK / confirmation received (✓)' },
        { color: 'var(--rf-bad)', label: 'Error / no RF reply (✗)' },
      ],
      tip: 'On Heltec V4, 20 dBm SX1262 drive yields ~27.5 dBm (560 mW) real PA output; higher drive enters compression.',
    },
  },
};

export function SectionGuideCard({ activeTab, onHide }: SectionGuideCardProps) {
  const { locale } = useI18n();
  const guide = GUIDES[locale][activeTab];

  return (
    <aside className="guide-card" aria-label={guide.title}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontFamily: 'var(--font-mono)',
            fontSize: '0.76rem',
            fontWeight: 700,
            color: 'var(--accent-primary)',
            letterSpacing: '0.03em',
          }}
        >
          <BookOpen size={14} aria-hidden="true" />
          {locale === 'es' ? 'GUÍA DE SECCIÓN' : 'SECTION GUIDE'}
        </span>
        <button
          type="button"
          className="btn btn-sm"
          style={{ minBlockSize: 24, padding: '0.1rem 0.35rem' }}
          onClick={onHide}
          aria-label={locale === 'es' ? 'Ocultar guía lateral' : 'Hide side guide'}
          title={locale === 'es' ? 'Ocultar guía' : 'Hide guide'}
        >
          <X size={13} aria-hidden="true" />
        </button>
      </div>

      <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.02rem' }}>
        {guide.title}
      </h2>

      <p style={{ margin: 0, fontSize: '0.8rem', lineHeight: 1.5, color: 'var(--text-secondary)' }}>
        {guide.summary}
      </p>

      <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.6rem' }}>
        <strong
          style={{
            display: 'block',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.72rem',
            color: 'var(--text-primary)',
            marginBottom: '0.4rem',
          }}
        >
          {locale === 'es' ? 'CÓMO USARLA' : 'HOW TO USE'}
        </strong>
        <ol
          style={{
            margin: 0,
            paddingInlineStart: '1.1rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.4rem',
            fontSize: '0.77rem',
            lineHeight: 1.45,
            color: 'var(--text-secondary)',
          }}
        >
          {guide.steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </div>

      <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.6rem' }}>
        <strong
          style={{
            display: 'block',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.72rem',
            color: 'var(--text-primary)',
            marginBottom: '0.4rem',
          }}
        >
          {locale === 'es' ? 'QUÉ SIGNIFICA CADA COLOR' : 'COLOR LEGEND'}
        </strong>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          {guide.legend.map((item, i) => (
            <div
              key={i}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.45rem',
                fontSize: '0.75rem',
                color: 'var(--text-secondary)',
              }}
            >
              <span
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: 999,
                  background: item.color,
                  marginTop: 4,
                  flexShrink: 0,
                }}
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </div>
          ))}
        </div>
      </div>

      <div
        style={{
          marginTop: 'auto',
          padding: '0.55rem 0.65rem',
          borderRadius: 'var(--radius-sm)',
          background: 'var(--bg-inset)',
          border: '1px solid var(--border-subtle)',
          fontSize: '0.74rem',
          lineHeight: 1.45,
          color: 'var(--text-secondary)',
          display: 'flex',
          gap: '0.4rem',
          alignItems: 'flex-start',
        }}
      >
        <HelpCircle size={14} color="var(--accent-primary)" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
        <span>{guide.tip}</span>
      </div>
    </aside>
  );
}
