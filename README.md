<div align="center">

<p>
  <b>🇺🇸 English</b> &nbsp;·&nbsp; <a href="README.es.md">🇪🇸 Español</a>
</p>

<img src="public/icon.svg" alt="MeshRadar // RF-926" width="80" height="80" />

<h1>MeshRadar // RF-926</h1>

<p>
  <b>100% Local Meshtastic RF Cockpit</b> — 3D Coverage Map, Fresnel LOS, Antenna A/B Lab &amp; LoRa Wireshark.<br />
  <i>Plug any stock Meshtastic radio via USB, BLE, or Wi-Fi. Zero Docker · Zero Cloud · Zero Fake Data.</i>
</p>

<p>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-00e676?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/USB_·_BLE_·_Wi--Fi-Stock_Firmware-10b981?style=flat-square" alt="Transports" />
  <img src="https://img.shields.io/badge/MapLibre_GL-3D_Vector-38bdf8?style=flat-square" alt="MapLibre 3D" />
  <img src="https://img.shields.io/badge/100%25_Local-Zero_Backend-1e293b?style=flat-square" alt="Zero Backend" />
  <img src="https://img.shields.io/badge/UI-EN_%2F_ES-22c55e?style=flat-square" alt="Bilingual UI" />
</p>

<p>
  <a href="#-quick-start">Quick Start</a> &nbsp;·&nbsp;
  <a href="#-inside-the-cockpit">Visual Tour</a> &nbsp;·&nbsp;
  <a href="#-how-it-compares">Comparison</a> &nbsp;·&nbsp;
  <a href="#-field-guide--technical-specs">Field Guide &amp; RF Specs</a>
</p>

<br />

<img src="docs/meshradar-tour.gif" alt="MeshRadar // RF-926 Cockpit Tour" width="100%" />

</div>

<br />

## ⚡ Quick Start

> [!NOTE]
> Runs 100% locally in **Chrome / Edge / Brave / Arc** (USB, BLE, Wi-Fi) or **Android Chrome** (BLE Wardriving). Requires **Node.js 20+**.

```bash
git clone https://github.com/DatBugg/meshradar.git
cd meshradar
npm install && npm start
```

Opens **`http://localhost:3005`** automatically. Connect via **USB Serial**, **Bluetooth (BLE)**, or **Local Wi-Fi (`meshtastic.local`)** — or drop a `.meshradar.json` capture to inspect offline.

> [!TIP]
> **Before connecting:** close other Meshtastic tabs/apps holding the USB port (or pause the phone app for BLE, since Meshtastic allows 1 BLE client at a time).

---

## 🎛️ Inside the Cockpit

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/home-mission-control.png" alt="Mission Control" />
      <br /><br />
      <b>0 · Mission Control</b><br />
      <sub>1-click USB Serial (with auto-reconnect), Bluetooth BLE, Local Wi-Fi/HTTP, offline <code>.meshradar.json</code> snapshots, and built-in RF FAQ.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/radar-radio-kpi.png" alt="Radar & Radio Telemetry" />
      <br /><br />
      <b>1 · Radar &amp; My Radio</b><br />
      <sub>6 live hardware KPIs (MHz, SX1262/PA compression alert, VBAT/LDO sag, ChUtil%), full Radio &amp; 1-click OLED Sleep config, P31 CRT scope, and sequential Multi-Ping.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/map-3d-neon.png" alt="3D Vector Map & Fresnel Studio" />
      <br /><br />
      <b>2 · 3D Map &amp; Fresnel LOS</b><br />
      <sub>MapLibre GL 3D extruded buildings (4 styles), SNR coverage hexes, Walk-Test wardriving (GeoJSON/KML), plus real SRTM terrain &amp; 1st Fresnel mast simulator.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/chat-ack.png" alt="3-Level ACK Chat & Waypoints" />
      <br /><br />
      <b>3 · 3-Level ACK Chat &amp; Waypoints</b><br />
      <sub>Channels &amp; DMs with passive RF relay echo counting (0 airtime), Group ACK (Multi-DM), optional Auto-Receipt, desktop alerts, and <code>.txt</code> log export.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/topology-lab.png" alt="Topology & Top Trunk Repeaters" />
      <br /><br />
      <b>4a · Topology &amp; Antenna A/B Lab</b><br />
      <sub>Force-directed RF graph (filters out flash-cache noise), passive Top Trunk Repeaters, TX/RX asymmetry detector, and paired Antenna A/B benchmark with PNG Scorecard.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/rf-console-calc.png" alt="LoRa Wireshark & RF Bench Calc" />
      <br /><br />
      <b>4b · LoRa Wireshark &amp; RF Bench Calc</b><br />
      <sub>Live Protobuf packet sniffer, real-time radio command terminal, and instant <code>dBm ↔ mW</code>, <code>SWR ↔ Return Loss</code>, and <code>FSPL</code> calculators.</sub>
    </td>
  </tr>
</table>

---

## ⚖️ How It Compares

Built to combine the **zero-setup portability** of a browser app with **real RF lab instrumentation** — without Docker, databases, or MQTT:

