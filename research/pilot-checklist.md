# Pilot readiness checklist
Verified CI smoke run: https://github.com/aqeelakbar/ai-code-quality-experiment/actions/runs/48277160967 (commit dfce30006ab82544f9bb484747e0d8adf159f165).
Before pilot: install exact Codex CLI; select available fixed model and reasoning effort; verify isolated workspaces, no outside repository/holdout access, network disabled for agent tools; prepare identical dependency environment; capture lockfiles and verify npm ci; test raw telemetry with fresh and resumed trivial task; establish incremental/cumulative usage semantics; define phase budgets and snapshot process. Record unavailable cost/model calls as unknown.
Before main runs: complete draft feature tests and independent holdouts; verify chart accuracy, filter/sort/pagination/retry and interaction metrics; calibrate performance and manual accessibility protocol; freeze reuse inventory and acceptance criteria; randomise run order; lock baseline and tool versions. Pilot excluded from main data. No scope additions.

Four pilot conditions A/B/C/D; confirm A/B and C/D prompt identity, delayed validation disclosure, context packet hash, discovery event availability, preparation measurement, and missing-data handling. Main sample is 20 independent runs; 200 final Lighthouse repetitions (5 per profile × 2 profiles × 20). Do not interpret repeated browser runs as independent agent samples.

Pilot additions: confirm completion-message extraction against raw Codex JSONL, missing/partial output handling, claim/evidence mapping and reviewer separation, stable defect matching, cache and compaction visibility, seeded blocked schedule, environment metadata, context packet accuracy, and predefined failure/retry/budget handling. Freeze these before the main experiment. These are controls, not extra tasks for the agent.

Disposable pilot completed initial build, read-only remediation and corrected retry; see telemetry-pilot.md. Still verify token_count accounting and run the revised recorder with identical settings on fresh and resumed disposable turns. Verify actual saved artifact independently. No feature pilot has started.

Update: cumulative accounting verified from local records; 46 saved-file assertions independently rerun successfully. Normalizer and tests added. Revised recorder verification and isolation still pending.
