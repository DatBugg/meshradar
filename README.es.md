<div align="center">

<p>
  <a href="README.md">🇺🇸 English</a> &nbsp;·&nbsp; <b>🇪🇸 Español</b>
</p>

<img src="public/icon.svg" alt="MeshRadar // RF-926" width="80" height="80" />

<h1>MeshRadar // RF-926</h1>

<p>
  <b>Cabina de Diagnóstico RF 100% Local para Meshtastic</b> — Mapa 3D, Zona de Fresnel, Lab Antenas A/B y Wireshark LoRa.<br />
  <i>Conectá cualquier radio con firmware oficial por USB, BLE o Wi-Fi. Sin Docker · Sin Nube · Sin Datos Falsos.</i>
</p>

<p>
  <a href="LICENSE"><img src="https://img.shields.io/badge/Licencia-MIT-00e676?style=flat-square" alt="Licencia MIT" /></a>
  <img src="https://img.shields.io/badge/USB_·_BLE_·_Wi--Fi-Firmware_Oficial-10b981?style=flat-square" alt="Transportes" />
  <img src="https://img.shields.io/badge/MapLibre_GL-Vector_3D-38bdf8?style=flat-square" alt="MapLibre 3D" />
  <img src="https://img.shields.io/badge/100%25_Local-Sin_Backend-1e293b?style=flat-square" alt="Sin Backend" />
  <img src="https://img.shields.io/badge/Interfaz-ES_%2F_EN-22c55e?style=flat-square" alt="Interfaz Bilingüe" />
</p>

<p>
  <a href="#-arranque-rápido">Arranque Rápido</a> &nbsp;·&nbsp;
  <a href="#-por-dentro-de-la-app">Recorrido Visual</a> &nbsp;·&nbsp;
  <a href="#-comparativa">Comparativa</a> &nbsp;·&nbsp;
  <a href="#-guía-de-campo-y-detalle-técnico">Guía y Detalle Técnico</a>
</p>

<br />

<img src="docs/meshradar-tour.gif" alt="Recorrido de MeshRadar // RF-926" width="100%" />

</div>

<br />

## ⚡ Arranque Rápido

> [!NOTE]
> Corre 100% local en **Chrome / Edge / Brave / Arc** (USB, BLE, Wi-Fi) o **Chrome en Android** (Wardriving por BLE). Requiere **Node.js 20+**.

```bash
git clone https://github.com/DatBugg/meshradar.git
cd meshradar
npm install && npm start
```

Abre automáticamente **`http://localhost:3005`**. Conectá tu radio por **USB Serial**, **Bluetooth (BLE)** o **Wi-Fi Local (`meshtastic.local`)** — o arrastrá una captura `.meshradar.json` para analizarla sin conexión.

> [!TIP]
> **Antes de conectar:** cerrá otras pestañas o apps de Meshtastic que estén usando el puerto USB (o cerrá un segundo la app del celular para BLE, ya que Meshtastic acepta 1 solo cliente Bluetooth a la vez).

---

## 🎛️ Por Dentro de la App

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/home-mission-control.png" alt="Centro de Misión" />
      <br /><br />
      <b>0 · Inicio (Mission Control)</b><br />
      <sub>Conexión en 1 clic por USB Serial (con auto-reconexión), Bluetooth BLE y Wi-Fi/HTTP local, carga de capturas <code>.meshradar.json</code> y FAQ RF integrada.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/radar-radio-kpi.png" alt="Radar y Telemetría de Radio" />
      <br /><br />
      <b>1 · Radar &amp; Mi Radio</b><br />
      <sub>6 KPIs reales de hardware (MHz, alerta de compresión PA/FEM, caída VBAT/LDO, ChUtil%), ajustes completos de radio + apagado OLED en 1 clic, radar CRT P31 y Multi-Ping secuencial.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/map-3d-neon.png" alt="Mapa 3D y Estudio Fresnel" />
      <br /><br />
      <b>2 · Mapa 3D &amp; Fresnel LOS</b><br />
      <sub>MapLibre GL con edificios 3D extruidos (4 estilos), hexágonos de cobertura SNR, Walk-Test / Wardriving (GeoJSON/KML) y perfil topográfico SRTM + 1.ª Zona de Fresnel con simulador de mástil.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/chat-ack.png" alt="Chat ACK de 3 Niveles y Waypoints" />
      <br /><br />
      <b>3 · Chat ACK (3 Niveles) &amp; Waypoints</b><br />
      <sub>Canales y DMs con contador pasivo de rebotes RF (0 airtime extra), Grupo ACK (Multi-DM), Auto-recibo opcional, notificaciones de escritorio y exportación de log <code>.txt</code>.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/topology-lab.png" alt="Topología y Ranking de Repetidores" />
      <br /><br />
      <b>4a · Topología &amp; Lab Antenas A/B</b><br />
      <sub>Grafo orgánico (filtra el ruido viejo de la flash), ranking pasivo de Top Relays, detector de enlaces asimétricos TX/RX y benchmark pareado de antenas A/B con Scorecard PNG.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/rf-console-calc.png" alt="Wireshark LoRa y Calculadora RF" />
      <br /><br />
      <b>4b · Wireshark LoRa &amp; Calc RF</b><br />
      <sub>Sniffer Protobuf en vivo, consola de comandos/eventos de radio y calculadoras instantáneas de <code>dBm ↔ mW</code>, <code>ROE/SWR ↔ Pérdida de retorno</code> y <code>FSPL</code>.</sub>
    </td>
  </tr>
