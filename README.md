# Developer Utilities Kit for Android

Lightweight, cross-platform Android Debug toolkit built with **Tauri v2**, **Rust**, **React**, and **TypeScript**.

## Screenshots

| Devices Hub | AVD Emulators (Clone / Wipe) |
| --- | --- |
| ![Devices Hub](docs/screenshots/ui_01_devices.png) | ![AVD Emulators](docs/screenshots/ui_08_avd_emulators.png) |

| Control Center | Apps & APK Installer |
| --- | --- |
| ![Control Center](docs/screenshots/ui_03_control.png) | ![Apps & APK Installer](docs/screenshots/ui_04_apps.png) |

| Network, GPS Map & Timezone | React Native & Metro Debug |
| --- | --- |
| ![Network, GPS Map & Timezone](docs/screenshots/ui_05_network_gps.png) | ![React Native & Metro Debug](docs/screenshots/ui_09_rn_debug.png) |

| Macro Engine | Wireless QR Pairing |
| --- | --- |
| ![Macro Engine](docs/screenshots/ui_06_macros.png) | ![Wireless QR Pairing](docs/screenshots/ui_07_qr_modal.png) |

| Resource Monitor (CPU / RAM / Per-App) | Interactive Shell (Per Device) |
| --- | --- |
| ![Resource Monitor](docs/screenshots/ui_11_monitor.png) | ![Interactive Shell](docs/screenshots/ui_12_shell.png) |

| Logcat & Crash Logs | Network Capture (Built-in Proxy & mitmproxy) |
| --- | --- |
| ![Logcat & Crash Logs](docs/screenshots/ui_13_logcat_crashes.png) | ![Network Capture](docs/screenshots/ui_15_net_capture_mitmproxy.png) |

| Network Throttle & Disconnect Simulator | UI Inspector — User Journey Flowchart (YouTube E2E) |
| --- | --- |
| ![Network Throttle & Disconnect Simulator](docs/screenshots/ui_16_network_throttle.png) | ![UI Inspector User Journey Flowchart](docs/screenshots/ui_18_ui_journey_youtube.png) |

### Screen Simulator — Real Device Testing (YouTube)

Applied live to `emulator-5554` using `wm size`, `wm density`, and Android cutout emulation overlays (`cmd overlay`):

| Galaxy S25 Ultra (`1440×3120`, `560 dpi`, Punch-Hole) | Galaxy A05 (`720×1600`, `300 dpi`, Tall Notch) |
| --- | --- |
| ![Galaxy S25 Ultra YouTube](docs/screenshots/screen_sim_s25_ultra_youtube.png) | ![Galaxy A05 YouTube](docs/screenshots/screen_sim_a05_youtube.png) |

| OPPO A78 4G (`1080×2400`, `480 dpi`, Corner Hole) | Vivo X200 Pro (`1260×2800`, `480 dpi`, Waterfall Edge) |
| --- | --- |
| ![OPPO A78 YouTube](docs/screenshots/screen_sim_oppo_corner_youtube.png) | ![Vivo X200 Pro YouTube](docs/screenshots/screen_sim_vivo_waterfall_youtube.png) |

<details>
<summary>Environment Setup</summary>

![Environment Setup](docs/screenshots/ui_02_setup.png)

</details>

## Features

