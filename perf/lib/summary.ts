// k6-summary 0.1.0 from jslib.k6.io, vendored in perf/lib/vendor/ (no download at run time)
import { jUnit, textSummary } from './vendor/k6-summary.js';

export interface RunMeta {
  profile: string;
  environment: string;
  baseUrl: string;
}

/**
 * Writes machine-readable artifacts consumed by the gate scripts and the AI agent:
 *   reports/summary.json  full k6 summary + run metadata
 *   reports/junit.xml     thresholds as JUnit (CI test tab)
 *   stdout                the normal human summary
 */
export function buildSummary(data: Record<string, unknown>, meta: RunMeta): Record<string, string> {
  const dir = __ENV.REPORT_DIR ?? 'reports';
  const enriched = {
    meta: {
      ...meta,
      gitSha: __ENV.GIT_SHA ?? 'local',
      gitRef: __ENV.GIT_REF ?? 'local',
      runId: __ENV.RUN_ID ?? 'local',
      finishedAt: new Date().toISOString(),
    },
    ...data,
  };
  return {
    stdout: textSummary(data, { indent: ' ', enableColors: true }),
    [`${dir}/summary.json`]: JSON.stringify(enriched, null, 2),
    [`${dir}/junit.xml`]: jUnit(data),
  };
}