</table>

---

## ⚖️ Comparativa

Pensada para unir la **portabilidad sin servidor** de una app local con **instrumental real de laboratorio RF** — sin Docker, sin bases externas y sin MQTT:

| Capacidad | **MeshRadar** | `meshtastic/web` | `MeshMonitor` | `MeshSense` |
|---|:---:|:---:|:---:|:---:|
| **100% Local** *(sin Docker / DB / MQTT)* | 🟢 PWA Local | 🟢 | ⚪ Servidor | 🟢 Desktop |
| **USB + BLE + Wi-Fi/HTTP** | 🟢 Los 3 | 🟢 | 🟡 Único | 🟢 |
| **Filtro real de nodos vivos + KPIs de hardware** | 🟢 | ⚪ | 🟡 | 🟡 |
| **Config de Radio + Apagado OLED en 1 clic** | 🟢 | 🟢 | 🟡 | ⚪ |
| **Mapa 3D + Fresnel SRTM + Wardriving** | 🟢 | ⚪ | ⚪ | ⚪ |
| **Benchmark Antenas A/B + Scorecard PNG** | 🟢 | ⚪ | ⚪ | ⚪ |
| **Chat ACK 3 niveles + Wireshark + Calc RF** | 🟢 | ⚪ | 🟡 | 🟡 |

<sub>🟢 Completo &nbsp;·&nbsp; 🟡 Parcial &nbsp;·&nbsp; ⚪ No disponible</sub>

---

## 🧠 Arquitectura

Tus claves, NodeDB, mensajes y recorridos GPS se guardan **100% en el IndexedDB de tu navegador**. Nada sale a la nube ni se mezcla con otros usuarios.

```mermaid
flowchart LR
    Mesh(("Malla LoRa<br/>RF Sub-GHz")) <-->|"RF"| Radio["Radio Meshtastic Oficial<br/>Heltec · RAK · LilyGO"]
    Radio <-->|"USB · BLE · LAN"| Browser["MeshRadar PWA Local<br/>Protobuf · Física RF · Mapa 3D · IndexedDB"]
```

---

## 📚 Guía de Campo y Detalle Técnico

<details>
<summary><b>🧭 Recetas de Campo</b> — Apagar OLED, Ping Bidireccional, Wardriving y Antenas A/B</summary>
<br />

- **Ahorrar batería / evitar burn-in del OLED:** `Radar & Mi Radio → Ajustes` → tocá **`🌙 1s`** o **`15s`** para apagar la pantalla.
- **Validar alcance real ida y vuelta:** activá **Encendidos** (oculta nodos viejos de la memoria flash) → tocá **Multi-Ping Cercanos** (barrido espaciado cada 2.5s) → hacé clic en cualquier pill para ver saltos y SNR de ida/vuelta.
- **Wardriving + Fresnel:** conectá por BLE en Chrome Android → `Mapa 3D` → **Grabar Wardrive** (mantiene pantalla despierta con Wake Lock) → tocá dos nodos con GPS para ver elevación SRTM y 1.ª Zona de Fresnel → exportá **GeoJSON / KML**.
- **Comparar 2 antenas (A/B):** `Red & Lab → Antenas A/B` → grabá 5–10 min con Antena A, cambiá a Antena B en el mismo lugar → revisá el **$\Delta\text{dB}$ pareado** solo sobre nodos compartidos → descargá tu **Scorecard PNG**.

</details>

<details>
<summary><b>📐 Motor de Física RF y Persistencia</b> — Semtech AN1200.22, ITU-R P.526, IndexedDB</summary>
<br />

