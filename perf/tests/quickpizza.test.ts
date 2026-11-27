/**
 * QuickPizza end-to-end workload. One entry point, many profiles:
 *   k6 run -e PROFILE=smoke -e TEST_ENV=local perf/tests/quickpizza.test.ts
 * Prefer the npm scripts (npm run perf:smoke) which also set reporting env vars.
 */
import http from 'k6/http';
import { SharedArray } from 'k6/data';
import type { Options } from 'k6/options';
import { getEnvironment } from '../config/environments.ts';
import { buildScenarios, type ProfileName } from '../config/profiles.ts';
import { buildThresholds } from '../config/slo.ts';
import { browseFlow } from '../flows/browse.ts';
import { rateFlow } from '../flows/rate.ts';
import { buildSummary } from '../lib/summary.ts';

const PROFILE = (__ENV.PROFILE ?? 'smoke') as ProfileName;
const ENV = getEnvironment();

// Guard rail: e.g. only smoke is allowed against the shared public QuickPizza.
if (!ENV.allowedProfiles.includes(PROFILE)) {
  throw new Error(`Profile "${PROFILE}" is not allowed on "${ENV.name}" (allowed: ${ENV.allowedProfiles.join(', ')}). Use TEST_ENV=local.`);
}

// SharedArray: loaded once, shared read-only across VUs. open() is relative to this file.
const restrictions = new SharedArray<object>('restrictions', () => JSON.parse(open('../data/restrictions.json')));

export const options: Options = {
  scenarios: buildScenarios(PROFILE),
  thresholds: buildThresholds(PROFILE, ENV.sloMultiplier),
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
  tags: { profile: PROFILE, env: ENV.name, testid: __ENV.RUN_ID ?? 'local' },
  userAgent: 'agentic-perf-k6/2.0',
};

export function setup(): void {
  const res = http.get(`${ENV.baseUrl}/ready`, { tags: { name: 'setup: ready' } });
  if (res.status !== 200) {
    throw new Error(`Target ${ENV.baseUrl} is not ready (HTTP ${res.status}). Start it with: npm run target:up`);
  }
}

export function browse(): void {
  browseFlow(ENV, restrictions);
}

export function rate(): void {
  rateFlow(ENV, restrictions);
}

export function handleSummary(data: Record<string, unknown>) {
  return buildSummary(data, { profile: PROFILE, environment: ENV.name, baseUrl: ENV.baseUrl });
}