| Feature | **MeshRadar** | `meshtastic/web` | `MeshMonitor` | `MeshSense` |
|---|:---:|:---:|:---:|:---:|
| **Zero backend** *(no Docker / DB / MQTT)* | 🟢 Local PWA | 🟢 | ⚪ Server | 🟢 Desktop |
| **USB + BLE + Wi-Fi/HTTP** | 🟢 All 3 | 🟢 | 🟡 Single | 🟢 |
| **Real Active-Node Filter + Hardware KPIs** | 🟢 | ⚪ | 🟡 | 🟡 |
| **Full Radio &amp; 1-Click OLED Sleep Config** | 🟢 | 🟢 | 🟡 | ⚪ |
| **3D Vector Map + SRTM Fresnel + Wardrive** | 🟢 | ⚪ | ⚪ | ⚪ |
| **Antenna A/B Benchmark + PNG Scorecard** | 🟢 | ⚪ | ⚪ | ⚪ |
| **3-Level Chat ACK + LoRa Wireshark + RF Calc** | 🟢 | ⚪ | 🟡 | 🟡 |

<sub>🟢 Full support &nbsp;·&nbsp; 🟡 Partial &nbsp;·&nbsp; ⚪ Not available</sub>

---

## 🧠 Architecture

Your keys, NodeDB, messages, and GPS tracks stay **100% inside your browser's IndexedDB**.

```mermaid
flowchart LR
    Mesh(("LoRa Mesh<br/>Sub-GHz RF")) <-->|"RF"| Radio["Stock Meshtastic Radio<br/>Heltec · RAK · LilyGO"]
    Radio <-->|"USB · BLE · LAN"| Browser["MeshRadar Local PWA<br/>Protobuf · RF Math · 3D Map · IndexedDB"]
```

---

## 📚 Field Guide & Technical Specs

<details>
<summary><b>🧭 Field Recipes</b> — OLED Sleep, 2-Way Ping, Wardriving &amp; Antenna A/B</summary>
<br />

- **Save battery / prevent OLED burn-in:** `Radar & My Radio → Config` → click **`🌙 1s`** or **`15s`** OLED Sleep.
- **Check real 2-way reachability:** enable **Online Now** (hides stale flash NodeDB) → click **Multi-Ping Nearby** (polite 2.5s gap) → click any ping pill to inspect forward/return hops &amp; SNR.
- **Walk-Test Wardriving + Fresnel:** pair via BLE on Android Chrome → `3D Map` → **Record Wardrive** (Wake Lock active) → click any two geolocated nodes for SRTM terrain + 1st Fresnel clearance → export **GeoJSON / KML**.
- **Paired Antenna A/B Test:** `Net & Lab → Antenna A/B Lab` → record 5–10 min with Antenna A, swap to Antenna B in the exact same spot → inspect paired **$\Delta\text{dB}$** across shared live peers → export **PNG Scorecard**.

</details>

<details>
<summary><b>📐 RF Physics Engine &amp; Persistence Schema</b> — Semtech AN1200.22, ITU-R P.526, IndexedDB</summary>
<br />

- **LoRa Airtime (`src/rfMath.ts`):** Exact Semtech AN1200.22 symbol duration, Low Data Rate Optimization (`DE = 1` when $T_{\text{sym}} \ge 16\text{ ms}$), and per-packet airtime in ms.
- **1st Fresnel &amp; Diffraction:** $r_1 = \sqrt{\frac{\lambda d_1 d_2}{d_1 + d_2}}$ with $k = 4/3$ Earth curvature and ITU-R P.526 knife-edge loss $J(\nu)$.
- **FSPL &amp; SWR:** $\text{FSPL} = 20\log_{10}(d_{\text{km}}) + 20\log_{10}(f_{\text{MHz}}) + 32.44$; $\Gamma = \frac{\text{SWR}-1}{\text{SWR}+1}$, Return Loss &amp; mismatch loss.
- **Heltec V4 PA (`KCT8103L / 8103`) Alert:** Flags SX1262 drive above `20–22 dBm` (~`27.5 dBm / 562 mW` real ceiling) to avoid PA compression and LDO droop.
- **Storage (`src/storage.ts`):** 7 local IndexedDB stores (`nodes`, `packets`, `traces`, `edges`, `messages`, `wardrive`, `antenna`) + `.meshradar.json` export with optional `~300m` GPS fuzzing.
- **Stack:** React 19 · TypeScript 5 · Vite 6 · MapLibre GL v5 · `@meshtastic/core` · Native Node unit tests (`npm test`, 8/8) · GitHub Actions CI.

</details>

<details>
<summary><b>⌨️ Keyboard Shortcuts, Browser Support &amp; Troubleshooting</b></summary>
<br />

| Keys | Workspace |
|---|---|
| `0` · `1`/`F1` · `2`/`F2` · `3`/`F3` · `4`/`F4` | Home · Radar · 3D Map · Chat · Net &amp; Lab |
| `⌘K` / `Ctrl+K` | Global Command Palette |

- **Desktop Chrome / Edge / Brave / Arc:** USB Serial + BLE + Wi-Fi/HTTP.
- **Android Chrome:** BLE + Wi-Fi/HTTP. **Safari / Firefox:** Wi-Fi/HTTP only.
- **USB busy error:** close `client.meshtastic.org`, Meshtastic desktop app, or any serial monitor.
- **Wi-Fi blocked on HTTPS:** always run locally on `http://localhost:3005` (`npm start`) to avoid Mixed Content blocks.

</details>

---

<div align="center">

<h3>Built by Gonzalo Galante</h3>

<p>
  <a href="https://gjgalante.com"><img src="https://img.shields.io/badge/Website-gjgalante.com-0f172a?style=flat-square&logo=googlechrome&logoColor=00e676" alt="gjgalante.com" /></a>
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
  <b>Strict Zero-Fake-Data Policy:</b> no demo modes, no mock nodes, no synthetic telemetry — everything starts clean at <code>0</code> until a real radio connects.<br />
  Released under the <a href="LICENSE">MIT License</a> · Built for the Meshtastic &amp; LoRa RF community.
</sub>

</div>
