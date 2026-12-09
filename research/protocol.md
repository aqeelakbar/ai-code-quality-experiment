# Protocol v1.4 — draft for pilot

## Question
How does the way we work with AI affect delivery time, token consumption, code quality, reuse, accessibility and runtime performance?

## Conditions
A: common brief only. B: identical initial prompt to A; explicit validation/remediation requested only after initial snapshot. C: common brief plus curated context upfront; identical validation/remediation instruction to B after initial snapshot. D: identical initial prompt to C, no requested validation. All agents have access to identical repository documentation and may voluntarily run checks. Do not reveal future remediation assignment during implementation. Independent evaluation never feeds findings back into the agent.

This is a 2x2 factorial design: explicit upfront context yes/no × requested post-build validation yes/no. A vs D and B vs C estimate context differences; A vs B and D vs C estimate validation differences. For each quantitative outcome with meaningful comparable units, report descriptive interaction (C-D)-(B-A) and raw cell results, with direction and missingness. Pool A/B and C/D initial snapshots for exploratory context contrasts only if initial prompts, settings and procedures are identical. No universal or confirmatory claims from five runs per cell.

## Design
Five independent runs per condition; five randomised blocks with one run per condition per block; sequential execution; fresh sessions and worktrees from one frozen commit; one fixed model, agent, settings, tool permissions, package lock, hardware and browser. Use identical synthetic data and API delays. Predefine wall-clock/token budgets and stopping rules after pilot, before main runs. Retain every run, including failures. Snapshot at first agent completion and after requested remediation. A and D final snapshots equal their initial snapshots. B and C receive the same validation prompt only after the initial snapshot. Record spontaneous checks separately. Do not treat browser repetitions as independent implementations.

## Hypotheses
Upfront context may improve initial correctness, reuse, accessibility and performance, and reduce duplication, rework, time and total token consumption. Requested validation may improve final correctness; its effect may differ depending on upfront context. Results may contradict any hypothesis.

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

## Context discovery and cost
Keep all repository information available to all four conditions. The curated upfront packet is fixed before main runs; do not modify its contents between C and D. Retain exact prompt text, context hash, bytes and actual provider usage where observable. Measure human preparation/review time separately from agent execution, shared baseline documentation creation separately from incremental packet curation, and record historical unknown preparation costs as unknown rather than retrospectively inventing timing.

Capture observed file-read actions, distinct files inspected, repeated reads, component/utility/documentation reads and time to first observed edit where supported by agent events. These are behavioural proxies, not proof of model attention or understanding. Record event completeness and distinguish unknown from zero. Inspect shell commands with a documented coding rubric; opaque commands are unclassified. Preserve raw events; avoid treating command count as file count or wall time as pure reasoning time. Report initial phase separately from remediation.

Report incremental context packet creation time and monetary cost (only if evidenced), context delivery overhead, total execution tokens/time per run and acceptance outcomes. Show one-off preparation separately and optional amortisation scenarios over N equivalent tasks: prep/N + per-task execution; compare A/D and B/C at equivalent acceptance criteria. Break-even N = prep/(without-context time - with-context time) only if positive savings and comparable outcomes; round up for whole tasks. Include maintenance cost sensitivity; do not claim observed longitudinal ROI from this single task. Actual billing and estimated costs must be labelled separately. No additional feature or change-request experiment.

## Claim verification and confound controls
Preserve naturally occurring completion messages at every phase; do not request numerical confidence or an additional self-assessment. Compare atomic claims with independent snapshot evidence, separate omission from contradiction, and trace self-reported issues and fixes. Use research/confidence-and-claims.md and the evidence templates. Follow research/experimental-controls.md for blocking, caching, model/configuration drift, compaction, isolation, comparable completeness and limitations. Record observable facts; missing telemetry remains unknown. No new condition, grading or feature scope.
