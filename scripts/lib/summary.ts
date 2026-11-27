import { existsSync, readFileSync } from 'node:fs';

/** Shape of k6's handleSummary() data (default/legacy format) + our `meta` block. */
export interface K6Metric {
  type: 'trend' | 'rate' | 'counter' | 'gauge';
  contains?: string;
  values: Record<string, number>;
  thresholds?: Record<string, { ok: boolean }>;
}

export interface K6Check {
  name: string;
  passes: number;
  fails: number;
}

export interface K6Group {
  name: string;
  path: string;
  groups: K6Group[];
  checks: K6Check[];
}

export interface K6Summary {
  meta?: { profile: string; environment: string; baseUrl: string; gitSha: string; gitRef: string; runId: string; finishedAt: string };
  metrics: Record<string, K6Metric>;
  root_group?: K6Group;
  state?: { testRunDurationMs?: number };
}

export interface MetricSnapshot {
  type: K6Metric['type'];
  values: Record<string, number>;
}

export interface ThresholdResult {
  metric: string;
  expression: string;
  ok: boolean;
}

export interface Snapshot {
  profile: string;
  environment: string;
  gitSha: string;
  createdAt: string;
  metrics: Record<string, MetricSnapshot>;
  thresholds: ThresholdResult[];
}

/** Metrics that are worth tracking over time (sub-metrics are matched by prefix). */
const TRACKED = [
  'http_req_duration',
  'http_req_failed',
  'http_reqs',
  'checks',
  'business_errors',
  'iterations',
  'pizzas_recommended',
  'ratings_created',
  'journey_browse_duration',
  'journey_rate_duration',
];

export function readJson<T>(path: string): T {
  if (!existsSync(path)) throw new Error(`File not found: ${path}`);
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

export function isTracked(metricName: string): boolean {
  const base = metricName.split('{')[0];
  return TRACKED.includes(base);
}

export function thresholdResults(summary: K6Summary): ThresholdResult[] {
  const out: ThresholdResult[] = [];
  for (const [metric, m] of Object.entries(summary.metrics)) {
    for (const [expression, t] of Object.entries(m.thresholds ?? {})) {
      out.push({ metric, expression, ok: Boolean(t.ok) });
    }
  }
  return out.sort((a, b) => a.metric.localeCompare(b.metric));
}

export function toSnapshot(summary: K6Summary): Snapshot {
  const metrics: Record<string, MetricSnapshot> = {};
  for (const [name, m] of Object.entries(summary.metrics)) {
    if (!isTracked(name)) continue;
    metrics[name] = { type: m.type, values: roundValues(m.values) };
  }
  return {
    profile: summary.meta?.profile ?? 'unknown',
    environment: summary.meta?.environment ?? 'unknown',
    gitSha: summary.meta?.gitSha ?? 'unknown',
    createdAt: summary.meta?.finishedAt ?? new Date().toISOString(),
    metrics,
    thresholds: thresholdResults(summary),
  };
}

export function failedChecks(group: K6Group | undefined, acc: (K6Check & { path: string })[] = []): (K6Check & { path: string })[] {
  if (!group) return acc;
  for (const c of group.checks ?? []) if (c.fails > 0) acc.push({ ...c, path: group.path || '::' });
  for (const g of group.groups ?? []) failedChecks(g, acc);
  return acc;
}

function roundValues(values: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(values).map(([k, v]) => [k, Math.round(v * 1000) / 1000]));
}

export const fmtMs = (v: number | undefined) => (v === undefined ? 'n/a' : `${v.toFixed(1)} ms`);
export const fmtPct = (v: number | undefined) => (v === undefined ? 'n/a' : `${(v * 100).toFixed(2)}%`);
