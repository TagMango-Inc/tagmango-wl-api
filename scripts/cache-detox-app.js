#!/usr/bin/env node

// Stores a freshly built Detox app as the shared cache for its version,
// builds/detox/<version>/TagMango.app, unless one is already there.
// To refresh it after new commits on v/<version>, delete that folder.
//
// usage: node scripts/cache-detox-app.js <builtApp> <cacheDir> <tag>
//
// Never fails the caller: every problem is logged and the script exits 0.

const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const [builtApp, cacheDir, tag = String(process.pid)] = process.argv.slice(2);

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
  if (!builtApp || !cacheDir) {
    log(`skipped: bad arguments (${process.argv.slice(2).join(" ")})`);
    return;
  }

  const executable = path.join(builtApp, appExecutable(builtApp));
  if (!fs.existsSync(executable)) {
    log(`skipped: no built app at ${executable}`);
    return;
  }

  const cachedApp = path.join(cacheDir, "TagMango.app");
  if (fs.existsSync(cachedApp)) {
    log(`skipped: ${cachedApp} already exists`);
    return;
  }

  fs.mkdirSync(cacheDir, { recursive: true });
  const tmpApp = path.join(cacheDir, `.TagMango.app.tmp-${tag}`);
  try {
    fs.rmSync(tmpApp, { recursive: true, force: true });
    // cp -R keeps symlinks and permissions inside the bundle
    execFileSync("cp", ["-R", builtApp, tmpApp]);
    // rename onto an existing, non-empty directory fails (ENOTEMPTY) instead
    // of moving into it, so a parallel deployment that got there first wins
    fs.renameSync(tmpApp, cachedApp);
    log(`cached at ${cachedApp}`);
  } catch (error) {
    log(`skipped: ${error.message}`);
  } finally {
    fs.rmSync(tmpApp, { recursive: true, force: true });
  }
};

try {
  main();
} catch (error) {
  log(`skipped: ${error.message}`);
}
