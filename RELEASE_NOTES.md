# Release Notes — Developer Utilities Kit for Android

## v0.7.1 — Pin Running App Package Name to User Journey Export Filenames

**Date:** 2027-01-02

### Highlights

- **User Journey Export Filenames (`src/components/ui-journey/journeyIo.ts`, `journeyExportVisual.ts`, `journeyWhiteboard.ts`, `useJourneyExports.ts`)**:
  - Pinned the running app's package name to exported User Journey filenames across **PNG** (`-hd.png`), **PDF** (`.pdf`), **Whiteboard** (`.excalidraw`), and **JSON** (`.json`) exports.
  - Added shared helpers (`sanitizeFilenameSegment`, `resolveJourneyPackageName`, `buildJourneyExportFilename`) that resolve the package name from the current screen node, starting node, any captured node, or snapshot root, falling back cleanly when unavailable.
  - Included the exported filename in the JSON export toast notification.
- **Version Sync**:
  - Bumped version to `0.7.1` across `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, and `src-tauri/tauri.conf.json`.

### Verification

- **Frontend build**: `npm run build` (`tsc && vite build`) passed.

---

## v0.7.0 — Interactive UI User Journey Recorder, Visual Exports & Snapshot Performance

**Date:** 2027-01-02

### Highlights

- **Interactive React Flow User Journey Recorder (`src/components/ui-journey/`, `src/store/uiJourney.ts`, `src/pages/UiInspector.tsx`)**:
  - Added an interactive **User Journey** mode inside the UI Layout Inspector powered by `@xyflow/react`, recording live screen-to-screen navigation flows as connected screen nodes and labeled transition edges.
  - Captures **ViewGroup `className`**, **bounds**, and **XPath** metadata on every tap, displaying them on transition edges and inside the **Journey Inspector Drawer** (`EdgeMetadataCard`).
  - Added **scroll action recording** (`RecorderControls`, `RecorderSvgOverlay`, `LiveScreenRecorder`), enabling directional swipes/scrolls to be captured alongside taps in user journeys.
  - Added **PNG, PDF, and Whiteboard export** (`journeyExportVisual.ts`, `journeyWhiteboard.ts`, `useJourneyExports.ts`, powered by `html-to-image` and `jspdf`) plus JSON import/export (`journeyIo.ts`).
  - Added **IndexedDB journey history & cleanup** (`journeyStorage.ts`, `useJourneyPersistence.ts`, `JourneyHistoryModal.tsx`) so recorded journeys persist across restarts with a built-in history manager.
- **UI Snapshot & Top Activity Performance (`src-tauri/src/adb/ui_inspector/commands.rs`, `src-tauri/src/adb/intents/exec.rs`)**:
  - Optimized UI hierarchy snapshot capture and top-resumed activity lookup for faster screen capture and smoother journey recording.
- **Codebase Modularization & CI Maintenance (`AGENTS.md`, `src/`, `src-tauri/src/`, `.github/workflows/build.yml`)**:
  - Refactored all oversized frontend and Rust backend files (>400 lines) into cohesive submodules and documented modularity guidelines in `AGENTS.md`.
  - Updated Linux CI runner in `.github/workflows/build.yml` from `ubuntu-22.04` to `ubuntu-24.04` to resolve `ort-sys` / `libstdc++` linking compatibility.
- **Version Sync**:
  - Bumped version to `0.7.0` across `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, and `src-tauri/tauri.conf.json`.

### Verification

- **Frontend build**: `npm run build` (`tsc && vite build`) passed in 2.18s.
- **Rust unit tests**: `cargo test --manifest-path src-tauri/Cargo.toml` passed (98 passed, 0 failed).

---

## v0.6.0 — Connection Troubleshooter, Bundled ONNX OCR & Profiler Scroll Fix

**Date:** 2026-12-31

### Highlights

- **Connection Troubleshooter (`src-tauri/src/adb/troubleshoot.rs`, `src/components/TroubleshootModal.tsx`, `src/pages/Devices.tsx`, `src/components/QrModal.tsx`, `src/components/WifiConnectModal.tsx`)**:
  - Added a guided **Connection Troubleshooter** modal for both **wireless** and **USB cable** debugging issues.
  - Added Tauri commands for `diagnose_connection`, `restart_adb_server`, and `reset_usb_tcpip` to inspect ADB server logs, mDNS services, TCP reachability, and reset USB/TCP-IP connections.
  - Enriched `wifi_connect`, `wifi_pair`, and QR pairing error messages with actionable diagnostics and direct **Troubleshoot Connection** links.