- **Environment Check** — Detects installed `adb` and `scrcpy` binaries and resolves custom paths automatically.
- **Device Management** — Lists connected devices with details and streams live connection changes via `devices-changed` events.
- **Wireless ADB & QR Pairing** — Supports manual `connect`/`disconnect`/`pair`, mDNS service discovery, and QR-code pairing with background watcher events.
- **Display, Keys & Media** — Inspects display info, overrides resolution/density, sends hardware keyevents, captures screenshots, records screen clips, and runs shell commands.
- **Screen Simulator** — Built-in library of Samsung Galaxy S, Galaxy A, OPPO, Vivo, and foldable/budget screen templates (resolution, DPI, notch/cutout overlay) with proportional live preview, custom template persistence, per-device targeting, and one-click reset.
- **scrcpy Integration** — Builds configurable `scrcpy` CLI flags, launches/stops mirroring sessions, and tracks active sessions.
- **AVD Emulator Manager** — Lists Android Virtual Devices and supports one-click Launch, Clone, Wipe Data, and Delete.
- **APK & App Manager** — Global native Tauri v2 drag-and-drop `.apk`/`.apks` installer, launch, force-stop, clear data, uninstall, and one-click jump to Monitor or Logcat.
- **Resource Monitor (Device & Per-App)** — Live CPU, RAM, swap, and top-process monitoring with sparklines, plus per-app profiling (PID, CPU %, PSS/RSS RAM, Java Heap, Native Heap).
- **Interactive Shell & Logcat / Crash Logs** — Per-device ADB shell history with quick commands and OS terminal launch (`adb -s <serial> shell`), live streaming `logcat` filtered by selected app/package/buffer/level, and dedicated crash detection + `-b crash` buffer loader.
- **Network, Interactive Map Mock GPS & Timezone** — Toggles Wi-Fi/data/airplane mode, sets HTTP proxy, picks mock GPS coordinates on a Leaflet map with OpenStreetMap search dropdown and custom lat/lng/alt, and changes device timezone.
- **Built-in Network Capture Proxy** — Pure-Rust HTTP/HTTPS forward proxy (`0.0.0.0:<port>`) with one-click device proxy setup (LAN, emulator `10.0.2.2`, or `adb reverse`), live request table, filtering, JSON export, full HTTP header/body previews, HTTPS `CONNECT` tunnel metadata (host, duration, bytes), and a copyable debug `network_security_config.xml` note.
- **React Native & Metro Debug** — Probes Metro bundler status, runs `adb reverse`, reloads/opens dev menu, captures live `logcat` console logs, and extracts HTTP/network entries from OkHttp & `ReactNativeJS`.
- **UI Layout Inspector & User Journey Flowchart** — Captures live Android view hierarchies (`uiautomator dump`) with screenshot overlays, OCR text mapping, and an interactive React Flow **User Journey** recorder that taps elements on-device, pins coordinates, draws multi-branch screen transitions & Back-return arrows, supports per-screen/per-step notes, Auto Layout, Mermaid export, and JSON save/load.
- **Macro Engine** — Records `getevent` touch streams, parses raw logs into reusable actions, saves/loads JSON scripts, and plays macros back with progress events.

## Architecture

```text
.
├── .github/
│   └── workflows/
│       └── build.yml           # Test, typecheck, and cross-platform Tauri release workflow
├── docs/
│   └── gps-helper.md           # Mock GPS contract & Kotlin BroadcastReceiver helper guide
├── src/                        # React + TypeScript + Tailwind frontend
│   ├── index.css
│   └── lib/
│       ├── tauri.ts            # Typed Tauri invoke/event wrappers
│       └── types.ts            # Shared TypeScript interfaces
├── src-tauri/                  # Rust + Tauri v2 backend
│   ├── capabilities/
│   │   └── default.json
│   ├── src/
│   │   ├── commands.rs         # Registered Tauri IPC command handlers
│   │   ├── lib.rs              # Plugin setup, state, and invoke_handler registration
│   │   ├── main.rs             # Desktop entry point
│   │   └── models.rs           # Shared Rust structs and AppState
│   ├── Cargo.toml
│   └── tauri.conf.json
├── index.html
├── package.json
├── tailwind.config.js
├── tsconfig.json
└── vite.config.ts
```

> Backend submodules referenced in `src-tauri/src/lib.rs` (`adb`, `env_check`, `macro_engine`, `scrcpy`) implement the underlying CLI orchestration and parsing logic.

## Prerequisites

- **Node.js** 20+ and **npm**
- **Rust** stable toolchain (via `rustup`)
- **adb** (Android Platform Tools) available on `PATH`
- **scrcpy** available on `PATH` (for screen mirroring sessions)
- **Linux system libraries** (for Ubuntu/Debian builds):
  ```bash
  sudo apt-get install -y \
    libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev \
    librsvg2-dev libssl-dev libxdo-dev patchelf build-essential
  ```

