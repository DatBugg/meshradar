<div align="center">

<p>
  <a href="README.md">English</a> &nbsp;·&nbsp; <strong>Español</strong>
</p>

<img src="docs/hero-banner.svg" alt="MeshRadar // RF-926 — Cabina RF 100% Local para Meshtastic" width="100%" />

<p>
  <a href="#arranque-rápido">Arranque Rápido</a> &nbsp;·&nbsp;
  <a href="#por-dentro-de-la-app">Recorrido</a> &nbsp;·&nbsp;
  <a href="#comparativa">Comparativa</a> &nbsp;·&nbsp;
  <a href="#arquitectura">Arquitectura</a> &nbsp;·&nbsp;
  <a href="#guía-de-campo-y-especificaciones">Guía y Specs</a>
</p>

<br />

<img src="docs/meshradar-tour.gif" alt="Recorrido de MeshRadar // RF-926" width="100%" />

</div>

<br />

## Arranque Rápido

Requiere **Node.js 20+** y **Chrome / Edge / Brave / Arc** *(o Chrome en Android para Wardriving por BLE)*.

```bash
git clone https://github.com/DatBugg/meshradar.git
cd meshradar
npm install && npm start
```

Abre **`http://localhost:3005`** automáticamente. Conectá cualquier radio con firmware oficial de Meshtastic por **USB Serial**, **Bluetooth (BLE)** o **Wi-Fi Local (`meshtastic.local`)** — o abrí una captura `.meshradar.json` offline.

> [!TIP]
> Cerrá otras pestañas o apps de Meshtastic que estén usando el puerto USB antes de conectar (para BLE, cerrá un segundo la app del celular ya que Meshtastic permite 1 solo cliente BLE a la vez).

---

## Por Dentro de la App

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/home-mission-control.png" alt="Inicio Mission Control" />
      <br /><br />
      <strong>0 · Inicio (Mission Control)</strong><br />
      <sub>Conexión en 1 clic por USB Serial (auto-reconexión), Bluetooth BLE, Wi-Fi/HTTP local, capturas offline <code>.meshradar.json</code> y FAQ RF integrada.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/radar-radio-kpi.png" alt="Radar y Mi Radio" />
      <br /><br />
      <strong>1 · Radar &amp; Mi Radio</strong><br />
      <sub>6 KPIs reales de hardware (MHz, alerta de compresión PA/FEM, caída VBAT/LDO, ChUtil%), ajustes completos de radio + apagado OLED en 1 clic, radar CRT P31 y Multi-Ping.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/map-3d-neon.png" alt="Mapa 3D y Fresnel LOS" />
      <br /><br />
      <strong>2 · Mapa 3D &amp; Fresnel LOS</strong><br />
      <sub>MapLibre GL con edificios 3D extruidos (4 estilos), hexágonos de cobertura SNR, Walk-Test / Wardriving (GeoJSON/KML) y perfil topográfico SRTM + 1.ª Zona de Fresnel.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/chat-ack.png" alt="Chat ACK de 3 Niveles y Waypoints" />
      <br /><br />
      <strong>3 · Chat ACK (3 Niveles) &amp; Waypoints</strong><br />
      <sub>Canales y DMs con contador pasivo de rebotes RF (0 airtime extra), Grupo ACK (Multi-DM), Auto-recibo opcional, notificaciones de escritorio y log <code>.txt</code>.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/topology-lab.png" alt="Topología y Lab Antenas A/B" />
      <br /><br />
      <strong>4a · Topología &amp; Lab Antenas A/B</strong><br />
      <sub>Grafo RF orgánico (filtra ruido viejo de la flash), ranking pasivo de Top Relays, detector de asimetría TX/RX y benchmark pareado de antenas A/B con Scorecard PNG.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/rf-console-calc.png" alt="Wireshark LoRa y Calc RF" />
      <br /><br />
      <strong>4b · Wireshark LoRa &amp; Calc RF</strong><br />
      <sub>Sniffer Protobuf en vivo, terminal de comandos/eventos de radio y calculadoras instantáneas de <code>dBm ↔ mW</code>, <code>ROE/SWR ↔ Return Loss</code> y <code>FSPL</code>.</sub>
    </td>
  </tr>
</table>

---

## Comparativa

Portabilidad sin servidor de una app local combinada con instrumental real de laboratorio RF — sin Docker, sin bases externas y sin MQTT.

| Capacidad | **MeshRadar** | `meshtastic/web` | `MeshMonitor` | `MeshSense` |
|---|:---:|:---:|:---:|:---:|
| Sin backend *(sin Docker / DB / MQTT)* | **✓** | ✓ | — | ✓ |
| USB Serial + Bluetooth BLE + Wi-Fi/HTTP | **✓** | ✓ | ◐ | ✓ |
| Filtro real de nodos vivos + KPIs de hardware | **✓** | — | ◐ | ◐ |
| Config de radio completa + apagado OLED en 1 clic | **✓** | ✓ | ◐ | — |
| Mapa 3D vectorial + Fresnel SRTM + Wardriving | **✓** | — | — | — |
| Benchmark pareado de antenas A/B + Scorecard PNG | **✓** | — | — | — |
| Chat ACK 3 niveles + Wireshark LoRa + Calc RF | **✓** | — | ◐ | ◐ |

<sub>`✓` Completo &nbsp;·&nbsp; `◐` Parcial &nbsp;·&nbsp; `—` No disponible</sub>

---

## Arquitectura

Todo corre localmente dentro de tu navegador. Tus claves, NodeDB, mensajes y recorridos GPS nunca salen de tu equipo.

