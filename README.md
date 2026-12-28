<div align="center">

<p>
  <strong>English</strong> &nbsp;·&nbsp; <a href="README.es.md">Español</a>
</p>

<img src="docs/hero-banner.svg" alt="MeshRadar // RF-926 — 100% Local Meshtastic RF Cockpit" width="100%" />

<p>
  <a href="#quick-start">Quick Start</a> &nbsp;·&nbsp;
  <a href="#inside-the-cockpit">Cockpit Tour</a> &nbsp;·&nbsp;
  <a href="#comparison">Comparison</a> &nbsp;·&nbsp;
  <a href="#architecture">Architecture</a> &nbsp;·&nbsp;
  <a href="#field-guide--specs">Field Guide &amp; Specs</a>
</p>

<br />

<img src="docs/meshradar-tour.gif" alt="MeshRadar // RF-926 Interactive Tour" width="100%" />

</div>

<br />

## Quick Start

Requires **Node.js 20+** and **Chrome / Edge / Brave / Arc** *(or Android Chrome for BLE Wardriving)*.

```bash
git clone https://github.com/DatBugg/meshradar.git
cd meshradar
npm install && npm start
```

Opens **`http://localhost:3005`** automatically. Connect any stock Meshtastic radio via **USB Serial**, **Bluetooth (BLE)**, or **Local Wi-Fi (`meshtastic.local`)** — or open a `.meshradar.json` capture offline.

> [!TIP]
> Close other Meshtastic tabs or desktop apps holding the USB port before connecting (for BLE, pause the phone app first since Meshtastic allows 1 active BLE client at a time).

---

## Inside the Cockpit

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/home-mission-control.png" alt="Mission Control" />
      <br /><br />
      <strong>0 · Mission Control</strong><br />
      <sub>1-click USB Serial (auto-reconnect), Bluetooth BLE, Local Wi-Fi/HTTP, offline <code>.meshradar.json</code> snapshots, and built-in RF FAQ.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/radar-radio-kpi.png" alt="Radar & My Radio" />
      <br /><br />
      <strong>1 · Radar &amp; My Radio</strong><br />
      <sub>6 live hardware KPIs (MHz, SX1262/PA compression alert, VBAT/LDO droop, ChUtil%), full Radio &amp; 1-click OLED Sleep config, P31 CRT scope, and Multi-Ping sweep.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/map-3d-neon.png" alt="3D Vector Map & Fresnel Studio" />
      <br /><br />
      <strong>2 · 3D Map &amp; Fresnel LOS</strong><br />
      <sub>MapLibre GL 3D extruded buildings (4 styles), SNR coverage hexes, Walk-Test wardriving (GeoJSON/KML), and SRTM terrain + 1st Fresnel mast simulator.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/chat-ack.png" alt="3-Level ACK Chat & Waypoints" />
      <br /><br />
      <strong>3 · 3-Level ACK Chat &amp; Waypoints</strong><br />
      <sub>Channels &amp; DMs with passive RF relay echo counting (0 airtime), Group ACK (Multi-DM), optional Auto-Receipt, desktop alerts, and <code>.txt</code> log export.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/topology-lab.png" alt="Topology & Antenna A/B Lab" />
      <br /><br />
      <strong>4a · Topology &amp; Antenna A/B Lab</strong><br />
      <sub>Force-directed RF graph (filters out flash-cache noise), passive Top Trunk Repeaters, TX/RX asymmetry detector, and paired Antenna A/B benchmark with PNG Scorecard.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/rf-console-calc.png" alt="LoRa Wireshark & RF Bench Calc" />
      <br /><br />
      <strong>4b · LoRa Wireshark &amp; RF Bench Calc</strong><br />
      <sub>Live Protobuf packet sniffer, real-time radio command terminal, and instant <code>dBm ↔ mW</code>, <code>SWR ↔ Return Loss</code>, and <code>FSPL</code> calculators.</sub>
    </td>
  </tr>
</table>

---

## Comparison

Zero-setup browser portability combined with real RF lab instrumentation — without Docker, databases, or MQTT.

| Capability | **MeshRadar** | `meshtastic/web` | `MeshMonitor` | `MeshSense` |
|---|:---:|:---:|:---:|:---:|
| Zero backend *(no Docker / DB / MQTT)* | **✓** | ✓ | — | ✓ |
| USB Serial + Bluetooth BLE + Wi-Fi/HTTP | **✓** | ✓ | ◐ | ✓ |
| Real active-node filter + hardware RF KPIs | **✓** | — | ◐ | ◐ |
| Full radio config + 1-click OLED Sleep | **✓** | ✓ | ◐ | — |
| 3D vector map + SRTM Fresnel + Wardriving | **✓** | — | — | — |
| Paired Antenna A/B benchmark + PNG Scorecard | **✓** | — | — | — |
| 3-level Chat ACK + LoRa Wireshark + RF Calc | **✓** | — | ◐ | ◐ |

