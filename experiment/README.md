# Application pilot preparation
From the clean research repository on the verified Mac:
node experiment/prepare.mjs

This is a preparation command, not a Codex run. It creates a unique private directory outside the repository, exports only tracked starter files, copies the same engineering documentation into the baseline for every condition, generates paired initial prompts and a seeded four-condition schedule, installs starter dependencies with lifecycle scripts disabled, and records file/prompt hashes and environment details. The resulting lockfile is a pilot candidate, not the frozen main lockfile. No raw evidence or run branches are uploaded.

The manifest deliberately says prepared_not_authorised_to_execute. Do not launch feature agents yet: a temporary directory and workspace-write are not sufficient to prevent reads of other runs or the evaluator. Establish a dedicated isolated execution environment (e.g. separately provisioned VM with only the relevant workspace and scoped credentials; no research checkout or host filesystem mount), validate tool/network policy and session-log access, then implement and test the guarded execution stage. Never pass the host's entire credential directory to an untrusted agent or publish private logs. Keep evaluation outside the agent environment.

Pilot budgets, evaluator completion, independent holdouts, snapshot evaluation, checkpoint/resume policy and main-run authorisation remain outstanding. All four conditions must use the same preinstalled baseline and identical documentation access. No extra product features.
