# Release Notes — DroidDeck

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
- **Release binary**: `npx tauri build --no-bundle` built `src-tauri/target/release/droid-deck`.
- **Live emulator test**: Tested on `Medium_Phone` (`emulator-5554`, `1080×2400`) — verified `capture_screen_preview` (`e2e_capture_screen_preview_live`), 2x spam click timing (`556ms` total), and swipe execution.
- **UI Screenshots**: Updated `docs/screenshots/ui_06_macros.png` and added `docs/screenshots/ui_10_macro_commands.png`.
