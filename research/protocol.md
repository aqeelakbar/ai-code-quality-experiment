# Protocol v1.2 — draft for pilot

## Question
How does the way we work with AI affect delivery time, token consumption, code quality, reuse, accessibility and runtime performance?

## Conditions
A: common brief only. B: same brief followed by explicit validation and remediation. C: same brief plus curated context upfront, followed by exactly the same validation and remediation instruction as B. All agents can inspect the same repository and voluntarily run checks. Independent evaluation never feeds findings back into the agent.

## Design
Five independent runs per condition; randomised order; fresh sessions and worktrees from one frozen commit; one fixed model, agent, settings, tool permissions, package lock, hardware and browser. Use identical synthetic data and API delays. Predefine wall-clock/token budgets and stopping rules after pilot, before main runs. Retain every run, including failures. Snapshot at first agent completion and after requested remediation. A's final snapshot is its initial snapshot. Record spontaneous checks separately. Do not treat browser repetitions as independent implementations.

## Hypotheses
Upfront context may improve initial correctness, reuse, accessibility and performance, and reduce duplication, rework, time and total token consumption. Requested validation may improve final correctness. Results may contradict any hypothesis.

## Measurements
See metrics.csv. Record actual provider usage, not estimates; distinguish cached/reasoning token subsets and avoid double counting. Separate human context preparation, agent wall-clock time, tool time and independent evaluation time. Record preparation as a one-off cost and report per-task costs separately. Time to acceptable implementation is observed only at evaluated checkpoints; report not achieved or interval-censored where appropriate. No composite grades.

## Evaluation
Run on immutable copies of snapshots, with production builds, fixed CPU/network settings, cold and warm caches distinguished. Five Lighthouse runs per mobile/desktop profile per final implementation; repeat initial snapshots as feasible with same settings. Capture raw reports and traces. Use scripted interactions to measure useful content and response latency, not claim field INP. Compare baseline-relative bundle growth; coverage is journey-specific, not proof of dead code. Use static checks and blinded code review with file/line evidence. Record justified extensions separately from duplication. Audit applicable WCAG 2.2 AA criteria with axe, keyboard/focus, screen reader, contrast, reflow and zoom checks. Automated results do not establish conformance.

## Acceptance
Successful production build; core functional requirements and regression tests pass; defined keyboard/focus and accessibility checks pass; agreed visual requirements and calibrated performance budgets met. Unknown/not assessed is not pass. Freeze exact criteria before main runs. No weighted scoring or winner ranking.

## Reporting
Per-run raw data, median, min/max, missingness, acceptance rate, paired initial/final changes within runs and descriptive differences across conditions. Qualitative observations backed by excerpts. No universal claims from one task and five runs per condition. Preserve prompts, logs (redact secrets), commits/diffs, timings, token usage, reports and screenshots. Report limitations and negative findings.

## Bounded scope addition
One product distribution bar chart, supplied by an independently delayed and independently failing endpoint. Chart scope is full catalogue, not filtered results. The fixture supplies counts but not the chart UI. The common brief is identical for all conditions. Keep existing dataset and products API; no additional dashboards, chart types, backend services or models. Evaluate chart accuracy, accessibility, added dependencies, request count and independent readiness. Primary Lighthouse scenario uses 1000 products, product delay 300 ms and chart delay 1000 ms. Targeted checks: slow chart (3000 ms), chart failure and retry, product failure with chart success, and scale at 10000 products. No full Cartesian product of scenarios. Record chart readiness and catalogue readiness separately; report missing values on failure. All thresholds and scenarios must be frozen after pilot.
