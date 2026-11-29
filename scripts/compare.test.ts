import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compare } from './lib/compare.ts';
import type { Snapshot } from './lib/summary.ts';

const snap = (p95: number, failed = 0.001, thresholdOk = true): Snapshot => ({
  profile: 'smoke',
  environment: 'ci',
  gitSha: 'abcdef1234',
  createdAt: '2026-11-27T00:00:00Z',
  metrics: {
    'http_req_duration{name:GET /api/products}': { type: 'trend', values: { 'p(95)': p95 } },
    http_req_failed: { type: 'rate', values: { rate: failed } },
  },
  thresholds: [{ metric: 'http_req_duration', expression: 'p(95)<500', ok: thresholdOk }],
});

test('WARN when there is no baseline', () => {
  assert.equal(compare(snap(100), undefined, 0).verdict, 'WARN');
});

test('PASS when within tolerance', () => {
  assert.equal(compare(snap(110), snap(100), 0).verdict, 'PASS');
});

test('FAIL on p95 regression beyond tolerance and noise floor', () => {
  const r = compare(snap(160), snap(100), 0);
  assert.equal(r.verdict, 'FAIL');
  assert.equal(r.diffs.find((d) => d.metric.includes('products'))?.status, 'regression');
});

test('noise floor: +50% on a 6 ms endpoint is not a regression', () => {
  assert.equal(compare(snap(9), snap(6), 0).verdict, 'PASS');
});

test('FAIL on error-rate increase', () => {
  assert.equal(compare(snap(100, 0.03), snap(100, 0.001), 0).verdict, 'FAIL');
});

test('FAIL when an SLO threshold failed even without baseline', () => {
  assert.equal(compare(snap(100, 0.001, false), undefined, 99).verdict, 'FAIL');
});

const journey = (p95: number): Snapshot => ({
  ...snap(100),
  metrics: { ...snap(100).metrics, journey_browse_duration: { type: 'trend', values: { 'p(95)': p95 } } },
});

test('journeys use a wider band: +38% (123.6 -> 171 ms) on a shared runner is noise, not a regression', () => {
  assert.equal(compare(journey(171), journey(123.6), 0).verdict, 'PASS');
});

test('journeys still fail on a real slowdown (123.6 -> 899 ms)', () => {
  const r = compare(journey(899.1), journey(123.6), 0);
  assert.equal(r.verdict, 'FAIL');
  assert.equal(r.diffs.find((d) => d.metric === 'journey_browse_duration')?.status, 'regression');
});