<sub>`✓` Full support &nbsp;·&nbsp; `◐` Partial &nbsp;·&nbsp; `—` Not available</sub>

---

## Architecture

Everything executes locally inside your browser. Your PSKs, NodeDB, messages, and GPS tracks never leave your device.

<div align="center">
  <img src="docs/architecture.svg" alt="MeshRadar Zero-Backend Local Architecture" width="100%" />
</div>

---

## Field Guide & Specs

<details>
<summary><strong>Field Recipes</strong> — OLED Sleep, 2-Way Ping, Wardriving &amp; Antenna A/B</summary>
<br />

- **Save battery / prevent OLED burn-in:** `Radar & My Radio → Config` → click **`1s`** or **`15s`** OLED Sleep.
- **Verify real 2-way reachability:** enable **Online Now** (hides stale flash NodeDB) → click **Multi-Ping Nearby** (polite 2.5s gap) → click any ping pill to inspect forward/return hops &amp; SNR.
- **Walk-Test Wardriving + Fresnel:** pair via BLE on Android Chrome → `3D Map` → **Record Wardrive** (Wake Lock active) → click any two geolocated nodes for SRTM terrain + 1st Fresnel clearance → export **GeoJSON / KML**.
- **Paired Antenna A/B Test:** `Net & Lab → Antenna A/B Lab` → record 5–10 min with Antenna A, swap to Antenna B in the exact same spot → inspect paired **$\Delta\text{dB}$** across shared live peers → export **PNG Scorecard**.

</details>

<details>
<summary><strong>RF Physics Engine &amp; Persistence</strong> — Semtech AN1200.22, ITU-R P.526, IndexedDB</summary>
<br />

- **LoRa Airtime (`src/rfMath.ts`):** Exact Semtech AN1200.22 symbol duration, Low Data Rate Optimization (`DE = 1` when $T_{\text{sym}} \ge 16\text{ ms}$), and per-packet airtime in ms.
- **1st Fresnel &amp; Diffraction:** $r_1 = \sqrt{\frac{\lambda d_1 d_2}{d_1 + d_2}}$ with $k = 4/3$ Earth curvature and ITU-R P.526 knife-edge loss $J(\nu)$.
- **FSPL &amp; SWR:** $\text{FSPL} = 20\log_{10}(d_{\text{km}}) + 20\log_{10}(f_{\text{MHz}}) + 32.44$; $\Gamma = \frac{\text{SWR}-1}{\text{SWR}+1}$, Return Loss &amp; mismatch loss.
- **Heltec V4 PA (`KCT8103L / 8103`) Guardrail:** Flags SX1262 drive above `20–22 dBm` (~`27.5 dBm / 562 mW` real ceiling) to avoid PA compression and LDO droop.
- **Local Storage (`src/storage.ts`):** 7 IndexedDB stores (`nodes`, `packets`, `traces`, `edges`, `messages`, `wardrive`, `antenna`) + `.meshradar.json` export with optional `~300m` GPS fuzzing.
- **Stack:** React 19 · TypeScript 5 · Vite 6 · MapLibre GL v5 · `@meshtastic/core` · Native Node unit tests (`npm test`, 8/8) · GitHub Actions CI.

</details>

<details>
<summary><strong>Shortcuts, Browser Matrix &amp; Troubleshooting</strong></summary>
<br />

| Keys | Workspace |
|---|---|
| `0` · `1`/`F1` · `2`/`F2` · `3`/`F3` · `4`/`F4` | Home · Radar · 3D Map · Chat · Net &amp; Lab |
| `⌘K` / `Ctrl+K` | Global Command Palette |

- **Desktop Chrome / Edge / Brave / Arc:** USB Serial + BLE + Wi-Fi/HTTP.
- **Android Chrome:** BLE + Wi-Fi/HTTP. **Safari / Firefox:** Wi-Fi/HTTP only.
- **USB busy:** close `client.meshtastic.org`, the native Meshtastic desktop app, or any serial monitor.
- **Wi-Fi blocked on HTTPS:** always run locally on `http://localhost:3005` (`npm start`) to avoid Mixed Content blocks.

</details>

---

<div align="center">

<p>
  <strong>Built by <a href="https://gjgalante.com">Gonzalo Galante</a></strong>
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
  <b>Zero-Fake-Data Policy:</b> no demo modes, no mock nodes, no synthetic telemetry — everything starts clean at <code>0</code> until a real radio connects.<br />
  <a href="LICENSE">MIT License</a>
</sub>

</div>
