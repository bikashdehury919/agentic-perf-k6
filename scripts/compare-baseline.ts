/**
 * Deterministic gate: compares reports/summary.json with baselines/<profile>.json.
 * Writes reports/comparison.json + reports/comparison.md. Exit 1 on FAIL
 * (pass --no-fail to only report).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { DEFAULT_OPTIONS, compare, type Comparison } from './lib/compare.ts';
import { fmtMs, fmtPct, readJson, toSnapshot, type K6Summary, type Snapshot } from './lib/summary.ts';

const reportDir = process.env.REPORT_DIR ?? 'reports';
const summary = readJson<K6Summary>(`${reportDir}/summary.json`);
const current = toSnapshot(summary);
const baselinePath = `baselines/${current.profile}.json`;
const baseline = existsSync(baselinePath) ? readJson<Snapshot>(baselinePath) : undefined;
const runInfo = existsSync(`${reportDir}/run-info.json`) ? JSON.parse(readFileSync(`${reportDir}/run-info.json`, 'utf8')) : { exitCode: 0 };

const result = compare(current, baseline, Number(runInfo.exitCode ?? 0), {
  ...DEFAULT_OPTIONS,
  tolerancePct: Number(process.env.PERF_REGRESSION_TOLERANCE ?? DEFAULT_OPTIONS.tolerancePct),
  minAbsDeltaMs: Number(process.env.PERF_NOISE_FLOOR_MS ?? DEFAULT_OPTIONS.minAbsDeltaMs),
});

writeFileSync(`${reportDir}/comparison.json`, JSON.stringify({ current, baselineSha: baseline?.gitSha, ...result }, null, 2));
writeFileSync(`${reportDir}/comparison.md`, toMarkdown(result, current, baseline));
console.log(readFileSync(`${reportDir}/comparison.md`, 'utf8'));

if (result.verdict === 'FAIL' && !process.argv.includes('--no-fail')) process.exit(1);

function toMarkdown(r: Comparison, cur: Snapshot, base?: Snapshot): string {
  const icon = { PASS: ':green_circle:', WARN: ':yellow_circle:', FAIL: ':red_circle:' }[r.verdict];
  const lines = [
    `## ${icon} Performance gate: **${r.verdict}**`,
    '',
    `Profile \`${cur.profile}\` · env \`${cur.environment}\` · commit \`${cur.gitSha.slice(0, 7)}\`` +
      (base ? ` · baseline \`${base.gitSha.slice(0, 7)}\` (${base.createdAt.slice(0, 10)})` : ' · no baseline'),
    '',
    ...r.reasons.map((x) => `- ${x}`),
    '',
  ];
  if (r.thresholdsFailed.length) {
    lines.push('### :x: Failed SLO thresholds', '', ...r.thresholdsFailed.map((t) => `- \`${t}\``), '');
  }
  const rows = r.diffs.length
    ? r.diffs
    : Object.entries(cur.metrics)
        .filter(([, m]) => m.type === 'trend')
        .map(([metric, m]) => ({ metric, stat: 'p(95)', current: m.values['p(95)'], status: 'new' as const }));
  lines.push(
    `### Metrics (tolerance ${r.options.tolerancePct}% on p95, noise floor ${r.options.minAbsDeltaMs} ms)`,
    '',
    '| Metric | Stat | Baseline | Current | Δ | Status |',
    '|---|---|---:|---:|---:|---|',
  );
  for (const d of rows) {
    const isRate = d.stat === 'rate' && !d.metric.startsWith('http_reqs');
    const f = (v?: number) => (d.metric === 'http_reqs' ? (v === undefined ? 'n/a' : `${v.toFixed(1)}/s`) : isRate ? fmtPct(v) : fmtMs(v));
    const delta = 'deltaPct' in d && d.deltaPct !== undefined ? `${d.deltaPct > 0 ? '+' : ''}${d.deltaPct.toFixed(1)}%` : '';
    const st = {
      regression: ':red_circle: regression',
      improvement: ':green_circle: better',
      ok: 'ok',
      new: 'new',
      missing: ':warning: missing',
    }[d.status];
    lines.push(`| \`${d.metric}\` | ${d.stat} | ${f('baseline' in d ? d.baseline : undefined)} | ${f(d.current)} | ${delta} | ${st} |`);
  }
  lines.push('');
  return lines.join('\n');
}