- **UI Inspector Bundled OCR & Vietnamese PP-OCRv6 (`src-tauri/src/ocr/mod.rs`, `src/pages/UiInspector.tsx`, `src/store/uiInspector.ts`)**:
  - Bundled PaddleOCR/RapidOCR ONNX models (`ch_PP-OCRv5_det_mobile.onnx`, `latin_PP-OCRv5_rec_mobile.onnx`, `ppocrv5_latin_dict.txt`) with input mapping.
  - Added Vietnamese PP-OCRv6 recognition model (`vi_PP-OCRv6_medium_rec.onnx.gz`, gzipped and auto-extracted on first use) and an OCR model switcher in the UI Inspector.
- **Network Capture Updates (`src/pages/NetworkCapture.tsx`, `src-tauri/src/proxy/external.rs`, `src/components/Sidebar.tsx`)**:
  - Improved external proxy capture handling and Network Capture UI refinements.
- **Bug Fix — Performance & Jank Profiler Scroll (`src/pages/PerfProfiler.tsx`)**:
  - Fixed vertical scrolling on the **Exit Info (Crash/ANR/LMK)** tab by adding `shrink-0` to the `overflow-hidden` table card inside the flex column container so records and expanded raw details are no longer clipped.
- **Version Sync**:
  - Bumped version to `0.6.0` across `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, and `src-tauri/tauri.conf.json`.

### Verification

- **Frontend build**: `npm run build` (`tsc && vite build`) passed in 1.19s.
- **Rust unit tests**: `cargo test --manifest-path src-tauri/Cargo.toml` passed (97 passed, 0 failed).

---

## v0.5.0 — UI Inspector Code, Docs & Test Generator

**Date:** 2026-12-31

### Highlights

- **UI Inspector Code & Doc Generator (`src/lib/uiInspectorGenerators.ts`, `src/components/UiCodeGeneratorModal.tsx`, `src/pages/UiInspector.tsx`)**:
  - Added a **Generate** button in the UI Layout Inspector toolbar to turn any captured view hierarchy into ready-to-use instructions, documentation, and mobile automation code.
  - **Instruction JSON (`*-instructions.json`)**: Structured screen metadata, viewport, bounds/center coordinates, preferred & fallback selectors (`accessibilityId`, `resourceId`, `xpath`, `uiSelector`), flags, action type (`tap` / `input_text`), and `adbCommand`.
  - **ADB Tap Commands (`*-tap-commands.sh`)**: Runnable shell script of `adb [-s <serial>] shell input tap <x> <y>` commands with comments, optional `sleep` delay, and `input text` hints for editable fields.
  - **Markdown Doc (`*-ui-guide.md`)**: Summary table and detailed per-element reference with bounds, selectors, flags, and ADB commands.
  - **Appium + Cucumber**: Generates **Feature (`.feature`)**, **Step Definitions**, and **Page Object** files for **JavaScript (WebdriverIO)**, **Java (Appium Java Client 9+)**, and **Python (Behave)**.
  - **Maestro YAML (`*-flow.yaml`)**: Ready-to-run Maestro flow targeting resource-id, text/content-desc, or tap coordinates.
  - **Interactive Element Picker**: Check/uncheck exact elements, search, filter by **Clickable only** / **+ Labeled text** / **Zero bounds**, customize screen name & package name, and one-click **Copy** or **Download**.
- **Version Sync**:
  - Bumped version to `0.5.0` across `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, and `src-tauri/tauri.conf.json`.

### Verification

- **Frontend build**: `npm run build` (`tsc && vite build`) passed in 1.17s.

---

## v0.4.1 — UI Inspector State Persistence

**Date:** 2026-12-31

### Highlights

- **UI Inspector State Persistence (`src/store/uiInspector.ts`, `src/pages/UiInspector.tsx`)**:
  - Moved UI Inspector state (`snapshot`, `snapshotSerial`, `selectedId`, `expandedIds`, `showOverlayBoxes`, `search`, `clickableOnly`, and `debugFlags`) into a dedicated Zustand store so switching to other sidebar pages and returning preserves your captured screenshot, hierarchy tree, expanded nodes, selection, and filters.
