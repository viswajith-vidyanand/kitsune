/** Scan every route with the impeccable rendered detector, so Track B works
 *  from measured findings instead of one screen's impression. */
import { execSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PROFILE = process.env.TEMP + "/kitsune-cdp-profile";
const BASE = "http://localhost:5173/index.html#/";
const ROUTES = ["library", "intake", "knowledge", "tutor", "settings", "review", "now"];

const detect = "C:/Users/Asus/.config/opencode/skills/impeccable/scripts/impeccable.cmd";

function killEdge() {
  const ps = execSync(
    `powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"Name='msedge.exe'\\" | Where-Object { $_.CommandLine -like '*kitsune-cdp-profile*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"`,
    { stdio: "ignore" }
  );
  void ps;
}

const all = {};
for (const route of ROUTES) {
  killEdge();
  spawn(EDGE, [`--remote-debugging-port=9223`, `--user-data-dir=${PROFILE}`, "--window-size=1440,900", BASE + route], {
    detached: true,
    stdio: "ignore"
  }).unref();
  await new Promise((r) => setTimeout(r, 7000));

  let out = [];
  try {
    const raw = execSync(`"${detect}" detect --cdp 9223 --target Kitsune --json`, {
      encoding: "utf8",
      cwd: "C:/Users/Asus/dev/kitsune/apps/web",
      timeout: 90_000
    });
    out = JSON.parse(raw);
  } catch (e) {
    // the detector exits 1 when it has findings — the JSON is still on stdout
    const stdout = e.stdout ?? "";
    try {
      out = JSON.parse(stdout);
    } catch {
      out = [{ error: (stdout || String(e.message)).slice(0, 160) }];
    }
  }
  all[route] = out;
  console.log(`${route}: ${out.length} finding(s)`);
  for (const f of out) {
    if (f.error) console.log(`   ! ${f.error}`);
    else console.log(`   [${f.severity}] ${f.antipattern} — ${f.snippet} @ ${f.selector}`);
  }
}
killEdge();

// roll up by antipattern to expose the systemic ones
const byKind = {};
for (const [route, list] of Object.entries(all)) {
  for (const f of list) {
    if (f.error) continue;
    const k = f.antipattern;
    byKind[k] ??= { count: 0, routes: new Set(), snippet: f.snippet, selector: f.selector };
    byKind[k].count++;
    byKind[k].routes.add(route);
  }
}
console.log("\n=== rollup ===");
for (const [k, v] of Object.entries(byKind)) {
  console.log(`   ${k}: ${v.count} finding(s) on ${[...v.routes].join(", ")}`);
  console.log(`      "${v.snippet}" @ ${v.selector}`);
}