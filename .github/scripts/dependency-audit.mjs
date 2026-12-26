import { spawnSync } from "node:child_process";

const targets = ["functions", "product-importer-service", "tests"];
let failed = false;

for (const prefix of targets) {
  const result = spawnSync("npm", ["audit", "--prefix", prefix, "--json"], {
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024
  });
  const raw = result.stdout || result.stderr || "";
  let report;
  try {
    report = JSON.parse(raw);
  } catch {
    console.error(`[${prefix}] npm audit did not return valid JSON (exit ${result.status}).`);
    console.error(raw.slice(-4000));
    failed = true;
    continue;
  }

  const counts = report.metadata?.vulnerabilities || {};
  console.log(`\n=== ${prefix} dependency audit ===`);
  console.log(JSON.stringify({
    totals: {
      info: counts.info || 0,
      low: counts.low || 0,
      moderate: counts.moderate || 0,
      high: counts.high || 0,
      critical: counts.critical || 0,
      total: counts.total || 0
    },
    advisories: Object.entries(report.vulnerabilities || {}).map(([name, item]) => ({
      package: name,
      severity: item.severity,
      direct: item.isDirect,
      installedRange: item.range,
      fixAvailable: item.fixAvailable,
      advisories: (item.via || []).filter(v => typeof v === "object").map(v => ({
        title: v.title,
        url: v.url,
        range: v.range
      }))
    }))
  }, null, 2));

  // npm audit exits 1 when vulnerabilities exist; that is report data, not a CI failure.
  if (result.error || (result.status !== 0 && result.status !== 1)) {
    console.error(`[${prefix}] npm audit execution failed: ${result.error?.message || result.status}`);
    failed = true;
  }
}

if (failed) process.exitCode = 1;
