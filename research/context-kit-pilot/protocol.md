# Context kit feasibility pilot — protocol v0.1

Status: proposed, not authorised for execution. This is a bounded practical follow-up to RQ1/RQ2, not a reopening of their completed experiments.

## Question
Can existing kits help coding agents discover, apply and retain equivalent project knowledge across two fresh sessions? Can we recommend an existing solution without maintaining a competing kit?

## Design
Four conditions (A common documentation; B Repo Ready Starter; C Agent Context Kit; D Minimum Viable Context), two randomised blocks, two sequential tasks per trajectory, maximum 16 implementation sessions. Use a common verified starter, model, reasoning effort, 600-second budget per session, dependency cache and independent evaluator. Record actual model/CLI versions and environment. No pooling with earlier experiments. Each trajectory gets an isolated workspace; session 2 uses a fresh agent thread and the captured session-1 state, including durable documentation and a controlled local Git history, not conversation memory.

This compares practical adapted workflows, not isolated causal effects of file structure. Equivalent task requirements and factual project knowledge must be supplied to all arms. Generic workflow guidance may differ; inventory it. Do not copy the research findings or worked solution into D. Do not supply the recovery hook only to D. The baseline receives the same facts in a simple document, and permission to retain validated knowledge between tasks. Do not force any arm to record spurious history.

## Sources
See pins.json. Preserve upstream licences and notices; identify adaptations. No remote installation scripts, CI, hooks, external integrations or third-party executable scripts. Review full selected skill files and all referenced resources before installation. If native skill discovery cannot be verified under the existing tool restrictions, use the reviewed Markdown workflow explicitly and label C adapted, not a full native-kit evaluation. Apply the same network and privilege boundaries in every arm. Do not change the original runner or its policy to make one arm work.

## Tasks
See tasks.md. Session 1 uses the exact original common brief plus the same explicit retry requirements for all arms. Session 2 uses the same feature brief for all arms. Do not disclose session 2 before session 1 is captured. Before session 2, persist the same verified handover facts in all arms, using each arm's normal location. Keep generated handover claims distinct from independently verified facts. Record who made updates and their cost. No agent repairs between sessions. If session 1 cannot build or a prerequisite is missing, record session 2 blocked, not failed. Do not substitute a different implementation.

## Measurements
Per trajectory and session: completion, build, existing public/holdout checks (corrected sort matcher in a separate evaluator copy), both retry scenarios, new task checks, source indicators, tokens (cached/uncached input, output), wall time, documentation bytes/files changed, observed reads and references (not proof of comprehension), factual retention and unsupported assertions. Preserve raw evidence and hashes. Review source blind to condition where practical; recognise distinctive files and the lack of independent human review. Human setup and maintenance time must be measured by a human, otherwise unknown. Do not infer cognitive load or cost from tokens.

## Gates
1. Inspect selected upstream assets, licences, skill references and adaptation diffs; resolve scope/paths and actual agent compatibility.
2. Materialise equivalent packets from a verified common starter; review a fact-to-path inventory and exact prompts. Confirm no task-2 leakage, no private evaluator inputs and no unrelated example instructions.
3. Validate isolated two-session capture/restore, local Git history, fresh thread identity, identical agent limits and evidence accounting. Preserve original experimental directories.
4. Implement and calibrate task-2 browser evaluator with positive and targeted negative controls (wrong category, reset status/search, chart refetch, keyboard focus loss, wrong counts). Verify existing sort correction and retry checks. Do not interpret adapter mismatch as product failure.
5. Freeze source, packets, prompts, schedule, evaluator, policy and gate results by SHA-256. Explicitly authorise pilot only after all gates pass.

## Stopping
Stop on boundary or evaluator failure; retain logs and fix infrastructure separately before restarting. No extra implementation retries or replacements for product failures. Maximum 16 sessions, including failed attempts. Do not enlarge sample automatically. If comparable outcomes and manageable workflow effort are observed, prefer existing tools based on suitability; if evidence is inconclusive, report it. No statistical ranking from two repetitions. Any larger study needs separate justification. No publication of private run evidence.
