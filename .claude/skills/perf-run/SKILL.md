---
name: perf-run
description: End-to-end local performance loop - ensure QuickPizza is running, validate scripts, run a k6 profile, apply the baseline gate, build the agent brief and analyse it. Use when the user asks to run or check performance.
allowed-tools: Read, Grep, Glob, Write, Bash(npm run *), Bash(curl -s http://localhost:3333/*), Bash(k6 version), Bash(k6 inspect *)
---

# Run the performance loop

Profile: `$ARGUMENTS` (default `smoke`). Allowed without asking: `smoke`. For `load`, `stress`, `spike`, `soak`
confirm with the user first and state the expected duration (load ~4.5 min, stress ~6 min, spike ~2.5 min, soak 1 h).

1. `k6 version` — if missing, tell the user to run `brew install k6` and stop.
2. `curl -s http://localhost:3333/ready` — if it fails, run `npm run target:up` (Docker must be running; if Docker
   is not running, ask the user to start Docker Desktop and stop).
3. `npm run typecheck` and `npm run perf:inspect`. Fix trivial script errors yourself; otherwise report and stop.
4. `npm run perf:<profile>` — exit code 99 means SLO thresholds failed; that is a result, not an error. Continue.
5. `npm run perf:compare -- --no-fail` then `npm run perf:context`.
6. Run the `/perf-analyze local` skill (or delegate to the `perf-analyst` subagent and write its output to
   `reports/ai-analysis.md` using the perf-analyze template).
7. Reply with: verdict, top 3 findings, path to `reports/k6-dashboard.html`, and whether a baseline exists.
   If verdict is WARN because no baseline exists, suggest `npm run baseline:update` — do not run it unasked.
