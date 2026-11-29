import type { Scenario } from 'k6/options';

export type ProfileName = 'smoke' | 'load' | 'stress' | 'spike' | 'soak';

/**
 * Workload model: two user journeys sharing traffic ~80/20.
 *  - browse: anonymous visitor -> quote, menu data, pizza recommendation
 *  - rate:   registered user  -> login (once per VU), recommendation, view it, rate it, list ratings
 * Load-like profiles use the open model (arrival-rate) so a slow system still receives
 * the planned traffic (avoids coordinated omission).
 */
export function buildScenarios(profile: ProfileName): Record<string, Scenario> {
  switch (profile) {
    case 'smoke':
      return {
        browse: { executor: 'constant-vus', exec: 'browse', vus: 2, duration: '30s', tags: { journey: 'browse' } },
        rate: { executor: 'constant-vus', exec: 'rate', vus: 1, duration: '30s', tags: { journey: 'rate' } },
      };
    case 'load':
      return {
        browse: rampingRate('browse', 20, [
          ['1m', 20],
          ['3m', 20],
          ['30s', 0],
        ]),
        rate: rampingRate('rate', 5, [
          ['1m', 5],
          ['3m', 5],
          ['30s', 0],
        ]),
      };
    case 'stress':
      return {
        browse: rampingRate('browse', 30, [
          ['1m', 30],
          ['2m', 60],
          ['2m', 100],
          ['1m', 0],
        ]),
        rate: rampingRate('rate', 8, [
          ['1m', 8],
          ['2m', 15],
          ['2m', 25],
          ['1m', 0],
        ]),
      };
    case 'spike':
      return {
        browse: rampingRate('browse', 80, [
          ['20s', 10],
          ['10s', 150],
          ['1m', 150],
          ['10s', 10],
          ['30s', 0],
        ]),
        rate: rampingRate('rate', 20, [
          ['20s', 3],
          ['10s', 30],
          ['1m', 30],
          ['10s', 3],
          ['30s', 0],
        ]),
      };
    case 'soak':
      return {
        browse: {
          executor: 'constant-arrival-rate',
          exec: 'browse',
          rate: 15,
          timeUnit: '1s',
          duration: '1h',
          preAllocatedVUs: 20,
          maxVUs: 100,
          tags: { journey: 'browse' },
        },
        rate: {
          executor: 'constant-arrival-rate',
          exec: 'rate',
          rate: 4,
          timeUnit: '1s',
          duration: '1h',
          preAllocatedVUs: 10,
          maxVUs: 40,
          tags: { journey: 'rate' },
        },
      };
    default:
      throw new Error(`Unknown PROFILE "${profile}"`);
  }
}

function rampingRate(exec: string, maxVUsHint: number, stages: [string, number][]): Scenario {
  return {
    executor: 'ramping-arrival-rate',
    exec,
    startRate: 0,
    timeUnit: '1s',
    preAllocatedVUs: Math.max(5, Math.ceil(maxVUsHint / 2)),
    maxVUs: maxVUsHint * 4,
    stages: stages.map(([duration, target]) => ({ duration, target })),
    tags: { journey: exec },
  };
}
