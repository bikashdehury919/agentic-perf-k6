import type { Threshold } from 'k6/options';
import { EP, type EndpointName } from './endpoints.ts';
import type { ProfileName } from './profiles.ts';

/**
 * SLOs as code. These are the HARD gate: k6 exits with code 99 when one fails.
 * Per-endpoint p95 targets (ms) for a local QuickPizza; heavy profiles and the
 * public (internet) environment get a multiplier.
 */
const ENDPOINT_P95_MS: Record<EndpointName, number> = {
  [EP.quotes]: 200,
  [EP.doughs]: 200,
  [EP.tools]: 200,
  [EP.ingredients]: 200,
  [EP.recommend]: 400,
  [EP.pizzaById]: 200, // primary-key read, same class as the other GETs
  [EP.register]: 500,
  [EP.login]: 500,
  [EP.rate]: 300,
  [EP.listRatings]: 300,
};

const PROFILE_MULTIPLIER: Record<ProfileName, number> = { smoke: 1, load: 1, soak: 1, stress: 3, spike: 4 };

export function buildThresholds(profile: ProfileName, envMultiplier = 1): Record<string, Threshold[]> {
  const m = PROFILE_MULTIPLIER[profile] * envMultiplier;
  const heavy = PROFILE_MULTIPLIER[profile] > 1;
  const thresholds: Record<string, Threshold[]> = {
    http_req_failed: [heavy ? 'rate<0.05' : 'rate<0.01'],
    http_req_duration: [`p(95)<${500 * m}`, `p(99)<${1200 * m}`],
    checks: [heavy ? 'rate>0.95' : 'rate>0.99'],
    business_errors: [heavy ? 'rate<0.05' : 'rate<0.01'],
    // Journey = active time (think time excluded): browse = 5 calls, rate = 4 calls.
    journey_browse_duration: [`p(95)<${1000 * m}`],
    journey_rate_duration: [`p(95)<${1000 * m}`],
  };
  for (const [name, p95] of Object.entries(ENDPOINT_P95_MS)) {
    // Sub-metric thresholds also make these series appear in the summary/baseline.
    thresholds[`http_req_duration{name:${name}}`] = [`p(95)<${p95 * m}`];
  }
  // Abort early on a meltdown so CI does not burn minutes (not for smoke - too short).
  if (profile !== 'smoke') {
    thresholds.http_req_failed.push({ threshold: heavy ? 'rate<0.25' : 'rate<0.10', abortOnFail: true, delayAbortEval: '30s' });
  }
  return thresholds;
}
