/**
 * Promote the latest run to the baseline for its profile.
 * Refuses when SLO thresholds failed unless --force is passed.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { readJson, toSnapshot, type K6Summary } from './lib/summary.ts';

const reportDir = process.env.REPORT_DIR ?? 'reports';
const snapshot = toSnapshot(readJson<K6Summary>(`${reportDir}/summary.json`));
const failed = snapshot.thresholds.filter((t) => !t.ok);

if (failed.length && !process.argv.includes('--force')) {
  console.error(`Refusing to baseline a run with ${failed.length} failed threshold(s). Fix it or use --force.`);
  process.exit(1);
}

mkdirSync('baselines', { recursive: true });
const path = `baselines/${snapshot.profile}.json`;
writeFileSync(path, JSON.stringify(snapshot, null, 2) + '\n');
console.log(
  `Baseline written: ${path} (${Object.keys(snapshot.metrics).length} metrics, commit ${snapshot.gitSha.slice(0, 7)}). Commit it.`,
);
