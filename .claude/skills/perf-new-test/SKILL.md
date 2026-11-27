---
name: perf-new-test
description: Add a new k6 TypeScript flow or extend an existing one from the QuickPizza OpenAPI spec, add SLO thresholds, and validate it. Use when the user asks to cover a new endpoint or journey with performance tests.
allowed-tools: Read, Grep, Glob, Edit, Write, WebFetch, Bash(npm run typecheck), Bash(npm run perf:inspect), Bash(npm run perf:smoke), Bash(curl -s http://localhost:3333/*)
---

# Author a new performance test

Request: `$ARGUMENTS`

1. Read the API contract: `docs/quickpizza-api.md`; for request/response details fetch
   https://raw.githubusercontent.com/grafana/quickpizza/main/quickpizza-openapi.yaml
2. Read `perf/config/endpoints.ts`, `perf/config/slo.ts`, `perf/config/profiles.ts`, `perf/lib/client.ts` and one
   existing flow in `perf/flows/` to copy the conventions.
3. Propose in 5 lines max: endpoints covered, journey steps, traffic share, p95 SLO per endpoint and why.
   In an interactive session wait for the user's OK; in CI proceed.
4. Implement (delegate to the `perf-script-author` subagent for larger journeys):
   names in `endpoints.ts`, SLOs in `slo.ts`, flow in `perf/flows/`, export in `perf/tests/quickpizza.test.ts`,
   scenario entries in every profile.
5. Validate: `npm run typecheck`, `npm run perf:inspect`, then `npm run perf:smoke` if the target is ready.
   The new checks must pass in smoke. Max 3 fix attempts.
6. Summarise the diff and remind the user that new metrics show as `new` in the gate until the baseline is refreshed.