- **Version Sync**:
  - Bumped version to `0.4.1` across `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, and `src-tauri/tauri.conf.json`.

### Verification

- **Frontend build**: `npm run build` (`tsc && vite build`) passed in 1.14s.

---

## v0.4.0 — Six New Android Debug & Profiling Suites

**Date:** 2026-12-30

### Highlights

Added **6 new debugging and profiling pages** inspired by common Android developer workflows and open-source ADB toolkits (`awesome-adb`, `uiautomator2`, `appops`, `dumpsys`, `perfetto`, `run-as`).

- **Deep Link & Intent Tester (`src-tauri/src/adb/intents.rs`, `src/pages/IntentTester.tsx`)**:
  - Test custom URI schemes & HTTPS App Links (`am start -W`) with `LaunchState`, `TotalTime`, `WaitTime`, and resolved `Activity` readout.
  - Build Activity & Broadcast intents with dynamic typed extras (`string`, `bool`, `int`, `long`, `float`), categories, component, and flags.
  - Inspect & re-verify App Links (`pm get-app-links` / `pm verify-app-links --re-verify`).
  - Live **Top Resumed Activity** card (`dumpsys activity activities`), safe shell-quoted command preview with Copy button, and `localStorage`-backed history & saved presets.
- **UI Layout & Hierarchy Inspector (`src-tauri/src/adb/ui_inspector.rs`, `src/pages/UiInspector.tsx`)**:
  - Captures live screenshot + `uiautomator dump /dev/tty` (with `/sdcard/window_dump.xml` fallback) and parses the XML hierarchy in pure Rust.
  - Interactive screenshot canvas with SVG bounding-box overlay (hover to inspect, click to select smallest node under cursor).
  - Searchable, collapsible View Hierarchy Tree with "Clickable only" filter and Node Details Inspector (`resource-id`, bounds, XPath copy, **Tap Center** via `input tap`).
  - Quick toggles for **Layout Bounds** (`debug.layout`) and **GPU Overdraw** (`debug.hwui.overdraw`).
- **App Permissions & AppOps Manager (`src-tauri/src/adb/permissions.rs`, `src/pages/Permissions.tsx`)**:
  - Inspects runtime & install permissions from `dumpsys package` with search and filter pills (`All`, `Runtime`, `Granted`, `Denied`).
  - One-click Grant / Revoke / Reset all runtime permissions (`pm grant` / `pm revoke` / `pm reset-permissions`).
  - Granular **AppOps** tab (`appops get/set/reset`) with mode selector (`allow`, `ignore`, `deny`, `default`, `foreground`), custom AppOp setter, and Quick QA Presets (deny background location, allow overlay, allow mock location, etc.).
- **App Sandbox Inspector & Device File Explorer (`src-tauri/src/adb/files.rs`, `src/pages/FileExplorer.tsx`)**:
  - Dual-mode browser: **Device Storage** (`/sdcard`, `/sdcard/Download`, `/sdcard/DCIM`, `/data/local/tmp`) and **App Sandbox (`run-as <pkg>`)** (`shared_prefs`, `databases`, `files`, `cache`).
  - Detects non-debuggable apps gracefully with an explicit warning banner.
  - Inline monospace preview (XML/JSON/text, JSON pretty-print, 256 KB cap, binary detection), native **Pull** / **Push** dialogs, and safe delete with inline confirmation.
- **Performance, Jank & Exit-Info Profiler (`src-tauri/src/adb/perf.rs`, `src/pages/PerfProfiler.tsx`)**:
  - **GPU / Frame Jank (`dumpsys gfxinfo`)**: KPI cards for Total Frames, Janky Frames & %, P50/P90/P95/P99 render times, pure-CSS frame-time histogram, and Reset Stats.
  - **App Exit History (`dumpsys activity exit-info`)**: Structured table of process deaths with badges (`CRASH`, `ANR`, `LOW_MEMORY`, `EXCESSIVE_RESOURCE_USAGE`, etc.), PID, PSS/RSS, and expandable raw details.
  - Timed **Perfetto Trace Capture** (`.perfetto-trace` ready for `https://ui.perfetto.dev`), full **`adb bugreport`** zip export, and HWUI Overdraw / Profile GPU Rendering toggles.
