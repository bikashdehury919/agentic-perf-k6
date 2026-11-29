import type { Snapshot } from './summary.ts';

export type Verdict = 'PASS' | 'WARN' | 'FAIL';

export interface CompareOptions {
  /** % increase in p95 that counts as a regression */
  tolerancePct: number;
  /** ignore latency changes smaller than this (noise floor), ms */
  minAbsDeltaMs: number;
  /** absolute increase in error rate that counts as a regression (0.005 = 0.5pp) */
  maxErrorRateDelta: number;
}

export interface MetricDiff {
  metric: string;
  stat: string;
  baseline?: number;
  current?: number;
  deltaPct?: number;
  status: 'regression' | 'improvement' | 'ok' | 'new' | 'missing';
}

export interface Comparison {
  verdict: Verdict;
  reasons: string[];
  hasBaseline: boolean;
  thresholdsFailed: string[];
  diffs: MetricDiff[];
  options: CompareOptions;
}

export const DEFAULT_OPTIONS: CompareOptions = { tolerancePct: 20, minAbsDeltaMs: 10, maxErrorRateDelta: 0.005 };

/**
 * Journeys add up several requests plus client overhead, so on shared CI runners they swing far more
 * than a single request. They get a wider band; each request inside them is still gated at the normal band.
 */
export const JOURNEY_BAND = { tolerancePct: 50, minAbsDeltaMs: 50 };

function bandFor(metric: string, opts: CompareOptions): CompareOptions {
  if (!metric.startsWith('journey_')) return opts;
  return {
    ...opts,
    tolerancePct: Math.max(opts.tolerancePct, JOURNEY_BAND.tolerancePct),
    minAbsDeltaMs: Math.max(opts.minAbsDeltaMs, JOURNEY_BAND.minAbsDeltaMs),
  };
}

/** Deterministic regression gate. The AI agent explains this result; it never overrides it. */
export function compare(current: Snapshot, baseline: Snapshot | undefined, k6ExitCode: number, opts: CompareOptions = DEFAULT_OPTIONS): Comparison {
  const reasons: string[] = [];
  const thresholdsFailed = current.thresholds.filter((t) => !t.ok).map((t) => `${t.metric}: ${t.expression}`);
  if (thresholdsFailed.length) reasons.push(`${thresholdsFailed.length} SLO threshold(s) failed`);
  if (k6ExitCode !== 0 && !thresholdsFailed.length) reasons.push(`k6 exited with code ${k6ExitCode} (script error or abort)`);

  const diffs: MetricDiff[] = [];
  if (baseline) {
    const names = new Set([...Object.keys(current.metrics), ...Object.keys(baseline.metrics)]);
    for (const metric of [...names].sort()) {
      const cur = current.metrics[metric];
      const base = baseline.metrics[metric];
      const type = (cur ?? base)!.type;
      if (type === 'trend') {
        diffs.push(diffTrend(metric, 'p(95)', base?.values['p(95)'], cur?.values['p(95)'], bandFor(metric, opts)));
      } else if (type === 'rate' && (metric.startsWith('http_req_failed') || metric.startsWith('business_errors'))) {
        diffs.push(diffErrorRate(metric, base?.values.rate, cur?.values.rate, opts, 'higher-is-worse'));
      } else if (type === 'rate' && metric.startsWith('checks')) {
        diffs.push(diffErrorRate(metric, base?.values.rate, cur?.values.rate, opts, 'lower-is-worse'));
      } else if (metric === 'http_reqs') {
        diffs.push(info(metric, 'rate', base?.values.rate, cur?.values.rate));
      }
    }
    const regressions = diffs.filter((d) => d.status === 'regression');
    if (regressions.length) reasons.push(`${regressions.length} metric(s) regressed vs baseline (${baseline.gitSha.slice(0, 7)})`);
  } else {
    reasons.push('No baseline for this profile yet - run `npm run baseline:update` on main and commit it');
  }

  const failing = thresholdsFailed.length > 0 || k6ExitCode !== 0 || diffs.some((d) => d.status === 'regression');
  const verdict: Verdict = failing ? 'FAIL' : baseline ? 'PASS' : 'WARN';
  if (verdict === 'PASS') reasons.push('All SLOs met and no regression beyond tolerance');
  return { verdict, reasons, hasBaseline: Boolean(baseline), thresholdsFailed, diffs, options: opts };
}

function pct(base: number, cur: number): number {
  return base === 0 ? (cur === 0 ? 0 : 100) : ((cur - base) / base) * 100;
}

function diffTrend(metric: string, stat: string, base: number | undefined, cur: number | undefined, o: CompareOptions): MetricDiff {
  if (base === undefined) return { metric, stat, current: cur, status: 'new' };
  if (cur === undefined) return { metric, stat, baseline: base, status: 'missing' };
  const deltaPct = pct(base, cur);
  const absDelta = cur - base;
  let status: MetricDiff['status'] = 'ok';
  if (deltaPct > o.tolerancePct && absDelta > o.minAbsDeltaMs) status = 'regression';
  else if (deltaPct < -o.tolerancePct && -absDelta > o.minAbsDeltaMs) status = 'improvement';
  return { metric, stat, baseline: base, current: cur, deltaPct, status };
}

function diffErrorRate(metric: string, base: number | undefined, cur: number | undefined, o: CompareOptions, dir: 'higher-is-worse' | 'lower-is-worse'): MetricDiff {
  if (base === undefined) return { metric, stat: 'rate', current: cur, status: 'new' };
  if (cur === undefined) return { metric, stat: 'rate', baseline: base, status: 'missing' };
  const worse = dir === 'higher-is-worse' ? cur - base : base - cur;
  const status: MetricDiff['status'] = worse > o.maxErrorRateDelta ? 'regression' : worse < -o.maxErrorRateDelta ? 'improvement' : 'ok';
  return { metric, stat: 'rate', baseline: base, current: cur, deltaPct: pct(base, cur), status };
}

function info(metric: string, stat: string, base?: number, cur?: number): MetricDiff {
  return { metric, stat, baseline: base, current: cur, deltaPct: base !== undefined && cur !== undefined ? pct(base, cur) : undefined, status: 'ok' };
}