<div align="center">
  <img src="docs/architecture.svg" alt="Arquitectura 100% Local de MeshRadar" width="100%" />
</div>

---

## Guía de Campo y Especificaciones

<details>
<summary><strong>Recetas de Campo</strong> — Apagar OLED, Ping 2-Way, Wardriving y Antenas A/B</summary>
<br />

- **Ahorrar batería / evitar burn-in del OLED:** `Radar & Mi Radio → Ajustes` → tocá **`1s`** o **`15s`** para apagar la pantalla.
- **Validar alcance real ida y vuelta:** activá **Encendidos** (oculta nodos viejos de la flash) → tocá **Multi-Ping Cercanos** (barrido espaciado cada 2.5s) → hacé clic en cualquier pill para ver saltos y SNR de ida/vuelta.
- **Wardriving + Fresnel:** conectá por BLE en Chrome Android → `Mapa 3D` → **Grabar Wardrive** (Wake Lock activo) → tocá dos nodos con GPS para ver elevación SRTM y 1.ª Zona de Fresnel → exportá **GeoJSON / KML**.
- **Comparar 2 antenas (A/B):** `Red & Lab → Antenas A/B` → grabá 5–10 min con Antena A, cambiá a Antena B en el mismo lugar → revisá el **$\Delta\text{dB}$ pareado** solo sobre nodos compartidos → descargá tu **Scorecard PNG**.

</details>

<details>
<summary><strong>Motor de Física RF y Persistencia</strong> — Semtech AN1200.22, ITU-R P.526, IndexedDB</summary>
<br />

- **Airtime LoRa (`src/rfMath.ts`):** duración exacta de símbolo según Semtech AN1200.22, Low Data Rate Optimization (`DE = 1` cuando $T_{\text{sym}} \ge 16\text{ ms}$) y tiempo en aire por paquete en ms.
- **1.ª Zona de Fresnel y Difracción:** $r_1 = \sqrt{\frac{\lambda d_1 d_2}{d_1 + d_2}}$ con curvatura terrestre $k = 4/3$ y pérdida por filo de cuchillo ITU-R P.526 $J(\nu)$.
- **FSPL y ROE/SWR:** $\text{FSPL} = 20\log_{10}(d_{\text{km}}) + 20\log_{10}(f_{\text{MHz}}) + 32.44$; $\Gamma = \frac{\text{ROE}-1}{\text{ROE}+1}$, Return Loss y pérdida por desadaptación.
- **Alerta PA Heltec V4 (`KCT8103L / 8103`):** avisa cuando el drive SX1262 supera `20–22 dBm` (~`27.5 dBm / 562 mW` reales) para evitar compresión del PA y caída del LDO.
- **Persistencia local (`src/storage.ts`):** 7 stores en IndexedDB (`nodes`, `packets`, `traces`, `edges`, `messages`, `wardrive`, `antenna`) + snapshots `.meshradar.json` con fuzzing GPS opcional (`~300m`).
- **Stack:** React 19 · TypeScript 5 · Vite 6 · MapLibre GL v5 · `@meshtastic/core` · Tests nativos en Node (`npm test`, 8/8) · GitHub Actions CI.

</details>

<details>
<summary><strong>Atajos, Navegadores y Solución de Problemas</strong></summary>
<br />

| Teclas | Sección |
|---|---|
| `0` · `1`/`F1` · `2`/`F2` · `3`/`F3` · `4`/`F4` | Inicio · Radar · Mapa 3D · Chat · Red &amp; Lab |
| `⌘K` / `Ctrl+K` | Paleta global de comandos |

- **Chrome / Edge / Brave / Arc (Escritorio):** USB Serial + BLE + Wi-Fi/HTTP.
- **Chrome en Android:** BLE + Wi-Fi/HTTP. **Safari / Firefox:** solo Wi-Fi/HTTP.
- **Puerto USB ocupado:** cerrá `client.meshtastic.org`, la app nativa de Meshtastic o cualquier monitor serial.
- **Wi-Fi bloqueado bajo HTTPS:** ejecutá siempre en `http://localhost:3005` (`npm start`) para evitar bloqueos de contenido mixto.

</details>

---

<div align="center">

<p>
  <strong>Creado por <a href="https://gjgalante.com">Gonzalo Galante</a></strong>
</p>

<p>
  <a href="https://gjgalante.com">gjgalante.com</a> &nbsp;·&nbsp;
  <a href="https://labs.gjgalante.com">labs.gjgalante.com</a> &nbsp;·&nbsp;
  <a href="https://arcade.gjgalante.com">arcade.gjgalante.com</a> &nbsp;·&nbsp;
  <a href="https://hackathons.gjgalante.com">hackathons.gjgalante.com</a>
</p>

<p>
  <a href="https://x.com/GJGalante1">X</a> &nbsp;·&nbsp;
  <a href="https://www.youtube.com/@gjgalante">YouTube</a> &nbsp;·&nbsp;
  <a href="https://www.instagram.com/gjgalante/">Instagram</a> &nbsp;·&nbsp;
  <a href="https://www.linkedin.com/in/gonzalo-galante/">LinkedIn</a> &nbsp;·&nbsp;
  <a href="https://github.com/DatBugg">GitHub</a>
</p>

<br />

<sub>
  <b>Política sin datos falsos:</b> sin modos demo, sin nodos inventados ni telemetría sintética — todo arranca limpio en <code>0</code> hasta conectar una radio real.<br />
  <a href="LICENSE">Licencia MIT</a>
</sub>

</div>