- **Airtime LoRa (`src/rfMath.ts`):** duración exacta de símbolo según Semtech AN1200.22, Low Data Rate Optimization (`DE = 1` cuando $T_{\text{sym}} \ge 16\text{ ms}$) y tiempo en aire por paquete en ms.
- **1.ª Zona de Fresnel y Difracción:** $r_1 = \sqrt{\frac{\lambda d_1 d_2}{d_1 + d_2}}$ con curvatura terrestre $k = 4/3$ y pérdida por filo de cuchillo ITU-R P.526 $J(\nu)$.
- **FSPL y ROE/SWR:** $\text{FSPL} = 20\log_{10}(d_{\text{km}}) + 20\log_{10}(f_{\text{MHz}}) + 32.44$; $\Gamma = \frac{\text{ROE}-1}{\text{ROE}+1}$, Return Loss y pérdida por desadaptación.
- **Alerta PA Heltec V4 (`KCT8103L / 8103`):** avisa cuando el drive SX1262 supera `20–22 dBm` (~`27.5 dBm / 562 mW` reales) para evitar compresión del PA y caída del LDO.
- **Persistencia (`src/storage.ts`):** 7 stores locales en IndexedDB (`nodes`, `packets`, `traces`, `edges`, `messages`, `wardrive`, `antenna`) + snapshots `.meshradar.json` con fuzzing GPS opcional (`~300m`).
- **Stack:** React 19 · TypeScript 5 · Vite 6 · MapLibre GL v5 · `@meshtastic/core` · Tests nativos en Node (`npm test`, 8/8) · GitHub Actions CI.

</details>

<details>
<summary><b>⌨️ Atajos de Teclado, Navegadores y Solución de Problemas</b></summary>
<br />

| Teclas | Sección |
|---|---|
| `0` · `1`/`F1` · `2`/`F2` · `3`/`F3` · `4`/`F4` | Inicio · Radar · Mapa 3D · Chat · Red &amp; Lab |
| `⌘K` / `Ctrl+K` | Paleta global de comandos |

- **Chrome / Edge / Brave / Arc (Escritorio):** USB Serial + BLE + Wi-Fi/HTTP.
- **Chrome en Android:** BLE + Wi-Fi/HTTP. **Safari / Firefox:** solo Wi-Fi/HTTP.
- **Error de puerto USB ocupado:** cerrá `client.meshtastic.org`, la app nativa de Meshtastic o cualquier monitor serial.
- **Wi-Fi bloqueado bajo HTTPS:** ejecutá siempre en `http://localhost:3005` (`npm start`) para evitar bloqueos de contenido mixto.

</details>

---

<div align="center">

<h3>Creado por Gonzalo Galante</h3>

<p>
  <a href="https://gjgalante.com"><img src="https://img.shields.io/badge/Web-gjgalante.com-0f172a?style=flat-square&logo=googlechrome&logoColor=00e676" alt="gjgalante.com" /></a>
  <a href="https://labs.gjgalante.com"><img src="https://img.shields.io/badge/Labs-labs.gjgalante.com-0f172a?style=flat-square&logo=experiments&logoColor=38bdf8" alt="labs.gjgalante.com" /></a>
  <a href="https://arcade.gjgalante.com"><img src="https://img.shields.io/badge/Arcade-arcade.gjgalante.com-0f172a?style=flat-square&logo=gamepad&logoColor=a855f7" alt="arcade.gjgalante.com" /></a>
  <a href="https://hackathons.gjgalante.com"><img src="https://img.shields.io/badge/Hackathons-hackathons.gjgalante.com-0f172a?style=flat-square&logo=trophy&logoColor=f59e0b" alt="hackathons.gjgalante.com" /></a>
</p>

<p>
  <a href="https://x.com/GJGalante1"><img src="https://img.shields.io/badge/X-@GJGalante1-000000?style=flat-square&logo=x&logoColor=white" alt="X" /></a>
  <a href="https://www.youtube.com/@gjgalante"><img src="https://img.shields.io/badge/YouTube-@gjgalante-FF0000?style=flat-square&logo=youtube&logoColor=white" alt="YouTube" /></a>
  <a href="https://www.instagram.com/gjgalante/"><img src="https://img.shields.io/badge/Instagram-@gjgalante-E4405F?style=flat-square&logo=instagram&logoColor=white" alt="Instagram" /></a>
  <a href="https://www.linkedin.com/in/gonzalo-galante/"><img src="https://img.shields.io/badge/LinkedIn-gonzalo--galante-0A66C2?style=flat-square&logo=linkedin&logoColor=white" alt="LinkedIn" /></a>
  <a href="https://github.com/DatBugg"><img src="https://img.shields.io/badge/GitHub-@DatBugg-181717?style=flat-square&logo=github&logoColor=white" alt="GitHub" /></a>
</p>

<br />

<sub>
  <b>Política estricta sin datos falsos:</b> sin modos demo, sin nodos inventados ni telemetría sintética — todo arranca limpio en <code>0</code> hasta conectar una radio real.<br />
  Bajo <a href="LICENSE">Licencia MIT</a> · Hecho para la comunidad Meshtastic &amp; LoRa RF.
</sub>

</div>
