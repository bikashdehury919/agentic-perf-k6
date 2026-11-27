import type { ProfileName } from './profiles.ts';

export type EnvName = 'local' | 'ci' | 'public';

export interface EnvironmentConfig {
  name: EnvName;
  baseUrl: string;
  /** min/max think time in seconds between user actions */
  thinkTime: [number, number];
  /** profiles allowed against this environment */
  allowedProfiles: ProfileName[];
  /** latency SLO multiplier (internet round-trip for the public instance) */
  sloMultiplier: number;
}

const ALL: ProfileName[] = ['smoke', 'load', 'stress', 'spike', 'soak'];

const ENVIRONMENTS: Record<EnvName, Omit<EnvironmentConfig, 'name'>> = {
  local: { baseUrl: 'http://localhost:3333', thinkTime: [0.5, 1.5], allowedProfiles: ALL, sloMultiplier: 1 },
  ci: { baseUrl: 'http://localhost:3333', thinkTime: [0.2, 0.8], allowedProfiles: ALL, sloMultiplier: 1 },
  // Grafana's shared demo: only small-scale tests are acceptable there.
  public: { baseUrl: 'https://quickpizza.grafana.com', thinkTime: [1, 2], allowedProfiles: ['smoke'], sloMultiplier: 3 },
};

export function getEnvironment(): EnvironmentConfig {
  const name = (__ENV.TEST_ENV ?? 'local') as EnvName;
  const cfg = ENVIRONMENTS[name];
  if (!cfg) {
    throw new Error(`Unknown TEST_ENV "${name}". Use one of: ${Object.keys(ENVIRONMENTS).join(', ')}`);
  }
  return { name, ...cfg, baseUrl: (__ENV.BASE_URL ?? cfg.baseUrl).replace(/\/$/, '') };
}
