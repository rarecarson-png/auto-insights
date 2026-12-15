# StudyPilot 3.0 — reproducibility guide

**Author:** Carson Davis · Kean University · December 2026

## Evidence boundaries

The project is a deterministic constraint-aware scheduler with an agent-labelled revision loop and a logistic selector. The agents are explicit algorithms sharing a JavaScript engine, not independently hosted LLMs. The evaluation is **synthetic**. A complete plan means the software allocated all requested minutes by deadline without a hard constraint violation, not that a student completed the work or improved grades.

## Source map

| Required item | Location |
| --- | --- |
| Browser application | `public/index.html`, `public/app.js`, `public/style.css` |
| Scheduling engine, specialized strategies, audit, stopping logic | `public/engine.mjs` |
| Dependency-free HTTP server and route | `server.js`, `api/plan.js` |
| Training generator, label definition, logistic fit | `train.mjs` with `trainingPair` and `predict` in `public/engine.mjs` |
| Resulting trained selector weights | `public/model.mjs` |
| Midterm baseline implementation | `midterm.mjs` |
| Benchmark, HTTP tests, input tests, revision tests | `test.js` |
| Retained test outcomes and per-case data | `evidence/results.json` |
| Training, browser, deployment observations | `evidence/training.txt`, `evidence/browser.txt`, `evidence/vercel.json` |
| Paper PDF and editable source | `paper/StudyPilot.pdf`, `paper/StudyPilot.tex`, figure PNGs |
| Fixture and published benchmark | `public/demo.json`, `public/benchmark.json` |

## Reproduce on a clean machine

Install Node.js **22 or later** and npm; no network access is required to install dependencies. From `StudyPilot/`:

```bash
npm ci
node train.mjs
npm test
npm start
```

Open `http://localhost:3000`. The original PDF can be recompiled from `paper/` with an IEEEtran-capable LaTeX installation, for example `pdflatex StudyPilot.tex` twice. The lockfile describes an intentionally dependency-free Node application. No secrets, paid API, model service or database are required.

`node train.mjs` rewrites the model weights in `public/model.mjs`; if preserving the submitted copy, save it before training and compare it after. The trainer uses seed **780** and generates **1,800** weeks; it retains **1,094** non-tied examples, of which **275** prefer Recovery. The classifier only orders attempts; all proposed plans still pass through constraint validation. It is not a claim of held-out predictive accuracy.

`npm test` regenerates `evidence/results.json`, replacing the retained copy. Before running, back it up or use a fresh clone. The test uses seed **332** and 30 paired synthetic cases: ten ordinary, ten fragmented and ten overloaded. Each paired case feeds both the preserved midterm baseline and revised planner, measuring *unscheduled minutes* and *all-minutes-placed by deadline*. `test.js` also exercises malformed inputs, valid/invalid edits, revision cap, protected intervals, and HTTP error responses.

## Agent loop and termination

The Intake stage derives free windows from daily availability and blocked commitments. Planner proposes a schedule; Reviewer checks deadlines, overlaps, work remaining, protected time, breaks, daily caps and other constraints. If incomplete, a learned probability can prioritize Deadline or Recovery specialization; Energy is another rule-based option. The best candidate is retained. The loop ends on completion, no usable windows, exhausted strategies or the configured revision cap (0–3). Export is disallowed when the selected plan has remaining work or hard errors. Search stopping without success does not prove no feasible schedule exists.

## Failure and recovery

`evidence/results.json` records five rejected conflicting edits (`Protected time`), five valid edits, and the test checks. The HTTP checks expect 200 for valid JSON and 400 for missing or malformed input. `evidence/browser.txt` reports an API-outage simulation and browser-local fallback **after the page is loaded**. An uncached site cannot open without a network connection; local fallback is not a complete offline-first deployment.

## Published benchmark result

| Scenario | Baseline complete | Revised complete | Baseline unscheduled | Revised unscheduled |
|---|---:|---:|---:|---:|
| Ordinary (10) | 2 | 10 | 925 | 0 |
| Fragmented (10) | 0 | 9 | 5,820 | 30 |
| Overloaded (10) | 0 | 0 | 6,535 | 5,535 |
| **Total (30)** | **2** | **19** | **13,280** | **5,565** |

The total requested work was **23,535 minutes**. The improvement combines chunk sizing, order and iterative review; no independent causal contribution is established for the model alone. No observations of actual learning or field usage are claimed.

## Review and personal-data handling

The demo contains fabricated tasks. Local settings and backups can contain personal labels and schedules and should not be posted publicly. The API receives numerical features and numbered labels in ordinary planning, but timestamps can still expose routines. Re-import a new calendar export after changes and remove old events manually. The app does not continuously sync or deliver server-side push reminders.

## AI involvement

Carson Davis specified the task, original project and constraints and is responsible for presentation/review. ChatGPT/Codex assisted with architecture, code, testing, analysis, deployment and documentation. All performance claims above are limited to the submitted synthetic fixtures and existing evidence.

## Local verification performed on December 15, 2026

On Node 22.16.0, `npm install --package-lock-only --offline` succeeded. `npm test` passed **22 checks** and reproduced 19/30 versus 2/30 complete weeks, as well as 5,565 versus 13,280 unscheduled minutes. `node train.mjs` reproduced 1,800 training samples, 1,094 non-tied labels and 275 Recovery wins. Logs are retained next to the submitted archive as `test-run-latest.txt` and `training-run-latest.txt`. These local tests apply to the submitted dependency-free handler, **not automatically to a previously deployed build**; verify deployment provenance separately.

The original Express implementation is preserved in `StudyPilot_Original_Source.zip` in the top-level submission package. The dependency-free handler is a compatibility and testability revision.
