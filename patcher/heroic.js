"use strict";
// Heroic Games Launcher helpers for the installer (Epic Games Store copies).
//
//   heroic.js find           <heroicDir>                 -> "appName<TAB>installPath" lines
//   heroic.js add-wrapper    <heroicDir> <appName> <exe> (Heroic must be closed)
//   heroic.js remove-wrapper <heroicDir> <appName> <exe> (Heroic must be closed)
//
// <heroicDir> is Heroic's config folder, e.g. ~/.config/heroic.
//
// Epic games are installed by legendary; Heroic keeps its list in
// legendaryConfig/legendary/installed.json. Per-game settings live in
// GamesConfig/<appName>.json as { "<appName>": { ...settings }, "version", "explicit" };
// "wrapperOptions" is a list of { exe, args } run in front of the game.

const fs = require("fs");
const path = require("path");

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function writeJsonAtomic(file, data) {
  const tmp = file + ".cx-tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

function isCrosshairX(entry) {
  if (!entry || !entry.install_path) return false;
  if (!fs.existsSync(path.join(entry.install_path, "resources", "app.asar"))) return false;
  const exe = path.basename(String(entry.executable || "").replace(/\\/g, "/")).toLowerCase();
  return /^crosshair[ _-]?x\.exe$/.test(exe) || /crosshair\s*x/i.test(String(entry.title || ""));
}

function find(heroicDir) {
  const file = path.join(heroicDir, "legendaryConfig", "legendary", "installed.json");
  let installed;
  try {
    installed = readJson(file);
  } catch {
    return [];
  }
  return Object.values(installed)
    .filter(isCrosshairX)
    .map((e) => ({ appName: e.app_name, installPath: e.install_path }));
}

function configFile(heroicDir, appName) {
  if (!/^[\w.-]+$/.test(appName)) throw new Error(`unexpected app name: ${appName}`);
  return path.join(heroicDir, "GamesConfig", appName + ".json");
}

function addWrapper(heroicDir, appName, exe) {
  const file = configFile(heroicDir, appName);
  let data;
  if (fs.existsSync(file)) {
    const text = fs.readFileSync(file, "utf8");
    data = JSON.parse(text);
    const backup = file + ".crosshairx-backup";
    if (!fs.existsSync(backup)) fs.writeFileSync(backup, text);
  } else {
    // Same shape Heroic writes for a game with no overrides; it fills in the
    // defaults from the global config when loading.
    fs.mkdirSync(path.dirname(file), { recursive: true });
    data = { [appName]: {}, version: "v0", explicit: false };
  }
  const settings = (data[appName] = data[appName] || {});
  const wrappers = Array.isArray(settings.wrapperOptions) ? settings.wrapperOptions : [];
  if (wrappers.some((w) => w && w.exe === exe)) return false;
  // Ours first, so it sees the game command before other wrappers run it.
  settings.wrapperOptions = [{ exe, args: "" }, ...wrappers.filter((w) => !String(w && w.exe).endsWith("/crosshairx-wrapper.sh"))];
  writeJsonAtomic(file, data);
  return true;
}

function removeWrapper(heroicDir, appName, exe) {
  const file = configFile(heroicDir, appName);
  if (!fs.existsSync(file)) return false;
  const data = readJson(file);
  const settings = data[appName];
  if (!settings || !Array.isArray(settings.wrapperOptions)) return false;
  const before = settings.wrapperOptions.length;
  settings.wrapperOptions = settings.wrapperOptions.filter((w) => !(w && (w.exe === exe || String(w.exe).endsWith("/crosshairx-wrapper.sh"))));
  if (settings.wrapperOptions.length === before) return false;
  // We created this file (no backup was needed) and it now holds nothing
  // else: remove it so uninstalling leaves no trace.
  const onlyEmptyWrappers = Object.keys(settings).every((k) => k === "wrapperOptions") && settings.wrapperOptions.length === 0;
  const onlyOurKeys = Object.keys(data).every((k) => k === appName || k === "version" || k === "explicit");
  if (onlyEmptyWrappers && onlyOurKeys && !fs.existsSync(file + ".crosshairx-backup")) {
    fs.unlinkSync(file);
    return true;
  }
  writeJsonAtomic(file, data);
  return true;
}

module.exports = { find, addWrapper, removeWrapper };

if (require.main === module) {
  const [cmd, dir, appName, exe] = process.argv.slice(2);
  try {
    switch (cmd) {
      case "find":
        for (const g of find(dir)) console.log(`${g.appName}\t${g.installPath}`);
        break;
      case "add-wrapper": addWrapper(dir, appName, exe); break;
      case "remove-wrapper": removeWrapper(dir, appName, exe); break;
      default: console.error("unknown command"); process.exit(2);
    }
  } catch (e) {
    console.error("error: " + e.message);
    process.exit(1);
  }
}
