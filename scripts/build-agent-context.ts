/**
 * Builds reports/agent-context.md: a compact, factual brief for the Claude agent.
 * Keeping the context small and pre-computed makes the analysis cheaper,
 * faster and less prone to the model inventing numbers.
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { failedChecks, fmtMs, fmtPct, readJson, type K6Summary } from './lib/summary.ts';

const reportDir = process.env.REPORT_DIR ?? 'reports';
const summary = readJson<K6Summary>(`${reportDir}/summary.json`);
const comparisonMd = existsSync(`${reportDir}/comparison.md`) ? readFileSync(`${reportDir}/comparison.md`, 'utf8') : '_comparison not run_';
const runInfo = existsSync(`${reportDir}/run-info.json`) ? readFileSync(`${reportDir}/run-info.json`, 'utf8') : '{}';

const endpoints = Object.entries(summary.metrics)
  .filter(([name]) => name.startsWith('http_req_duration{name:'))
  .map(([name, m]) => ({ name: name.slice('http_req_duration{name:'.length, -1), v: m.values }))
  .sort((a, b) => (b.v['p(95)'] ?? 0) - (a.v['p(95)'] ?? 0));

const m = summary.metrics;
const changed = changedFiles();
const targetLog = tail(`${reportDir}/target.log`, 40);
const checks = failedChecks(summary.root_group);

const md = `# Performance run brief (generated - facts only)

## Run
\`\`\`json
${runInfo}
\`\`\`
Target: QuickPizza at ${summary.meta?.baseUrl ?? 'n/a'} · Profile: ${summary.meta?.profile} · Env: ${summary.meta?.environment} · Container CPU limit (QP_CPUS): ${process.env.QP_CPUS ?? 'default (2) / not set'}

## Headline
- Requests: ${m.http_reqs?.values.count ?? 'n/a'} (${m.http_reqs?.values.rate?.toFixed(1) ?? 'n/a'}/s)
- http_req_duration p95 / p99: ${fmtMs(m.http_req_duration?.values['p(95)'])} / ${fmtMs(m.http_req_duration?.values['p(99)'])}
- http_req_failed: ${fmtPct(m.http_req_failed?.values.rate)} · business_errors: ${fmtPct(m.business_errors?.values.rate)} · checks pass: ${fmtPct(m.checks?.values.rate)}
- Pizzas recommended: ${m.pizzas_recommended?.values.count ?? 0} · Ratings created: ${m.ratings_created?.values.count ?? 0} · Max VUs: ${m.vus_max?.values.max ?? 'n/a'}
- Browse journey p95: ${fmtMs(m.journey_browse_duration?.values['p(95)'])} · Rate journey p95: ${fmtMs(m.journey_rate_duration?.values['p(95)'])}

## Endpoints (slowest first)
| Endpoint | avg | p90 | p95 | p99 | max |
|---|---:|---:|---:|---:|---:|
${endpoints.map(({ name, v }) => `| ${name} | ${fmtMs(v.avg)} | ${fmtMs(v['p(90)'])} | ${fmtMs(v['p(95)'])} | ${fmtMs(v['p(99)'])} | ${fmtMs(v.max)} |`).join('\n')}

## Failed checks
${checks.length ? checks.map((c) => `- ${c.path} → "${c.name}": ${c.fails} fails / ${c.passes} passes`).join('\n') : '- none'}

## Deterministic gate result
${comparisonMd}

## Changed files in this change set
${changed.length ? changed.map((f) => `- ${f}`).join('\n') : '- (not available - local run or no base ref)'}

## QuickPizza container log (last lines)
\`\`\`
${targetLog || '(no target log captured)'}
\`\`\`

## Raw artifacts
- reports/summary.json (full k6 summary), reports/comparison.json, reports/k6-dashboard.html, baselines/*.json
`;

writeFileSync(`${reportDir}/agent-context.md`, md);
console.log(`Wrote ${reportDir}/agent-context.md (${md.split('\n').length} lines)`);

function changedFiles(): string[] {
  if (process.env.CHANGED_FILES) return process.env.CHANGED_FILES.split(/[\s,]+/).filter(Boolean);
  const base = process.env.GITHUB_BASE_REF;
  if (!base) return [];
  try {
    return execSync(`git diff --name-only origin/${base}...HEAD`, { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .split('\n')
      .filter(Boolean)
      .slice(0, 50);
  } catch {
    return [];
  }
}

function tail(path: string, n: number): string {
  if (!existsSync(path)) return '';
  return readFileSync(path, 'utf8').trim().split('\n').slice(-n).join('\n');
}
