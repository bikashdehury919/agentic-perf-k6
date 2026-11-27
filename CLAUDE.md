# agentic-perf-k6 — project rules for Claude Code

Performance-testing framework: **k6 (TypeScript)** tests against **Grafana QuickPizza** (official k6 demo app),
a **deterministic regression gate**, and **Claude as the analyst/author agent** locally and in GitHub Actions.
This repo contains NO application code — the system under test runs from a Docker image.

## Layout
- `docker-compose.yml` local QuickPizza on http://localhost:3333 (`QP_CPUS` limits its CPU).
- `docs/quickpizza-api.md` endpoint reference. Full spec: https://raw.githubusercontent.com/grafana/quickpizza/main/quickpizza-openapi.yaml
- `perf/config/` environments, profiles (workload models), endpoint names, SLO thresholds.
- `perf/lib/` ApiClient (token auth + tags + checks + business_errors), custom metrics, summary writer.
- `perf/flows/` user journeys: `browse.ts` (anonymous) and `rate.ts` (registered user). `perf/tests/` k6 entry points.
- `scripts/` Node/TS tooling: `run-k6.ts`, `compare-baseline.ts` (the gate), `build-agent-context.ts`, `update-baseline.ts`.
- `baselines/<profile>.json` committed reference results. `reports/` run output (git-ignored).

## Commands
- Target: `npm run target:up` · `npm run target:down` · `npm run target:logs` · check `curl -s localhost:3333/ready`
- Validate: `npm run typecheck` and `npm run perf:inspect`
- Run: `npm run perf:smoke` (30 s) · `perf:load` (~4.5 min) · `perf:stress` · `perf:spike` · `perf:soak` (1 h)
- Gate + brief: `npm run perf:compare` then `npm run perf:context`
- Unit tests for gate logic: `npm run test:scripts`

## Non-negotiable rules
1. **The gate decides, you explain.** Never change the PASS/WARN/FAIL verdict in `reports/comparison.json`. Never edit
   baselines or loosen thresholds in `perf/config/slo.ts` to make a run pass unless the user explicitly asks.
2. **Numbers only from artifacts.** Every figure you report must come from `reports/*.json|md`. If something is not
   measured, say "not measured" — do not estimate.
3. **Never load-test the public instance.** `TEST_ENV=public` (quickpizza.grafana.com) is smoke-only and the code
   enforces it. All other profiles run against the local Docker QuickPizza. Ask before `load`, `stress`, `spike`, `soak`.
4. k6 scripts: import local modules **with the `.ts` extension**; every request goes through `ApiClient` with a name
   from `perf/config/endpoints.ts`; new endpoints get a p95 SLO in `perf/config/slo.ts`; data files are loaded with
   `SharedArray` + `open()` in the entry file only.
5. Use the open model (`*-arrival-rate` executors) for load-like profiles; closed model only for smoke.
6. QuickPizza auth header is `Authorization: token <16 chars>`; registered users get their token from
   `POST /api/users/token/login`. Usernames max 32 chars. No secrets in code or reports.

## Skills (slash commands)
- `/perf-run [profile]` — check target, run, gate, analyse.
- `/perf-analyze [ci|local]` — write `reports/ai-analysis.md` from existing artifacts.
- `/perf-new-test <endpoint or journey>` — add a flow + thresholds from the QuickPizza OpenAPI spec and validate it.
