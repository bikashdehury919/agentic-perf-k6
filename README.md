# agentic-perf-k6: performance testing with an AI analyst you can try yourself

[![Performance PR gate](https://github.com/bikashdehury919/agentic-perf-k6/actions/workflows/perf-pr.yml/badge.svg)](https://github.com/bikashdehury919/agentic-perf-k6/actions/workflows/perf-pr.yml)
[![Nightly load](https://github.com/bikashdehury919/agentic-perf-k6/actions/workflows/perf-nightly.yml/badge.svg)](https://github.com/bikashdehury919/agentic-perf-k6/actions/workflows/perf-nightly.yml)

This repository holds three things that belong together:

1. **Performance tests** for [QuickPizza](https://github.com/grafana/quickpizza), a small pizza-recommendation web app made by Grafana Labs for practising load tests. The tests are written with [k6](https://k6.io) in TypeScript. This repository contains **no application code**: QuickPizza runs from its public Docker image.
2. **A regression gate** that compares every test run with a saved reference run and decides, with fixed rules, whether the system got slower or less reliable.
3. **An AI analyst**: [Claude Code](https://docs.claude.com/en/docs/claude-code/overview) reads the results, explains *why* something got slower, and suggests what to do next, on your laptop and in GitHub Actions.

The goal is simple: **find out that a change makes the system slow before your users do, and understand why in minutes, not days.**

---

## What is performance testing? (one minute, no jargon)

A functional test asks: *does the lift go to floor 5 when I press 5?*
A performance test asks: *does it still get there quickly at 8:55 on a Monday, when 40 people want to go up at once, and does it break down?*

| Question | Performance testing answers it by... |
|---|---|
| How fast is the system for one user? | Measuring response times while a few virtual users click through the app |
| How fast is it at our busiest hour? | Simulating that traffic, a **load test** |
| Where does it break? | Increasing traffic until errors appear, a **stress test** |
| Does it survive a sudden rush? | Jumping from quiet to very busy in seconds, a **spike test** |
| Does it stay healthy for hours? | Running steady traffic for a long time, a **soak test** |
| Did my change make it slower? | Comparing today's run with a saved reference run, the **regression gate** |

The virtual users are not people and not browsers. They are lightweight programs that call the app's API exactly as the website would, thousands of times per minute if needed.

---

## Who should read what

| You are... | Start with | Time |
|---|---|---|
| A **manager** or product owner | [What is performance testing](#what-is-performance-testing-one-minute-no-jargon), [Testing strategy](#3-testing-strategy), [What is tested today](#4-what-is-tested-today), [How the pipeline protects main](#7-the-cicd-pipeline) | 10 min |
| A **tester** new to performance | [Try it in 5 minutes](#1-try-it-in-5-minutes), [The application](#2-the-application-under-test-in-2-minutes), [Run the tests yourself](#5-run-the-tests-yourself), [The regression gate](#6-the-regression-gate) | 30 min |
| A **developer or automation engineer** | [Framework architecture](#8-framework-architecture), [Write a new test](#9-write-a-new-test), [AI-assisted testing](#10-ai-assisted-testing-with-claude-code) | 45 min |

---

## Contents

1. [Try it in 5 minutes](#1-try-it-in-5-minutes)
2. [The application under test in 2 minutes](#2-the-application-under-test-in-2-minutes)
3. [Testing strategy](#3-testing-strategy)
4. [What is tested today](#4-what-is-tested-today)
5. [Run the tests yourself](#5-run-the-tests-yourself)
6. [The regression gate](#6-the-regression-gate)
7. [The CI/CD pipeline](#7-the-cicd-pipeline)
8. [Framework architecture](#8-framework-architecture)
9. [Write a new test](#9-write-a-new-test)
10. [AI-assisted testing with Claude Code](#10-ai-assisted-testing-with-claude-code)
11. [Configuration and secrets](#11-configuration-and-secrets)
12. [Troubleshooting](#12-troubleshooting)
13. [Reference](#13-reference)
14. [Known limits](#14-known-limits)

---

## 1. Try it in 5 minutes

### What you need

| Tool | Version | Check with | Install on macOS |
|---|---|---|---|
| [Node.js](https://nodejs.org) | 22 or newer (`.nvmrc` pins 26) | `node -v` | `brew install node` |
| [k6](https://grafana.com/docs/k6/latest/set-up/install-k6/) | 1.0 or newer | `k6 version` | `brew install k6` |
| [Docker Desktop](https://www.docker.com/products/docker-desktop/) | any recent version, running | `docker info` | `brew install --cask docker` |
| [Git](https://git-scm.com) | any recent version | `git --version` | `brew install git` |

### Run your first performance test

```bash
git clone https://github.com/bikashdehury919/agentic-perf-k6.git
cd agentic-perf-k6
npm ci
npm run target:up          # starts QuickPizza on http://localhost:3333
npm run perf:smoke         # 30 seconds, 3 virtual users
open reports/k6-dashboard.html
```

Open **http://localhost:3333** to see the app itself, and `reports/k6-dashboard.html` to see what the test measured: requests per second, response times, errors, and how they changed during the run.

**No Docker?** Run the same smoke test against Grafana's public copy of QuickPizza:

```bash
TEST_ENV=public npm run perf:smoke
```

Only the small smoke test is allowed there. Grafana offers that instance for small-scale tests, and the framework refuses anything heavier (see [policies](#policies)).

When you are done: `npm run target:down`.

---

## 2. The application under test in 2 minutes

### The business flow

```mermaid
flowchart LR
  A["Visitor opens the site<br/>(quote of the day)"] --> B["Loads the pizza builder<br/>(doughs, tools, ingredients)"]
  B --> C["Asks for a recommendation<br/>(with preferences)"]
  C --> D["Registers and signs in"]
  D --> E["Views the pizza"]
  E --> F["Rates it 1 to 5 stars"]
  F --> G["Sees their ratings"]
```

QuickPizza recommends a random pizza that matches your preferences: maximum calories per slice, vegetarian or not, ingredients or tools to avoid, and the number of toppings. Signed-in users can rate pizzas.

### Where it runs

| Where | Address | Used by this repository for |
|---|---|---|
| Your machine (Docker) | http://localhost:3333 | Every test type (`TEST_ENV=local`) |
| GitHub Actions runner (Docker) | http://localhost:3333 | The pull request gate and nightly runs (`TEST_ENV=ci`) |
| Grafana's public demo | https://quickpizza.grafana.com | **Smoke only** (`TEST_ENV=public`) |

**Why this makes a good test target:** a real REST API with anonymous and signed-in users, reads and writes, token authentication and data that grows over time. It is safe to put under heavy load because you run your own copy, and it needs no application code in this repository.

---

## 3. Testing strategy

### The goal

Every change to the tests, the workload or the target is measured the same way and compared with a known-good reference **before** it reaches `main`. Heavier and longer tests run at night, so they never slow developers down.

### Five principles

1. **The gate decides; the AI explains.** Pass or fail comes from fixed rules and numbers. Claude explains the result and suggests fixes, but it can never change the verdict, and the pipeline still works when the AI is unavailable.
2. **Targets are written down as code.** Every response-time target (an **SLO**, service level objective) lives in `perf/config/slo.ts` and is reviewed in pull requests like any other change.
3. **Compare with yesterday, not with a guess.** A test can pass its targets and still be three times slower than before. The [regression gate](#6-the-regression-gate) catches that.
4. **Load is offered, not negotiated.** Load tests send a fixed number of journeys per second whether the app is fast or slow, like customers who keep arriving at a shop. Otherwise a slow system would quietly receive less traffic and look better than it is.
5. **Never load-test someone else's system.** Heavy tests only run against our own Docker copy of QuickPizza.

### The test types

| ID | Type | Traffic (browse / rate journeys) | Duration | Blocks a merge? | When |
|---|---|---|---|---|---|
| PT-01 | **Smoke** | 2 + 1 virtual users | 30 s | **Yes** | Every pull request; locally any time |
| PT-02 | **Load** | up to 20 + 5 journeys per second, held for 3 minutes | ≈ 4.5 min | No: report and issue | Every weekday night |
| PT-03 | **Stress** | 30 → 60 → 100 + 8 → 15 → 25 journeys per second | ≈ 6 min | No | On request |
| PT-04 | **Spike** | from 10 to 150 + 3 to 30 journeys per second in 10 s | ≈ 2 min 10 s | No | On request |
| PT-05 | **Soak** | 15 + 4 journeys per second, steady | 1 hour | No | On request |

A **smoke test** is like starting a car before a long trip: engine, lights, brakes. It is quick enough to run on every change. A **load test** is the trip itself at rush hour.

### Policies

- **The public demo gets smoke only.** Running `load`, `stress`, `spike` or `soak` with `TEST_ENV=public` stops before a single request is sent.
- **Every virtual user creates its own account** with a unique name, so parallel users never collide.
- **Think time is not response time.** Virtual users pause between steps like real people, but those pauses are subtracted from the journey timings.
- **Baselines come from CI hardware.** A laptop and a GitHub runner have different CPUs, so the reference run is recorded on the machine that judges you.
- **Baselines change only through a pull request**, and the tool refuses to save a run that broke its own targets.

### Where results live

| Where | What you see | Best for |
|---|---|---|
| The pull request page | A green or red **k6 smoke** check and one comment with the gate table and the AI analysis | Developers: can I merge? |
| The run's summary page in GitHub Actions | The gate table and the AI analysis | Everyone: what happened? |
| The run's artifacts | The interactive HTML dashboard, full results as JSON, JUnit file, the app's log | Engineers: why? |
| GitHub Issues with the label `performance` | One issue per failing nightly profile, updated on each new failure | The team: what needs attention? |

---

## 4. What is tested today

### User journeys

| ID | Journey | Steps | Share of traffic |
|---|---|---|---|
| UJ-01 | **Browse** as an anonymous visitor | Quote of the day → doughs, tools and ingredients → pizza recommendation | about 80% |
| UJ-02 | **Rate** as a registered user | (once per virtual user: register and sign in) → recommendation → view the pizza → rate it → list my ratings | about 20% |

### Checks on every request

Speed alone is not enough: a fast wrong answer is still wrong. Every response is checked, and every failed check counts as a **business error**.

| ID | Request | Expected status | Content check |
|---|---|---|---|
| FC-01 | `GET /api/quotes` | 200 | contains a list of quotes |
| FC-02 | `GET /api/doughs` | 200 | contains a list of doughs |
| FC-03 | `GET /api/tools` | 200 | contains a list of tools |
| FC-04 | `GET /api/ingredients/{type}` | 200 | contains a list of ingredients |
| FC-05 | `POST /api/pizza` | 200 | returns a pizza with a numeric id |
| FC-06 | `GET /api/pizza/{id}` | 200 | returns the same pizza id |
| FC-07 | `POST /api/users` | 201 | account created |
| FC-08 | `POST /api/users/token/login` | 200 | returns a token |
| FC-09 | `POST /api/ratings` | 201 | rating belongs to the right pizza |
| FC-10 | `GET /api/ratings` | 200 | contains a list of ratings |
| FC-11 | `GET /ready` (before the test) | 200 | otherwise the test stops before any load |

### Targets (SLOs)

If any target is missed, k6 ends with exit code 99 and the run is marked as failed. Stress tests get 3 times more room, spike tests 4 times, and the public demo 3 times (requests travel over the internet).

| ID | What | Target for smoke, load, soak |
|---|---|---|
| SLO-01 | Failed requests | under 1% |
| SLO-02 | All requests: 95% / 99% answered within | 500 ms / 1200 ms |
| SLO-03 | Checks passed | over 99% |
| SLO-04 | Business errors | under 1% |
| SLO-05 | Whole journey, excluding pauses (95%) | under 1000 ms for browse and for rate |
| SLO-06 | Per request (95%) | quotes, doughs, tools, ingredients, pizza by id: 200 ms · recommendation: 400 ms · ratings: 300 ms · register, login: 500 ms |
| SLO-07 | Emergency stop (not for smoke) | stop the test if more than 10% of requests fail after 30 s |

**"95% within 200 ms"** (written p95) means: out of 100 requests, at least 95 got an answer within 200 milliseconds. It is a better measure than the average, because averages hide the slow requests that real users feel.

### Self-checks of the framework

| ID | Check | Command | What it proves |
|---|---|---|---|
| ST-01 | Type check | `npm run typecheck` | The test code and tools compile |
| ST-02 | Script inspection | `npm run perf:inspect` | k6 can read the test and its workload |
| ST-03 | Gate unit tests (6) | `npm run test:scripts` | The pass/fail logic works: no baseline gives WARN, small changes pass, real slowdowns and error increases fail |
| ST-04 | Target readiness | `npm run target:up` | QuickPizza answers before any load starts |
| ST-05 | Environment guard | built into the test | Heavy tests cannot run against the public demo |
| ST-06 | Baseline guard | `npm run baseline:update` | A failed run cannot become the new reference |

---

## 5. Run the tests yourself

QuickPizza must be running first: `npm run target:up`.

| Command | What runs | Time |
|---|---|---|
| `npm run perf:smoke` | Smoke test | 30 s |
| `npm run perf:load` | Load test | ≈ 4.5 min |
| `npm run perf:stress` | Stress test | ≈ 6 min |
| `npm run perf:spike` | Spike test | ≈ 2 min 10 s |
| `caffeinate -i npm run perf:soak` | Soak test (`caffeinate` keeps a Mac awake) | 1 hour |
| `TEST_ENV=public npm run perf:smoke` | Smoke against quickpizza.grafana.com | 30 s |
| `npm run perf:compare` | Compare the last run with its baseline | seconds |
| `npm run perf:context` | Prepare the short summary the AI reads | seconds |

### Watch it and read the results

| While or after a run | What you get |
|---|---|
| http://127.0.0.1:5665 (during a local run) | A live dashboard that updates every few seconds |
| `open reports/k6-dashboard.html` | The same dashboard saved as one HTML file |
| `reports/comparison.md` | The gate's verdict and a table: baseline versus now, per request type |
| `reports/ai-analysis.md` | Claude's explanation, if you ran `/perf-analyze` |

**How to read the dashboard:** look first at **errors** (should be zero), then at **p95 response time** per request (should be under its target), then at **requests per second** (should match the planned load). If errors and response times climb together as traffic rises, you have found the system's limit.

### Exit codes

| Code | Meaning |
|---|---|
| `0` | All targets met |
| `99` | At least one target missed. This is a test result, not a crash |
| `107` | The test stopped before load, for example the app was not ready or a heavy profile was aimed at the public demo |

---

## 6. The regression gate

A target such as "under 400 ms" catches big problems. It does not catch a change that makes a request go from 40 ms to 120 ms: still under target, but three times slower. The gate compares every run with a saved **baseline**, a reference run from a known-good version, like comparing this year's blood test with last year's.

```mermaid
flowchart LR
  RUN["Today's run<br/>reports/summary.json"] --> CMP{"Compare per request type"}
  BASE["Baseline<br/>baselines/smoke.json"] --> CMP
  CMP -->|"targets met, no real change"| PASS["PASS"]
  CMP -->|"no baseline yet"| WARN["WARN: does not block"]
  CMP -->|"target missed or real slowdown"| FAIL["FAIL: blocks the merge"]
```

| ID | Rule | Default |
|---|---|---|
| RG-01 | A request type is **slower** when its p95 grew by more than 20% **and** by more than 10 ms | `PERF_REGRESSION_TOLERANCE=20` |
| RG-02 | **More errors**: failed requests or business errors up by more than 0.5 percentage points | 0.5 pp |
| RG-03 | **Fewer passing checks**: down by more than 0.5 percentage points | 0.5 pp |
| RG-04 | Any target missed, or the test crashed | always FAIL |
| RG-05 | No baseline for this test type yet | WARN |
| RG-06 | Throughput changes and improvements | reported, never block |

The 10 ms rule matters: going from 4 ms to 6 ms is +50%, but nobody feels 2 ms. Without it, the gate would cry wolf.

### Try it: make the app slower and watch the gate react

```bash
npm run perf:smoke && npm run baseline:update     # save today as the reference
npm run target:down
QP_CPUS=0.1 npm run target:up                     # same app, 10% of one CPU
npm run perf:smoke ; npm run perf:compare         # expect FAIL and a list of slower requests
npm run target:down && npm run target:up          # back to normal
```

`QP_CPUS` limits how much CPU the QuickPizza container may use: a realistic "someone reduced the server size to save money" change. If the slowdown is too small on your machine, try `QP_CPUS=0.05`.

---

## 7. The CI/CD pipeline

Every pull request that changes the tests, the workload, the target or the AI setup runs the **Performance · PR gate** workflow:

```mermaid
flowchart LR
  PR["Pull request"] --> CHK["Type check + gate unit tests"]
  CHK --> UP["Start QuickPizza in Docker"]
  UP --> K6["k6 smoke test"]
  K6 --> GATE["Regression gate: PASS, WARN or FAIL"]
  GATE --> AI["Claude explains the result"]
  AI --> COM["One comment on the pull request + artifacts"]
  COM --> ENF{"Verdict FAIL?"}
  ENF -->|yes| RED["Check fails: merge blocked"]
  ENF -->|no| GREEN["Check passes"]
```

| Step | What it does |
|---|---|
| Checks | Installs, type-checks the tests and runs the 6 gate unit tests. Fails fast, before any load |
| Start QuickPizza | The same `npm run target:up` you use locally |
| k6 smoke | Runs the test. A missed target does not stop the workflow yet, so the gate and the AI can still report |
| Gate and brief | Compares with the baseline and writes a short, facts-only summary for the AI |
| Claude analysis | Reads the summary and writes the explanation. If Claude is unavailable, this step is skipped and nothing else changes |
| Pull request comment | One comment, updated in place on every push: gate table plus AI analysis |
| Enforce gate | The only step that decides: it fails the check when the verdict is FAIL |

**Run it by hand:** Actions → Performance · PR gate + AI analysis → Run workflow. You can choose the test type and a CPU limit, for example `0.1`, to see a regression without opening a pull request.

**Nightly:** the **Performance · nightly load + triage** workflow runs the load test at 02:17 UTC, Monday to Friday. If the verdict is not PASS, Claude triages the result. On FAIL, it opens a GitHub issue labelled `performance`, or adds a comment to the open one.

**On demand:** comment `@claude` on an issue or pull request, for example *"@claude /perf-new-test add GET /api/names to the browse journey"*. Claude writes the test, checks it, and opens a pull request that goes through the same gate.

**Reading a failed run:** open the pull request comment first (gate table + AI analysis). For more detail, download the run's artifacts and open `k6-dashboard.html`. If the app itself misbehaved, read `target.log`.

---

## 8. Framework architecture

### How a test is built

```mermaid
flowchart TB
  TEST["perf/tests/quickpizza.test.ts<br/>one entry point for every test type"] --> CFG["perf/config<br/>environments · workload profiles · SLOs · request names"]
  TEST --> FLOW["perf/flows<br/>browse.ts · rate.ts (user journeys)"]
  FLOW --> CLIENT["perf/lib/client.ts<br/>sends requests, checks answers, counts business errors"]
  CLIENT --> APP["QuickPizza API"]
  TEST --> SUM["perf/lib/summary.ts<br/>writes JSON + JUnit results"]
  SUM --> GATE["scripts/<br/>gate · baseline · AI brief"]
```

A journey reads like the user's steps, because the client hides the technical detail:

```typescript
group('browse: get recommendation', () => {
  const res = client.post(EP.recommend, '/api/pizza', pick(restrictions), {
    validate: (r) => typeof r.json('pizza.id') === 'number',
  });
  if (res.status === 200) pizzasRecommended.add(1);
});
```

There is no address, token or test type in the journey. The environment gives the address, the client adds the token and the checks, and the profile decides how many users run it.

### Folder structure

```
agentic-perf-k6/
  docker-compose.yml            QuickPizza on :3333 (QP_CPUS limits its CPU)
  CLAUDE.md                     Rules Claude Code follows in this repository
  .claude/settings.json         What Claude may do without asking, must ask for, or may never do
  .claude/agents/               Two AI specialists: perf-analyst (read-only), perf-script-author
  .claude/skills/               Repeatable AI workflows: perf-run, perf-analyze, perf-new-test
  .github/workflows/            perf-pr.yml, perf-nightly.yml, claude.yml
  docs/quickpizza-api.md        The API endpoints the tests use
  perf/
    config/environments.ts      local, ci, public: address, pauses, allowed test types
    config/profiles.ts          smoke, load, stress, spike, soak workloads
    config/slo.ts               Targets per request type and per journey
    config/endpoints.ts         Stable names for each request type
    lib/                        API client, custom metrics, results writer, helpers
    flows/                      browse.ts and rate.ts journeys
    data/restrictions.json      Pizza preferences the virtual users choose from
    tests/quickpizza.test.ts    The k6 entry point
  scripts/
    run-k6.ts                   Runs k6 the same way locally and in CI
    compare-baseline.ts         The regression gate
    update-baseline.ts          Saves a run as the new reference
    build-agent-context.ts      Short, facts-only summary for the AI
    wait-for-target.ts          Waits until QuickPizza is ready
    lib/, compare.test.ts       Gate logic and its unit tests
  baselines/                    Reference runs, one per test type (committed)
  reports/                      Results of the last run (not committed)
```

### Key design choices

| Choice | Why |
|---|---|
| One entry test, test type chosen by `PROFILE` | Smoke and soak run the same journeys; only the load changes |
| Every request tagged with a stable name (`GET /api/pizza/:id`) | Requests with different ids are measured together, and each type gets its own target |
| Arrival-rate workloads for load tests | The planned traffic arrives even when the app is slow, so slowness is not hidden |
| Checks on every response + a business-error rate | Fast but wrong answers are caught |
| Pauses excluded from journey timings | Journey targets measure the system, not the simulated user's reading time |
| Gate written as plain, unit-tested TypeScript | The part that blocks merges is predictable and has no AI in it |
| A short brief for the AI instead of raw results | Cheaper, faster, and less chance of invented numbers |
| TypeScript run natively by k6 | No build step; `npm run typecheck` catches mistakes before a run |

---

## 9. Write a new test

Example: add `GET /api/names` to the browse journey.

1. **Name the request** in `perf/config/endpoints.ts`:
   ```typescript
   names: 'GET /api/names',
   ```
2. **Give it a target** in `perf/config/slo.ts`, and write down why:
   ```typescript
   [EP.names]: 200, // simple list read, same class as quotes
   ```
3. **Add the step** to `perf/flows/browse.ts`, always through the client and with a content check:
   ```typescript
   client.get(EP.names, '/api/names', { validate: (r) => Array.isArray(r.json('names')) });
   ```
4. **Check it compiles and runs:**
   ```bash
   npm run typecheck && npm run perf:inspect
   npm run perf:smoke        # the new check must pass
   ```
5. **Open a pull request.** The gate runs, the new request shows as `new` in the table, and a person reviews. The baseline is refreshed after the merge.

The full rule list is in [`CLAUDE.md`](CLAUDE.md). The short version: every request goes through the client with a name from `endpoints.ts`, every new request gets a target, local imports end in `.ts`, and targets are never loosened just to make a run pass.

Prefer to let AI do it? See [`/perf-new-test`](#10-ai-assisted-testing-with-claude-code).

---

## 10. AI-assisted testing with Claude Code

Claude Code works in this repository under the rules in `CLAUDE.md`, with repeatable workflows called **skills** and two specialist **subagents**.

| Skill | What Claude does | Guardrail |
|---|---|---|
| `/perf-run [type]` | Checks k6 and QuickPizza, validates the scripts, runs the test, runs the gate, explains the result | Smoke runs freely; load, stress, spike and soak need your OK |
| `/perf-analyze` | Reads the gate result and the brief, writes `reports/ai-analysis.md`: summary, findings, likely cause, next steps | Every number must come from the results; the verdict cannot be changed |
| `/perf-new-test <request or journey>` | Reads the QuickPizza API description, proposes targets, writes the test, checks it compiles and passes a smoke run | Arrives as a pull request through the same gate; a person reviews |

| Subagent | Role | Tools |
|---|---|---|
| `perf-analyst` | Explains results and links slowdowns to changes | Read-only: it cannot change anything |
| `perf-script-author` | Writes and fixes k6 tests in this repository's style | Can edit, then must type-check, inspect and smoke-test |

**What Claude may do here** (`.claude/settings.json`):

| Always allowed | Asks first | Never |
|---|---|---|
| Type check, inspect, smoke test, gate, start QuickPizza, read the API description | Load, stress, spike and soak tests, stopping QuickPizza, saving a new baseline | Read `.env`, `git push`, delete folders |

**Example prompts** (start `claude` in the repository folder):

> /perf-run smoke

> /perf-analyze local

> /perf-new-test add GET /api/names to the browse journey with a 200 ms target

> Use the perf-analyst subagent: why is POST /api/pizza slower than in the baseline?

**The line we never cross:** AI may run tests, explain results and propose changes. It may not decide that a slow release is acceptable, change the verdict, or loosen a target on its own.

---

## 11. Configuration and secrets

| Where | What | In Git? |
|---|---|---|
| `perf/config/environments.ts` | Addresses and rules per environment (`local`, `ci`, `public`) | Yes (no secrets) |
| `.env.example` | The variables you can set, with explanations | Yes |
| `.env` | Your own local settings | **No** (ignored, and Claude may not read it) |
| GitHub → Settings → Secrets and variables → Actions | `CLAUDE_CODE_OAUTH_TOKEN` (Claude subscription) or `ANTHROPIC_API_KEY` (API credits) | No |

| Variable | Default | What it does |
|---|---|---|
| `TEST_ENV` | `local` | Where to send traffic: `local`, `ci` or `public` |
| `PROFILE` | `smoke` | Test type (normally set by the `npm run perf:*` commands) |
| `BASE_URL` | from the environment | Override the address |
| `PERF_REGRESSION_TOLERANCE` | `20` | How much slower (in %) a request may get before the gate fails it |
| `QP_CPUS` | `2` | CPU limit of the local QuickPizza container |

**Connect Claude to GitHub Actions:** install the [Claude GitHub App](https://github.com/apps/claude) on the repository, then store one secret:

```bash
claude setup-token && gh secret set CLAUDE_CODE_OAUTH_TOKEN     # with a Claude subscription
# or
gh secret set ANTHROPIC_API_KEY                                 # with API credits
```

The workflows in this repository use `CLAUDE_CODE_OAUTH_TOKEN`. To use an API key instead, store `ANTHROPIC_API_KEY` and, in the three workflows, replace `claude_code_oauth_token: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}` with `anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}` (and the `HAS_CLAUDE` check in `perf-pr.yml`). Without a secret, everything still runs except the AI analysis.

---

## 12. Troubleshooting

| Problem | Fix |
|---|---|
| `QuickPizza did not become ready` | Start Docker Desktop (`open -a Docker`), then `npm run target:logs` |
| `Cannot connect to the Docker daemon` | Docker Desktop is not running |
| `no matching manifest for linux/arm64` | Add `platform: linux/amd64` under the `quickpizza` service in `docker-compose.yml` |
| `Port 3333 is already allocated` | Another copy is running: `docker ps`, then `npm run target:down` |
| `k6: command not found` | `brew install k6`, then open a new terminal |
| `too many open files` during load tests | `ulimit -n 10240` in the terminal that runs k6 |
| `Profile "load" is not allowed on "public"` | Working as intended: use `TEST_ENV=local` |
| `Cannot find name 'process'` in VS Code | `npm ci`, then Cmd+Shift+P → *TypeScript: Restart TS Server* |
| Gate always says WARN | No baseline yet: run `npm run baseline:update` after a good run, or record one in CI |
| Gate fails in CI but not locally | Different hardware: record baselines from CI runs, not from your laptop |
| AI analysis missing in the pull request comment | No Claude secret, or the pull request comes from a fork (GitHub hides secrets from forks). The gate still runs |
| `GoError` mentioning `jslib.k6.io` | A VPN or proxy blocks that site; disconnect the VPN or allow the domain |

---

## 13. Reference

### Commands

| Command | Purpose |
|---|---|
| `npm run target:up` / `target:down` / `target:logs` | Start, stop and inspect local QuickPizza |
| `npm run perf:smoke` · `perf:load` · `perf:stress` · `perf:spike` · `perf:soak` | Run a test type |
| `npm run perf:compare [-- --no-fail]` | The gate; exits 1 on FAIL unless `--no-fail` |
| `npm run perf:context` | Write the AI brief |
| `npm run baseline:update [-- --force]` | Save the last run as the baseline for its test type |
| `npm run typecheck` · `npm run perf:inspect` · `npm run test:scripts` | Self-checks |

### Report files (in `reports/`, not committed)

| File | Contents |
|---|---|
| `k6-dashboard.html` | Interactive dashboard of the run |
| `summary.json` | Every measurement, plus run details (test type, environment, commit) |
| `junit.xml` | Targets as test cases, for CI tools |
| `run-info.json` | Test type, environment, commit, k6 exit code, duration |
| `comparison.json` / `comparison.md` | The gate verdict, reasons and the per-request table |
| `agent-context.md` | The facts-only brief the AI reads |
| `ai-analysis.md` | Claude's explanation (advice only) |
| `target.log` | The last lines of the QuickPizza log (CI only) |

### The API used

See [`docs/quickpizza-api.md`](docs/quickpizza-api.md) for every endpoint, and the official [QuickPizza OpenAPI description](https://raw.githubusercontent.com/grafana/quickpizza/main/quickpizza-openapi.yaml) for the full contract. Anonymous requests send `Authorization: token <any 16 characters>`; signed-in users get their token from `POST /api/users/token/login`.

---

## 14. Known limits

- **GitHub-hosted runners share hardware**, so small differences between runs are normal. The gate's tolerance and noise floor absorb most of this. For serious load numbers, use a dedicated machine close to the system you test.
- **QuickPizza is pulled as `:latest`.** A new version can change response times. Pin a fixed image tag in `docker-compose.yml` and refresh the baselines when you change it.
- **One machine generates the load.** That is enough for QuickPizza on a laptop or a runner; distributed load (k6 Operator, Grafana Cloud k6) is out of scope.
- **Smoke tests are short.** Thirty seconds catches big changes reliably; subtle changes show up in the nightly load test.
- **The AI analysis is advice.** It can be wrong about the cause; the numbers in the gate table are the facts.

---

*QuickPizza is made by [Grafana Labs](https://github.com/grafana/quickpizza). This repository only runs its public Docker image and contains no QuickPizza code.*