## Development & Build Commands

```bash
# Install frontend dependencies
npm install

# Run frontend dev server only (Vite)
npm run dev

# Run full desktop app in dev mode (Tauri + Vite HMR)
npm run tauri dev

# Typecheck and build frontend bundle
npm run build

# Run Rust backend unit tests
cargo test --manifest-path src-tauri/Cargo.toml

# Build production desktop installers
npm run tauri build

# Auto-detect host OS and build matching desktop bundles with Yarn
yarn bundle

# Preview detected OS and command without building
yarn bundle --dry-run

# Build debug bundles or override targets
yarn bundle:debug
yarn bundle --bundles app
```

## IPC Summary

All frontend calls go through typed wrappers in [src/lib/tauri.ts](src/lib/tauri.ts) backed by commands registered in [src-tauri/src/lib.rs](src-tauri/src/lib.rs).

| Domain | Commands |
| --- | --- |
| Environment | `check_environment`, `resolve_binary` |
| Devices | `list_devices`, `get_device_info`, `start_device_tracker` |
| Wireless & QR | `wifi_connect`, `wifi_disconnect`, `wifi_pair`, `generate_wifi_qr`, `list_mdns_services`, `start_wifi_qr_watcher`, `stop_wifi_qr_watcher` |
| Display, Keys & Media | `get_display_info`, `set_resolution`, `set_density`, `send_keyevent`, `take_screenshot`, `record_screen_clip`, `run_shell_command` |
| Screen Simulator | `get_screen_sim_state`, `apply_screen_config`, `set_cutout_overlay`, `reset_screen_config` |
| scrcpy | `build_scrcpy_args`, `launch_scrcpy`, `stop_scrcpy`, `list_scrcpy_sessions` |
| Apps (APK Manager) | `list_apps`, `install_apk`, `uninstall_app`, `clear_app_data`, `force_stop_app`, `launch_app_package` |
| Monitor & Logcat / Shell | `get_device_metrics`, `get_app_pids`, `start_logcat_stream`, `stop_logcat_stream`, `get_crash_logs`, `open_external_shell` |
| Network & GPS | `get_network_state`, `set_wifi_enabled`, `set_data_enabled`, `set_airplane_mode`, `set_http_proxy`, `set_mock_gps` |
| Network Capture Proxy | `get_proxy_status`, `start_proxy_server`, `stop_proxy_server`, `get_proxy_entries`, `clear_proxy_entries` |
| Macro Engine | `start_macro_recording`, `stop_macro_recording`, `play_macro`, `stop_macro_playback`, `parse_getevent_sample`, `save_macro_json`, `load_macro_json` |

### Events

- `devices-changed` — Emits updated `DeviceInfo[]` when connected devices change.
- `wifi-pairing-event` — Emits progress updates during wireless QR pairing.
- `macro-playback-event` — Emits progress and completion state during macro playback.
- `logcat-event` — Emits parsed live `logcat` entries with crash detection flags.

## Multi-Platform Packaging

Bundling is configured in [src-tauri/tauri.conf.json](src-tauri/tauri.conf.json) with `"targets": "all"` and automated via [.github/workflows/build.yml](.github/workflows/build.yml):

- **macOS (`macos-latest`)**: Produces `.app` and `.dmg` bundles.
- **Windows (`windows-latest`)**: Produces `.msi` and NSIS `.exe` installers.
- **Linux (`ubuntu-22.04`)**: Produces `.deb` and `.AppImage` bundles.

The CI workflow runs `npm run build` and `cargo test --manifest-path src-tauri/Cargo.toml` before building and publishing release bundles via `tauri-apps/tauri-action@v0` on the GitHub Releases page. It only triggers on `v*` release tag pushes (or manual `workflow_dispatch`), not on regular code pushes or pull requests.
