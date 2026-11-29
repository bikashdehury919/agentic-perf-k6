import { test } from 'node:test';
import assert from 'node:assert/strict';
import { failedChecks, isTracked, thresholdResults, toSnapshot, type K6Summary } from './lib/summary.ts';

const summary: K6Summary = {
  meta: {
    profile: 'smoke',
    environment: 'ci',
    baseUrl: 'http://localhost:3333',
    gitSha: 'abc1234def',
    gitRef: 'main',
    runId: '1',
    finishedAt: '2026-11-29T10:00:00Z',
  },
  metrics: {
    http_req_duration: { type: 'trend', values: { 'p(95)': 12.3456 }, thresholds: { 'p(95)<500': { ok: true } } },
    'http_req_duration{name:POST /api/pizza}': { type: 'trend', values: { 'p(95)': 20 }, thresholds: { 'p(95)<400': { ok: false } } },
    http_req_failed: { type: 'rate', values: { rate: 0 } },
    vus: { type: 'gauge', values: { value: 3 } },
  },
  root_group: {
    name: '',
    path: '',
    checks: [],
    groups: [
      {
        name: 'browse',
        path: '::browse',
        checks: [
          { name: 'ok check', passes: 10, fails: 0 },
          { name: 'bad check', passes: 8, fails: 2 },
        ],
        groups: [],
      },
    ],
  },
};

test('isTracked keeps tracked metrics and their sub-metrics only', () => {
  assert.equal(isTracked('http_req_duration'), true);
  assert.equal(isTracked('http_req_duration{name:POST /api/pizza}'), true);
  assert.equal(isTracked('vus'), false);
});

test('toSnapshot keeps meta, tracked metrics and rounds values', () => {
  const s = toSnapshot(summary);
  assert.equal(s.profile, 'smoke');
  assert.equal(s.gitSha, 'abc1234def');
  assert.deepEqual(Object.keys(s.metrics).sort(), ['http_req_duration', 'http_req_duration{name:POST /api/pizza}', 'http_req_failed']);
  assert.equal(s.metrics.http_req_duration.values['p(95)'], 12.346);
});

test('thresholdResults lists every threshold with its result', () => {
  const t = thresholdResults(summary);
  assert.equal(t.length, 2);
  assert.deepEqual(
    t.find((x) => !x.ok),
    { metric: 'http_req_duration{name:POST /api/pizza}', expression: 'p(95)<400', ok: false },
  );
});

test('failedChecks finds failing checks in nested groups', () => {
  const f = failedChecks(summary.root_group);
  assert.equal(f.length, 1);
  assert.equal(f[0].name, 'bad check');
  assert.equal(f[0].path, '::browse');
});
