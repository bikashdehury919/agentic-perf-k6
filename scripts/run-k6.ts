/**
 * Wrapper around `k6 run` so local and CI runs are identical:
 *  - sets reporting env vars (git sha, run id, report dir)
 *  - exports the k6 web dashboard as a self-contained HTML report
 *  - records the k6 exit code in reports/run-info.json (99 = thresholds failed)
 * Usage: PROFILE=smoke TEST_ENV=local tsx scripts/run-k6.ts [extra k6 args]
 */
import { spawnSync, execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const profile = process.env.PROFILE ?? 'smoke';
const testEnv = process.env.TEST_ENV ?? 'local';
const reportDir = process.env.REPORT_DIR ?? 'reports';
const script = process.env.K6_SCRIPT ?? 'perf/tests/quickpizza.test.ts';
const isCI = process.env.CI === 'true';

mkdirSync(reportDir, { recursive: true });

const gitSha = process.env.GITHUB_SHA ?? safeGit('git rev-parse HEAD') ?? 'local';
const gitRef = process.env.GITHUB_HEAD_REF || process.env.GITHUB_REF_NAME || safeGit('git rev-parse --abbrev-ref HEAD') || 'local';
const runId = process.env.GITHUB_RUN_ID ?? `local-${Date.now()}`;

const env = {
  ...process.env,
  PROFILE: profile,
  TEST_ENV: testEnv,
  REPORT_DIR: reportDir,
  GIT_SHA: gitSha,
  GIT_REF: gitRef,
  RUN_ID: runId,
  K6_WEB_DASHBOARD: 'true',
  K6_WEB_DASHBOARD_EXPORT: `${reportDir}/k6-dashboard.html`,
  // No live dashboard server in CI; locally open http://127.0.0.1:5665 while the test runs.
  K6_WEB_DASHBOARD_PORT: isCI ? '-1' : (process.env.K6_WEB_DASHBOARD_PORT ?? '5665'),
  K6_NO_USAGE_REPORT: 'true',
};

const args = ['run', ...process.argv.slice(2), script];
console.log(`> k6 ${args.join(' ')}  [PROFILE=${profile} TEST_ENV=${testEnv}]`);
const started = Date.now();
const result = spawnSync('k6', args, { stdio: 'inherit', env, shell: process.platform === 'win32' });

if (result.error) {
  console.error(`Could not start k6: ${result.error.message}. Is k6 installed and on PATH? (k6 version)`);
  process.exit(127);
}

const exitCode = result.status ?? 1;
writeFileSync(
  `${reportDir}/run-info.json`,
  JSON.stringify({ profile, testEnv, gitSha, gitRef, runId, exitCode, durationSec: Math.round((Date.now() - started) / 1000) }, null, 2),
);
console.log(`k6 finished with exit code ${exitCode}${exitCode === 99 ? ' (SLO thresholds failed)' : ''}`);
process.exit(exitCode);

function safeGit(cmd: string): string | undefined {
  try {
    return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return undefined;
  }
}
