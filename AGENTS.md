# Agent Rules

Guidelines for AI agents and contributors working in this repository (`developer-utilities-kit-for-android`, Tauri v2 + React + TypeScript + Rust).

## File Size & Modularity Rule

- **Maximum file size: 400 lines** per source file (target **200–400 lines**).
- Do not add large new features directly into files already near or over 400 lines; extract cohesive submodules, components, hooks, or helpers first.
- When refactoring an oversized file:
  - **Keep behavior, types, props, and public exports identical** (re-export from the original entry file where appropriate).
  - **React pages (`src/pages/<Page>.tsx`)**: Keep the page file as a thin orchestrator; move cohesive UI sections, modals, toolbars, and helpers into `src/components/<page>/` (or `src/pages/<page>/` submodules).
  - **TypeScript libraries (`src/lib/`)**: Split into a directory `src/lib/<name>/` with focused modules and a barrel `index.ts` (or keep the original `.ts` file re-exporting from it so imports stay stable).
  - **Rust commands (`src-tauri/src/commands/`)**: Group `#[tauri::command]` functions by domain and re-export them from `commands/mod.rs` so `lib.rs`'s `generate_handler![]` keeps working cleanly.
  - **Rust modules (`src-tauri/src/`)**: Split oversized `.rs` files into `<module>/mod.rs` + cohesive submodules.
- Check line counts before finishing:
  - Frontend: `find src -type f \( -name '*.ts' -o -name '*.tsx' \) -exec wc -l {} + | sort -rn | head -n 20`
  - Backend: `find src-tauri/src -type f -name '*.rs' -exec wc -l {} + | sort -rn | head -n 20`

## Verification Before Finishing

- Run frontend typecheck & build: `npm run build` (`tsc && vite build`).
- Run backend check when Rust files change: `cargo check --manifest-path src-tauri/Cargo.toml`.
- Keep commits clean and focused; do not commit build artifacts (`dist/`, `src-tauri/target/`).

## Notes on Existing Legacy Files

Refactoring is being rolled out incrementally starting with files over 1,000 lines. When touching any remaining file over 400 lines, prefer extracting the modified or newly added logic into a smaller focused file rather than growing it further.
