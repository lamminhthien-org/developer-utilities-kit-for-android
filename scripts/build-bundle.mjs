#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

const HOST_OS_CONFIG = {
  darwin: {
    label: "macOS",
    defaultBundles: ["app", "dmg"],
    artifactDirs: ["macos", "dmg"],
  },
  win32: {
    label: "Windows",
    defaultBundles: ["msi", "nsis"],
    artifactDirs: ["msi", "nsis"],
  },
  linux: {
    label: "Linux",
    defaultBundles: ["deb", "appimage"],
    artifactDirs: ["deb", "appimage"],
  },
};

function parseArgs(argv) {
  let dryRun = false;
  let debug = false;
  let customBundles = null;
  const forwardArgs = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--debug" || arg === "-d") {
      debug = true;
      forwardArgs.push(arg);
    } else if (arg === "--bundles" || arg === "-b") {
      const next = argv[++i];
      if (!next) {
        console.error("Error: --bundles requires a comma-separated list of targets.");
        process.exit(1);
      }
      customBundles = next
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (arg.startsWith("--bundles=")) {
      customBundles = arg
        .slice("--bundles=".length)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else {
      forwardArgs.push(arg);
    }
  }

  return { dryRun, debug, customBundles, forwardArgs };
}

function resolveTauriBin() {
  const binName = process.platform === "win32" ? "tauri.cmd" : "tauri";
  const localBin = path.join(rootDir, "node_modules", ".bin", binName);
  if (fs.existsSync(localBin)) {
    return localBin;
  }
  return null;
}

function main() {
  const { dryRun, debug, customBundles, forwardArgs } = parseArgs(
    process.argv.slice(2),
  );

  const platform = process.platform;
  const arch = process.arch;
  const osConfig = HOST_OS_CONFIG[platform];

  if (!osConfig && !customBundles) {
    console.error(
      `Unsupported host OS: "${platform}" (${arch}). Pass --bundles <targets> explicitly.`,
    );
    process.exit(1);
  }

  const bundles = customBundles ?? osConfig.defaultBundles;
  const tauriArgs = ["build", "--bundles", bundles.join(","), ...forwardArgs];

  console.log(
    `[bundle] Detected host: ${osConfig ? osConfig.label : platform} (${platform}/${arch})`,
  );
  console.log(`[bundle] Mode: ${debug ? "debug" : "release"}`);
  console.log(`[bundle] Targets: ${bundles.join(", ")}`);

  const localTauriBin = resolveTauriBin();
  const cmd = localTauriBin ?? (platform === "win32" ? "yarn.cmd" : "yarn");
  const args = localTauriBin ? tauriArgs : ["tauri", ...tauriArgs];

  console.log(`[bundle] Running: ${cmd} ${args.join(" ")}`);

  if (dryRun) {
    console.log("[bundle] Dry run complete — no build executed.");
    return;
  }

  const result = spawnSync(cmd, args, {
    cwd: rootDir,
    stdio: "inherit",
    shell: platform === "win32",
  });

  if (result.error) {
    console.error(`[bundle] Failed to launch tauri CLI: ${result.error.message}`);
    process.exit(1);
  }

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }

  const profileDir = debug ? "debug" : "release";
  const bundleRoot = path.join(rootDir, "src-tauri", "target", profileDir, "bundle");
  if (fs.existsSync(bundleRoot)) {
    console.log(`\n[bundle] Output directory: ${bundleRoot}`);
    const dirs = osConfig ? osConfig.artifactDirs : fs.readdirSync(bundleRoot);
    for (const dir of dirs) {
      const fullDir = path.join(bundleRoot, dir);
      if (fs.existsSync(fullDir) && fs.statSync(fullDir).isDirectory()) {
        for (const entry of fs.readdirSync(fullDir)) {
          console.log(`  - ${path.join(fullDir, entry)}`);
        }
      }
    }
  }
}

main();
