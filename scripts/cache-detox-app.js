#!/usr/bin/env node

// Stores a freshly built Detox app as the shared cache for its version:
//   builds/detox/<version>/TagMango.app  — the app
//   builds/detox/<version>/.sha          — the TagMangoApp commit it was built from
// The worker only reuses the app while .sha equals the head of v/<version>.
//
// usage: node scripts/cache-detox-app.js <builtApp> <cacheDir> <sha> <tag>
//
// Never fails the caller: every problem is logged and the script exits 0.

const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const [builtApp, cacheDir, sha, tag = String(process.pid)] =
  process.argv.slice(2);

const log = (message) => console.log(`[detox-cache] ${message}`);

const appExecutable = (app) => {
  try {
    return execFileSync(
      "plutil",
      ["-extract", "CFBundleExecutable", "raw", path.join(app, "Info.plist")],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    ).trim();
  } catch {
    return "TagMango";
  }
};

const main = () => {
  if (!builtApp || !cacheDir || !/^[0-9a-f]{40}$/.test(sha ?? "")) {
    log(`skipped: bad arguments (${process.argv.slice(2).join(" ")})`);
    return;
  }

  const executable = path.join(builtApp, appExecutable(builtApp));
  if (!fs.existsSync(executable)) {
    log(`skipped: no built app at ${executable}`);
    return;
  }

  const cachedApp = path.join(cacheDir, "TagMango.app");
  const shaFile = path.join(cacheDir, ".sha");
  const cachedSha = fs.existsSync(shaFile)
    ? fs.readFileSync(shaFile, "utf8").trim()
    : null;
  if (fs.existsSync(cachedApp) && cachedSha === sha) {
    log(`skipped: ${cachedApp} is already ${sha.slice(0, 8)}`);
    return;
  }

  fs.mkdirSync(cacheDir, { recursive: true });
  const tmpApp = path.join(cacheDir, `.TagMango.app.tmp-${tag}`);
  const tmpSha = path.join(cacheDir, `.sha.tmp-${tag}`);
  const staleApp = path.join(cacheDir, `.TagMango.app.stale-${tag}`);
  try {
    fs.rmSync(tmpApp, { recursive: true, force: true });
    // cp -R keeps symlinks and permissions inside the bundle
    execFileSync("cp", ["-R", builtApp, tmpApp]);
    // an app from another commit (or with no .sha) is stale: move it aside
    if (fs.existsSync(cachedApp)) {
      log(`replacing stale cache (${cachedSha?.slice(0, 8) ?? "no .sha"})`);
      fs.renameSync(cachedApp, staleApp);
    }
    // rename onto an existing, non-empty directory fails (ENOTEMPTY) instead
    // of moving into it, so a parallel deployment that got there first wins
    fs.renameSync(tmpApp, cachedApp);
    fs.writeFileSync(tmpSha, `${sha}\n`);
    fs.renameSync(tmpSha, path.join(cacheDir, ".sha"));
    log(`cached ${sha.slice(0, 8)} at ${cachedApp}`);
  } catch (error) {
    log(`skipped: ${error.message}`);
  } finally {
    fs.rmSync(tmpApp, { recursive: true, force: true });
    fs.rmSync(tmpSha, { force: true });
    fs.rmSync(staleApp, { recursive: true, force: true });
  }
};

try {
  main();
} catch (error) {
  log(`skipped: ${error.message}`);
}
