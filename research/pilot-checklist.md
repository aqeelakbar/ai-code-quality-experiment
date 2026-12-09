# Pilot readiness checklist
Verified CI smoke run: https://github.com/aqeelakbar/ai-code-quality-experiment/actions/runs/48277160967 (commit dfce30006ab82544f9bb484747e0d8adf159f165).
Before pilot: install exact Codex CLI; select available fixed model and reasoning effort; verify isolated workspaces, no outside repository/holdout access, network disabled for agent tools; prepare identical dependency environment; capture lockfiles and verify npm ci; test raw telemetry with fresh and resumed trivial task; establish incremental/cumulative usage semantics; define phase budgets and snapshot process. Record unavailable cost/model calls as unknown.
Before main runs: complete draft feature tests and independent holdouts; verify chart accuracy, filter/sort/pagination/retry and interaction metrics; calibrate performance and manual accessibility protocol; freeze reuse inventory and acceptance criteria; randomise run order; lock baseline and tool versions. Pilot excluded from main data. No scope additions.

Four pilot conditions A/B/C/D; confirm A/B and C/D prompt identity, delayed validation disclosure, context packet hash, discovery event availability, preparation measurement, and missing-data handling. Main sample is 20 independent runs; 200 final Lighthouse repetitions (5 per profile × 2 profiles × 20). Do not interpret repeated browser runs as independent agent samples.

Pilot additions: confirm completion-message extraction against raw Codex JSONL, missing/partial output handling, claim/evidence mapping and reviewer separation, stable defect matching, cache and compaction visibility, seeded blocked schedule, environment metadata, context packet accuracy, and predefined failure/retry/budget handling. Freeze these before the main experiment. These are controls, not extra tasks for the agent.

Disposable pilot completed initial build, read-only remediation and corrected retry; see telemetry-pilot.md. Still verify token_count accounting and run the revised recorder with identical settings on fresh and resumed disposable turns. Verify actual saved artifact independently. No feature pilot has started.

Update: cumulative accounting verified from local records; 46 saved-file assertions independently rerun successfully. Normalizer and tests added. Revised recorder verification and isolation still pending.

## Automated disposable pilot verification — 2026-12-09
Operator supplied a successful output from disposable-pilot.mjs at commit 02ab2551b3afc66c35d690946909758c896beb38. Both phases completed, resumed the same session, reconciled local cumulative counters to incremental phase totals, preserved snapshots and passed 48 independent assertions. Total 207903 tokens, 31.208658376 seconds of agent execution, nine recorded usage increments. See automated-telemetry-pilot.json. Actual monetary cost remains unknown; model identifier is requested, not independently attested. Isolation is explicitly NOT verified. Raw private logs remain local. This test is excluded from the feature pilots and main sample.
CI for the automated recorder/session accounting commit passed: https://github.com/aqeelakbar/ai-code-quality-experiment/actions/runs/48288787658. Next gates: verify isolation and tool/network boundaries, complete evaluator and holdouts, lock dependencies, establish budgets, then run four feature pilots. Do not start the main experiment.

Application pilot preparation now has a no-model-call command (node experiment/prepare.mjs). It generates a private baseline, pilot lockfile candidate, paired prompts, seeded schedule and hashes. It does not authorise execution or verify isolation. See experiment/README.md.

## Application preparation verified
Operator reported successful preparation from commit 553acd0c628bc72a46f250a87a836b01ec039fb3: dependencies installed, pilot allocation C01/D01/A01/B01, paired prompt hashes match. Preserve the original local manifest and allocation; no model calls or feature execution occurred. CI passed: https://github.com/aqeelakbar/ai-code-quality-experiment/actions/runs/48290518749. Isolation remains false and manifest remains unauthorised. Added a synthetic local isolation diagnostic; not a complete isolation attestation.

## Isolation gate failed
Operator supplied diagnostic output: inside write allowed, outside read allowed, outside write allowed, isolation_verified=false. The synthetic sibling is under macOS temporary storage; do not generalise to the whole host. Recorded in isolation-preflight.json. See experiment/isolation-plan.md. No feature run authorised; original schedule retained.

