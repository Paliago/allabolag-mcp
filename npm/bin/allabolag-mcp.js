#!/usr/bin/env node
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, spawn } = require("node:child_process");

const REPO = "Paliago/allabolag-mcp";
const PKG = require("../package.json");
const VERSION = PKG.version;
const TAG = `v${VERSION}`;

function getPlatformSpec() {
  const platform = process.platform;
  const arch = process.arch;

  if (platform === "darwin" && arch === "arm64") {
    return { asset: "allabolag-mcp-darwin-arm64.tar.gz", binName: "allabolag-mcp", ext: "tar.gz" };
  }
  if (platform === "linux" && arch === "x64") {
    return { asset: "allabolag-mcp-linux-x64.tar.gz", binName: "allabolag-mcp", ext: "tar.gz" };
  }
  if (platform === "linux" && arch === "arm64") {
    return { asset: "allabolag-mcp-linux-arm64.tar.gz", binName: "allabolag-mcp", ext: "tar.gz" };
  }
  if (platform === "win32" && arch === "x64") {
    return { asset: "allabolag-mcp-windows-x64.zip", binName: "allabolag-mcp.exe", ext: "zip" };
  }

  throw new Error(
    `Unsupported platform: ${platform}/${arch}. ` +
      `Prebuilt binaries are available for darwin/arm64, linux/x64, linux/arm64, and win32/x64 (experimental). ` +
      `You can build from source at https://github.com/${REPO}.`
  );
}

function getCacheDir() {
  if (process.platform === "win32") {
    const base = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    return path.join(base, "allabolag-mcp", TAG);
  }
  const base = process.env.XDG_CACHE_HOME || path.join(os.homedir(), ".cache");
  return path.join(base, "allabolag-mcp", TAG);
}

async function fetchBuffer(url) {
  const res = await fetch(url, {
    redirect: "follow",
    headers: { "User-Agent": `allabolag-mcp-npm/${VERSION}` },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

function sha256Hex(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function parseChecksum(checksumsText, assetName) {
  for (const rawLine of checksumsText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
    if (match && match[2].trim() === assetName) {
      return match[1].toLowerCase();
    }
  }
  return null;
}

async function ensureBinary() {
  if (process.env.ALLABOLAG_MCP_BIN && fs.existsSync(process.env.ALLABOLAG_MCP_BIN)) {
    return process.env.ALLABOLAG_MCP_BIN;
  }

  const spec = getPlatformSpec();
  const cacheDir = getCacheDir();
  const binPath = path.join(cacheDir, spec.binName);

  if (fs.existsSync(binPath)) {
    return binPath;
  }

  fs.mkdirSync(cacheDir, { recursive: true });
  const baseUrl = `https://github.com/${REPO}/releases/download/${TAG}`;

  process.stderr.write(`allabolag-mcp: downloading ${spec.asset} (${TAG})...\n`);

  const [archiveBuf, checksumsBuf] = await Promise.all([
    fetchBuffer(`${baseUrl}/${spec.asset}`),
    fetchBuffer(`${baseUrl}/checksums.txt`),
  ]);

  const expectedHash = parseChecksum(checksumsBuf.toString("utf8"), spec.asset);
  if (!expectedHash) {
    throw new Error(`Could not find SHA-256 entry for ${spec.asset} in checksums.txt`);
  }
  const actualHash = sha256Hex(archiveBuf);
  if (actualHash !== expectedHash) {
    throw new Error(
      `SHA-256 mismatch for ${spec.asset}: expected ${expectedHash}, got ${actualHash}`
    );
  }

  const tmpDir = fs.mkdtempSync(path.join(cacheDir, ".tmp-"));
  try {
    const archivePath = path.join(tmpDir, spec.asset);
    fs.writeFileSync(archivePath, archiveBuf);

    if (spec.ext === "tar.gz") {
      execFileSync("tar", ["-xzf", archivePath, "-C", tmpDir], { stdio: "ignore" });
    } else {
      execFileSync(
        "powershell",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          `Expand-Archive -LiteralPath '${archivePath.replace(/'/g, "''")}' -DestinationPath '${tmpDir.replace(/'/g, "''")}' -Force`,
        ],
        { stdio: "ignore" }
      );
    }

    const extractedBin = path.join(tmpDir, spec.binName);
    if (!fs.existsSync(extractedBin)) {
      throw new Error(`Expected binary ${spec.binName} not found inside ${spec.asset}`);
    }

    if (process.platform !== "win32") {
      fs.chmodSync(extractedBin, 0o755);
    }

    try {
      fs.renameSync(extractedBin, binPath);
    } catch {
      fs.copyFileSync(extractedBin, binPath);
      if (process.platform !== "win32") {
        fs.chmodSync(binPath, 0o755);
      }
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  return binPath;
}

async function main() {
  try {
    const binPath = await ensureBinary();
    const child = spawn(binPath, process.argv.slice(2), {
      stdio: "inherit",
    });

    child.on("error", (err) => {
      process.stderr.write(`allabolag-mcp: failed to launch binary: ${err.message}\n`);
      process.exit(1);
    });

    child.on("exit", (code, signal) => {
      if (signal) {
        process.kill(process.pid, signal);
      } else {
        process.exit(code ?? 0);
      }
    });
  } catch (err) {
    process.stderr.write(`allabolag-mcp: ${err.message}\n`);
    process.exit(1);
  }
}

main();