- **Power, Doze & Dev Options Simulator (`src-tauri/src/adb/power_dev.rs`, `src/pages/PowerDev.tsx`)**:
  - **Battery Simulator (`dumpsys battery`)**: Override level (0–100% + quick presets), charging/unplugged state, temperature, and one-click reset.
  - **Doze Mode & App Standby (`dumpsys deviceidle`, `am set-standby-bucket`)**: Force Idle, Step, Unforce, whitelist/remove package, and switch Standby Bucket (`active`, `working_set`, `frequent`, `rare`, `restricted`).
  - **Quick Developer Options**: Animation scale presets (`0x`–`5x`), Dark Mode (`Light`/`Dark`/`Auto`), Font Scale slider, **Show Touches**, **Pointer Location**, and **Stay Awake**.
- **Version Sync**:
  - Bumped version to `0.4.0` across `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, and `src-tauri/tauri.conf.json`.

### Verification

- **Frontend build**: `npm run build` (`tsc && vite build`) passed in 1.18s.
- **Rust unit tests**: `cargo test --manifest-path src-tauri/Cargo.toml --lib` — **93 passed, 0 failed** (including unit tests for all 6 new ADB modules).

---

## v0.3.0 — Event Log & ADB Command History

**Date:** 2026-12-30

### Highlights

- **Event Log & ADB Command History (`src-tauri/src/event_log.rs`, `src/pages/EventLog.tsx`)**:
  - Automatically records **every ADB command line input**, `stdout`, `stderr`, exit code, duration (ms), device serial, and timestamp into daily rotating JSONL files (`event-log-YYYY-MM-DD.jsonl`).
  - Instruments `adb::client::run_adb`, `run_adb_bytes` (logs byte count without dumping raw binary output), `run_adb_shell`, `macro_engine::player::run_adb_input`, `adb::wifi_qr::run_adb_cmd`, and `adb::emulator::launch_avd`.
  - Streams new events live to the UI over the `event-log-entry` Tauri event channel.
- **7-Day Retention & 100 MB Safety Cap**:
  - Automatically prunes daily log files older than **7 days**.
  - Enforces a **100 MB** (`104,857,600` bytes) total disk safety cap across retained log files, deleting the oldest files first (and trimming an oversized single daily file to the newest complete JSONL lines).
  - Caps individual `stdout`/`stderr` capture at 64 KB per entry with explicit truncation badges.
- **Download Event Log as Gzip (`.jsonl.gz`)**:
  - Added `export_event_logs_gzip` using `flate2` to export retained or filtered event logs as a `.jsonl.gz` archive via a native Save dialog, displaying entry count and raw → compressed size savings.
- **Event Log UI Page**:
  - New **Event Log** sidebar page with live/pause toggle, storage & retention progress bar, search, category pills (`All`, `ADB`, `Emulator`, `App`, `System`), status filter (`OK` / `Failed`), device filter, time window (`Today` / `3 days` / `7 days`), split command inspector, copy buttons, `.gz` export, and clear logs.
- **Version Sync**:
  - Bumped version to `0.3.0` across `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, and `src-tauri/tauri.conf.json`.

### Verification

- **Frontend build**: `npm run build` (`tsc && vite build`) passed.
- **Rust unit tests**: `cargo test --manifest-path src-tauri/Cargo.toml` — **52 passed, 0 failed** (including 4 new `event_log::tests::*` tests covering serial extraction/formatting, 7-day retention pruning, max total bytes cap pruning, and gzip export roundtrip).
- **Live E2E test (`e2e_full_backend_on_live_emulator`)**: Passed **16/16 function suites** on Android 17 emulator `emulator-5554` (`Medium_Phone`), automatically capturing **74 ADB command entries** (79.6 KB raw → 12.1 KB gzipped, **84.8% smaller**).
- **Screenshot**: Added [docs/screenshots/emulator_live_control.png](docs/screenshots/emulator_live_control.png).

---

## v0.2.1 — AVD Fresh Boot, Proxy Reset Fix & Context Menu Guard

**Date:** 2026-12-30

### Highlights

- **AVD Fresh Boot (`src-tauri/src/adb/emulator.rs`, `src-tauri/src/commands.rs`, `src/lib/tauri.ts`, `src/pages/Devices.tsx`)**:
  - Added a **Fresh Boot** action on each AVD card that launches the emulator with `-no-snapshot-load` (`coldBoot` parameter on `launch_avd`).
  - Extracted `build_launch_args` helper and reorganized AVD card action buttons into two clean rows (**Launch / Fresh Boot** and **Clone / Wipe / Delete**).
