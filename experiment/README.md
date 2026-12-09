# Application pilot preparation
From the clean research repository on the verified Mac:
node experiment/prepare.mjs

This is a preparation command, not a Codex run. It creates a unique private directory outside the repository, exports only tracked starter files, copies the same engineering documentation into the baseline for every condition, generates paired initial prompts and a seeded four-condition schedule, installs starter dependencies with lifecycle scripts disabled, and records file/prompt hashes and environment details. The resulting lockfile is a pilot candidate, not the frozen main lockfile. No raw evidence or run branches are uploaded.

The manifest deliberately says prepared_not_authorised_to_execute. Do not launch feature agents yet: a temporary directory and workspace-write are not sufficient to prevent reads of other runs or the evaluator. Establish a dedicated isolated execution environment (e.g. separately provisioned VM with only the relevant workspace and scoped credentials; no research checkout or host filesystem mount), validate tool/network policy and session-log access, then implement and test the guarded execution stage. Never pass the host's entire credential directory to an untrusted agent or publish private logs. Keep evaluation outside the agent environment.

Pilot budgets, evaluator completion, independent holdouts, snapshot evaluation, checkpoint/resume policy and main-run authorisation remain outstanding. All four conditions must use the same preinstalled baseline and identical documentation access. No extra product features.

## Local isolation diagnostic
Run node experiment/isolation-preflight.mjs from the research repository. This uses one disposable Codex turn to run a synthetic filesystem probe. It does not open the prepared feature package, actual personal files or credentials. It checks whether a normal tool command can read/write a synthetic sibling file and write inside its workspace. Results are based on command events, not the agent's final claim. A denied synthetic probe is NOT proof of full isolation; network policy, alternate tools, credentials, host mounts, other sessions and repeated-run separation remain to be verified. If outside access is observed, do not run application agents on the ordinary host setup. Use a dedicated isolated environment; do not weaken sandboxing. No automatic feature execution or manifest authorisation occurs. Private evidence stays local.

## Isolation diagnostic outcome
The local probe returned outside_access_observed. See [isolation plan](isolation-plan.md) and research/isolation-preflight.json. The existing prepared package is retained but unauthorised. Use a dedicated isolated execution environment and verify its actual boundaries before any feature runs.

## Automated VM preflight
After applying and verifying the distribution Bubblewrap/AppArmor profile on the clean stopped template, run node experiment/vm-preflight.mjs PREPARED_PILOT_DIRECTORY. It preserves the original schedule, creates a new named clone, checks sandbox and network diagnostics, verifies transfer by archive checksum, installs and builds the candidate baseline in Linux, and runs the disposable telemetry pilot. The test consumes two model turns if prior checks pass. Logs stay in the private pilot directory; the clone is stopped and retained. No feature agent starts. The script is newly implemented and requires live verification. Do not treat passing diagnostic probes as exhaustive isolation. See research/vm-environment.md.

## Guarded feature plan (read-only)
Run node experiment/feature-plan.mjs PREPARED_PILOT_DIRECTORY to verify the original allocation, paired prompt hashes, validation hash, baseline inventory and context. This does not launch Codex or Lima. Provisional budgets are 600 s initial and 300 s remediation, subject to pilot calibration. See research/pilot-execution-policy.md. Snapshot transport, phase termination and independent evaluator remain execution gates.