## VM provisioning verified
Operator confirmed host canary inaccessible, no shared mounts, cloning and file transfer, guest login and model response, Bubblewrap/AppArmor fix on clone and template, and tested DNS restriction. Both instances stopped. See vm-environment.md. Automated fresh clone preflight added; not yet executed. Feature pilots and full evaluator remain outstanding.

## Automated fresh-clone preflight passed — 2026-12-09
Operator reported all nine steps exited zero at afa3006551646411341bd44d5e80d39a4d21f66f. Native Linux dependency installation, baseline unit tests and build, tested DNS/direct-IP restrictions, two-phase telemetry, explicit session continuity and 48 independent assertions passed. 178209 tokens, 32.61865578 seconds agent wall time, nine recorded usage increments; actual cost unknown. See vm-preflight-result.json. Original allocation retained; no feature execution authorised. Remaining: guarded feature runner with private initial/final snapshot export, actual tool boundary checks, budgets, independent evaluator and holdouts. Raw logs and credentials remain private.

## Consolidated runner synthetic dry run passed
Operator reported nine passing unit tests and fourteen expected runner outcomes at a6675980de96157c7c2bfeb75cdfab95b82a15f9. Initial and final synthetic snapshots independently hash-verified; delayed validation marker transferred after initial export; initial copy preserved; deadline exit 124 expected; clone stopped. Zero model calls. See runner-dry-run-result.json. No feature runs authorised. Live recorder integration, timeout evidence preservation, tool policy and isolated evaluator remain outstanding.

## Recorder deadline and evaluator expansion
Added opt-in phase watchdog inside the recorder, streaming stdout/stderr/event receipts and timeout metadata; exit 124 is intentional and usage is unresolved without a complete turn. Synthetic fake CLI test exercises partial file/events on timeout without model calls. Ordinary process groups only; live integration, detached descendants and private evidence export require verification. Added independent fixture oracle, all supported fixture sizes, ID search, initial page size, dialog regression, product failure/chart response and ready-state axe draft checks. Selectors remain provisional. Exact rendered chart counts, all control combinations, retry isolation, manual checks and isolated evaluator remain gates. No feature execution authorised.

## Live integration check implemented
Operator reported 18 unit tests passing at 67837aaa3e6fb766fee2f1e075119754c7bb67fb; CI passed (48299687797). Added disposable live mode to consolidated runner, with delayed prompt delivery, bounded recorder phases, host-side snapshot/evidence export, explicit session continuity and calculator assertions plus accounting. Live verification outstanding; no feature run authorised. Independent evaluator and private holdouts remain separate gates.

## Acceptance coverage expanded
Added public draft acceptance matrix, semantic UI adapters, combined filters/search, four sort modes, pagination, chart retry isolation and small-viewport evidence. These are not yet verified against feature snapshots; manual adjudication and remaining criteria, private holdouts and separate evaluation environment are outstanding. No feature execution authorised.

## Consolidated evaluator baseline smoke implemented
Single runner provisions fresh unauthenticated VM, verifies original trusted baseline, installs evaluator, runs unit/build/static/browser/runtime/Lighthouse smoke, exports raw reports and candidate evaluator lock. Feature mode deliberately disabled pending target/controller isolation and network policy. Live baseline verification outstanding; no feature/main runs authorised.

## Evaluator loader diagnosis
Two baseline smoke attempts encountered Playwright discovery timeout. First had orphaned process and ESLint config error; second reported timeout and skipped performance, no remaining processes detected. Minimal CommonJS discovery and execution passed (449 ms), minimal ESM discovery timed out (15 s), direct Chromium launch passed. Convert test entry points and config to CommonJS without changing assertions or package versions; actual suites require discovery and baseline verification. No feature run authorised.

## Consolidated baseline evaluator passed — 2026-12-09
Operator reported eight successful stages, four unit tests and three browser tests, with runtime and both Lighthouse smoke profiles completed after switching Playwright entry points to CommonJS at 09c8d4c76303f3f92c429eb491557e057905fd05. Both actual suites discovered (3 baseline, 18 feature tests). Reused provisioned credential-free VM after disabling Containerd and recovering startup. Candidate evaluator lock unchanged. See evaluator-baseline-smoke-result.json. Earlier failed attempts retained separately; no feature sample consumed. Successful raw report export/review, automated evaluator template cloning, generated snapshot isolation, actual feature runner, holdouts and calibration remain gates. No feature/main execution authorised.