- **HTTP Proxy Reset Fix (`src-tauri/src/adb/network.rs`)**:
  - Clearing the device HTTP proxy now deletes `http_proxy`, `global_http_proxy_host`, `global_http_proxy_port`, `global_http_proxy_exclusion_list`, and `global_proxy_pac_url` before setting `http_proxy :0`, ensuring stale proxy settings are fully cleared.
- **Disable Default Right-Click Context Menu (`src/App.tsx`)**:
  - Prevented the default browser/webview right-click context menu to avoid accidental page reloads (included in `main-2` since `v0.2.0`).
- **Version Sync**:
  - Bumped version to `0.2.1` across `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, and `src-tauri/tauri.conf.json`.

### Verification

- **Frontend build**: `npm run build` (`tsc && vite build`) passed.
- **Rust unit tests**: `cargo test --manifest-path src-tauri/Cargo.toml` — **48 passed, 0 failed** (including new `adb::emulator::tests::test_build_launch_args`).

---

## Network Throttle & Sudden Disconnect / Reconnect Simulator

**Date:** 2026-12-30

### Highlights

- **Network Throttle & Disconnect Simulator (`src/components/NetworkThrottleCard.tsx`, `src/pages/NetworkGps.tsx`)**:
  - Placed prominently at the top of **Network, Throttle, GPS & Timezone** so slow-network and drop/reconnect testing is immediately accessible.
- **Slow Network Throttle (Android Emulator — `adb emu network`)**:
  - Live readout of emulator download speed, upload speed, and min/max latency (`get_network_throttle`).
  - One-click **Speed presets** (`Full`, `LTE`, `HSDPA`, `3G UMTS`, `2G EDGE`, `2G GPRS`, `GSM`) and **Latency presets** (`0 ms`, `LTE`, `HSDPA`, `3G UMTS`, `2G EDGE`, `2G GPRS`).
  - Custom speed (`<up>:<down>`) and latency (`<min>:<max>`) overrides, **Quick: Slow 2G** button, and **Reset Full Speed** action.
  - On physical devices, displays a clear notice explaining that bandwidth/latency throttling via `adb emu network` is emulator-only while Sudden Disconnect & Reconnect works on all devices.
- **Sudden Disconnect & Reconnect Simulator (Emulator + Real Devices)**:
  - Supports **Airplane Mode** (drops Wi-Fi & mobile data), **Wi-Fi Only** (`svc wifi off/on`), and **Mobile Data** (`svc data off/on`).
  - One-click **Drop 1s / 2s / 3s / 5s / 10s** buttons for instant auto-reconnect testing.
  - Configurable custom drop duration (`0.2–120s`), repeat cycles (`1–20`), and reconnect gap (`0.5–60s`).
  - Live countdown & status updates streamed via `network-drop-event`, with **Stop & Restore** that always restores connectivity if cancelled mid-drop.
- **Backend & IPC**:
  - Added `NetworkThrottleStatus`, `NetworkDropConfig`, `NetworkDropEvent`, and `net_drop_stop_tx` in `src-tauri/src/models.rs`.
  - Registered `get_network_throttle`, `set_network_throttle`, `reset_network_throttle`, `start_network_drop_sim`, and `stop_network_drop_sim` in `src-tauri/src/commands.rs`, `src-tauri/src/lib.rs`, and `src/lib/tauri.ts`.

### Verification

- **Frontend build**: `npm run build` (`tsc && vite build`) passed.
- **Rust unit tests**: `cargo test --manifest-path src-tauri/Cargo.toml` — **47 passed, 0 failed** (including 2 new `adb::network::tests::*` tests).
- **Live E2E test (`src-tauri/tests/e2e_network_throttle.rs`)**: Passed on `emulator-5554`:
  - Baseline: `dl=0 bps, ul=0 bps, lat=0-0 ms`
  - Throttled (`edge`/`edge`): `dl=473600 bps, ul=473600 bps, lat=80-400 ms`
  - Reset (`full`/`none`): `dl=0 bps, ul=0 bps, lat=0-0 ms`
  - Sudden disconnect (2.5s Airplane Mode) & auto-reconnect: `airplane_mode=true` during drop, `airplane_mode=false` after `2954 ms`
- **Screenshot**: Added [docs/screenshots/ui_16_network_throttle.png](docs/screenshots/ui_16_network_throttle.png).

---

## v0.1.0 — Rebrand to Developer Utilities Kit for Android

**Date:** 2026-12-30

### Highlights

- **Rebrand & Trademark Compliance**: Renamed project from **DroidDeck** to **Developer Utilities Kit for Android** (avoiding conflicts with existing `DroidDeck` GitHub projects and following Google's Android trademark guideline by placing `"for Android"` at the end).
- **Repository & Identifiers Updated**:
  - GitHub repository: `lamminhthien-org/developer-utilities-kit-for-android`
  - Package / crate / CI artifact slug: `developer-utilities-kit-for-android`
  - Rust library: `developer_utilities_kit_for_android_lib`
  - Tauri bundle identifier: `com.developerutilitieskit.android`
  - Mock GPS broadcast action: `com.developerutilitieskit.MOCK_LOCATION`
  - Local bin / media dirs: `developer-utilities-kit-for-android/bin`, `DeveloperUtilitiesKit`
  - Frontend storage keys / exports / marker class: `duk-theme`, `duk-custom-screen-templates`, `duk-capture-<timestamp>.json`, `duk-gps-marker`
- **Docs & Release Workflow**: Updated `README.md`, `docs/gps-helper.md`, `RELEASE_NOTES.md`, and `.github/workflows/build.yml` release metadata.

### Included Features in v0.1.0

- Environment Check (`adb` / `scrcpy` auto-detection)
- Device Manager, Wireless ADB & QR Pairing, AVD Emulator Manager (Launch, Clone, Wipe, Delete)
- Control Center (resolution/DPI, keyevents, screenshot, screen recording, `scrcpy` mirroring)
- Screen Simulator (Samsung/OPPO/Vivo/budget templates, notch/cutout overlays, custom templates)
- APK & App Manager (drag-and-drop `.apk`/`.apks` install, launch, force-stop, clear data, uninstall)
- Resource Monitor (device CPU/RAM/swap & per-app PID/CPU/PSS/RSS/Java & Native heap)
- Interactive Shell & Logcat / Crash Logs (readable severity labels, searchable `AppSelector`)
- Network, Interactive Map Mock GPS (Leaflet + OpenStreetMap search) & Timezone switcher
- Built-in HTTP/HTTPS Network Capture Proxy (pure Rust + live request inspector & JSON export)
- React Native & Metro Debug (status probe, `adb reverse`, OkHttp/`ReactNativeJS` extraction)
- Visual No-Code Macro Engine (live screen preview, tap/swipe canvas, spam click/debounce tester)

### Verification

- **Frontend build**: `npm run build` (`tsc && vite build`) passed.
- **Rust tests**: `cargo test --manifest-path src-tauri/Cargo.toml` — 43 passed, 0 failed.

---

## External Proxy Presets, `mitmproxy` Integration & ADB CA Cert Push

**Date:** 2026-12-30

### Highlights

- **External Proxy Presets (`Proxyman`, `Charles`, `mitmproxy`)**:
  - Added one-click device proxy presets for **Proxyman (`:9090`)**, **Charles (`:8888`)**, and **mitmproxy (`:8080`)** with local installation detection badges.
  - Auto-targets `10.0.2.2:<port>` on emulators or `<LAN-IP>:<port>` on physical Wi-Fi devices.
- **`mitmproxy` (`mitmdump`) Live Flow Integration (`src-tauri/src/proxy/external.rs`)**:
  - Added **Start / Stop mitmproxy** controls to launch `mitmdump` and stream decrypted HTTP/HTTPS flows directly into the **Net Capture** table via `proxy-entry-event`.
  - Gracefully reports installation hints (`brew install mitmproxy`) when `mitmdump` is not installed.
- **Push CA Certificate via ADB**:
  - Added **Push CA Cert (ADB)** (native file picker for `.pem` / `.crt` / `.cer` / `.der`) and a quick **Use mitmproxy CA** button when `~/.mitmproxy/mitmproxy-ca-cert.pem` is present.
  - Pushes the certificate to `/sdcard/Download/` and opens Android's certificate installer screen (`android.credentials.INSTALL` with fallback to `android.settings.SECURITY_SETTINGS`).

### Verification

- **Frontend build**: `npm run build` (`tsc && vite build`) passed.
- **Rust unit tests**: `cargo test --manifest-path src-tauri/Cargo.toml` — **45 passed, 0 failed** (including 2 new `proxy::external::tests::*` tests).
- **Live decryption test**: Verified `mitmdump` (`12.3.2`) decrypting HTTPS `POST` JSON requests from a debug app on `emulator-5554` (Android 17) after installing the user CA certificate (endpoints and app identifiers redacted in screenshot/notes).
- **Screenshot**: Added [docs/screenshots/ui_15_net_capture_mitmproxy.png](docs/screenshots/ui_15_net_capture_mitmproxy.png) (using redacted sample data).

---

## Built-in Network Capture Proxy & Live YouTube E2E Test

**Date:** 2026-12-30

### Highlights

- **Built-in HTTP/HTTPS Forward Proxy (`src-tauri/src/proxy/mod.rs`)**:
  - Pure Rust + `tokio` proxy server (zero new crate dependencies or external binaries required), listening on `0.0.0.0:<port>` with automatic host LAN IP detection.
  - Captures **plain HTTP** requests in full (method, URL, status code, headers, timing, bytes sent/received, and up to 64 KB UTF-8 body previews).
  - Relays **HTTPS `CONNECT` tunnels** bidirectionally and records connection metadata (host, port, status, duration, and bytes sent/received) while keeping encrypted traffic untouched.
  - Buffers up to 1,000 recent entries in memory and streams live updates to the UI via `proxy-entry-event`.
  - Added headless entry point `start_proxy_server_headless` so live integration tests can exercise the real proxy server without a Tauri `AppHandle`.
- **Net Capture UI (`src/pages/NetworkCapture.tsx`)**:
  - New **Net Capture** tab in the sidebar with configurable port, Start/Stop controls, and detected LAN IP display.
  - One-click **Set Proxy** (auto-targets `10.0.2.2:<port>` on emulators or `<LAN-IP>:<port>` on physical Wi-Fi devices), **USB Reverse** (`adb reverse` + `127.0.0.1:<port>`), and **Clear Proxy** controls.
  - Real-time filtering (search, `HTTP`/`HTTPS`, `GET`/`POST`/`CONNECT`/`2xx`/`4xx/5xx`), JSON export, clear button, and a split inspector (**Overview**, **Request**, **Response**).
  - Collapsible **HTTPS Note** explaining Android 7+ CA trust, certificate pinning, and QUIC/HTTP3 limits, with a one-click copy button for a debug-only `network_security_config.xml` snippet.
- **IPC & Frontend Integration**:
  - Added `ProxyStatus` and `ProxyCaptureEntry` models (`src-tauri/src/models.rs`, `src/lib/types.ts`).
  - Registered `get_proxy_status`, `start_proxy_server`, `stop_proxy_server`, `get_proxy_entries`, and `clear_proxy_entries` in `src-tauri/src/commands.rs`, `src-tauri/src/lib.rs`, and `src/lib/tauri.ts`.

### Verification

- **Frontend build**: `npm run build` (`tsc && vite build`) passed.
- **Rust unit tests**: `cargo test --manifest-path src-tauri/Cargo.toml` — **43 passed, 0 failed** (including 5 new `proxy::tests::*` tests).
- **Live E2E test (`src-tauri/tests/e2e_proxy_youtube.rs`)**: Tested on `emulator-5554` (Android 17) with YouTube (`com.google.android.youtube`) routed via `10.0.2.2:18888`.
  - Captured **19 HTTPS `CONNECT` entries** (all `200`, `0` errors), including `youtubei.googleapis.com:443`, `i.ytimg.com:443`, `yt3.ggpht.com:443`, `www.youtube.com:443`, `ad.doubleclick.net:443`, `redirector.googlevideo.com:443`, `rr1/rr2/rr3/rr4---sn-8qj-*.googlevideo.com:443`, `suggestqueries.google.com:443`, and `www.google.com:443`.
  - Verified cleanup resets device `http_proxy` back to `None` (`:0`).
- **Screenshots**: Added `docs/screenshots/ui_14_net_capture.png` and `docs/screenshots/net_capture_youtube_emulator.png`.

---

## Log Level Readability, Searchable App Selector & Cross-Platform Bundle Script

**Date:** 2026-12-30

### Highlights

- **Readable Log Level Filters & Badges (`ShellLogs` & `RnDebug`)**:
  - Replaced single-letter log filter buttons (`V`, `D`, `I`, `W`, `E`, `F`) with full, readable labels (`All`, `Verbose`, `Debug`, `Info`, `Warn`, `Error`, `Fatal`) color-coded to match each severity level.
  - Added descriptive hover tooltips explaining every Android Logcat severity level on both the filter buttons and individual log row badges.
  - Added per-level entry count badges directly on the filter buttons so warnings and errors stand out at a glance.
  - Added a **`=` / `≥` severity filter toggle** in Logcat so you can switch between exact level matching and minimum severity (e.g., `Warn ≥` shows `Warn`, `Error`, and `Fatal` together).
  - Updated log row badges to fixed-width labels (`VERBOSE`, `DEBUG`, `INFO`, `WARN`, `ERROR`, `FATAL`) for cleaner column alignment.
- **Searchable `AppSelector` & Auto-Restarting Logcat**:
  - Added the reusable `AppSelector` component (`src/components/AppSelector.tsx`) and integrated it into **Monitor** and **Shell & Logcat**.
  - Switching the target app during an active Logcat session automatically clears stale lines and restarts the stream for the newly selected package.
- **Host OS Auto-Detecting Bundle Command**:
  - Added `yarn bundle` / `yarn bundle:debug` (`scripts/build-bundle.mjs`) to automatically detect the host OS and build the appropriate Tauri bundle.

### Verification

- **Frontend build**: `npm run build` (`tsc && vite build`) passed.
- **CI Build**: Triggered GitHub Actions workflow (`Build & Release`) across macOS, Windows, and Ubuntu.

---

## Visual No-Code Macro Builder & Spam Click / Debounce Tester

**Date:** 2026-12-30

### Highlights

- **Live Device Screen Preview (`capture_screen_preview`)**: Capture a live PNG screenshot directly from any connected emulator or physical Android device right inside the Macro tool, with exact pixel dimensions parsed from the PNG IHDR header and optional **Auto** refresh (every 2 seconds).
- **Interactive Tap & Swipe Canvas**:
  - **Tap mode**: Click directly on the screenshot preview to add a `tap` step with exact device coordinates.
  - **Swipe mode**: Click and drag on the screenshot preview to draw a directional swipe arrow `(x1, y1) → (x2, y2)` and create a `swipe` step on release.
  - **Live overlays**: Numbered step badges and directional swipe arrows are drawn over the screenshot, with hover highlighting synced to the step list and active playback highlight during runs.
- **Spam Click / Debounce Test Generator**:
  - Aim at any button on the preview (e.g. *Place Order*, *Submit*, *Apply Coupon*) and generate rapid multi-tap bursts to catch debounce, double-click, and duplicate API request bugs.
  - Configurable **Clicks** and **In Window (ms)** with automatic interval calculation.
  - One-click presets: `2x / 1s` (double click), `2x / 300ms` (fast double), `3x / 600ms` (triple tap), `5x / 500ms` (order burst).
- **No-Code Step-by-Step Builder**:
  - Build automation flows step by step without recording from start to end.
  - Dedicated **Pause (ms)** step tab with quick chips (`100ms`, `250ms`, `500ms`, `1000ms`, `2000ms`) and **Keyevent** presets (`Back`, `Home`, `Recents`, `Enter`).
  - **Inline editing** for coordinates, duration, pause/wait delays, text, and keycodes directly in the step list.
  - **Duplicate**, **Move Up/Down**, **Delete**, and **Clear All** actions per step, plus estimated total duration per loop.
- **ADB Commands & JSON Inspector**:
  - Every step displays its equivalent `$ adb shell input ...` command inline.
  - New **Commands** modal tab exports the full step-by-step shell script with a one-click **Copy** button alongside the existing JSON view.

### Verification

- **Frontend build**: `npm run build` (`tsc && vite build`) passed.
- **Unit tests**: `cargo test --lib` — 27/27 passed (including new PNG IHDR dimension parsing tests).
- **Release binary**: `npx tauri build --no-bundle` built `src-tauri/target/release/developer-utilities-kit-for-android`.
- **Live emulator test**: Tested on `Medium_Phone` (`emulator-5554`, `1080×2400`) — verified `capture_screen_preview` (`e2e_capture_screen_preview_live`), 2x spam click timing (`556ms` total), and swipe execution.
- **UI Screenshots**: Updated `docs/screenshots/ui_06_macros.png` and added `docs/screenshots/ui_10_macro_commands.png`.
