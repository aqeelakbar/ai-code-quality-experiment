# Disposable telemetry pilot — 2026-12-09

Instrumentation test only, excluded from experimental sample. Operator supplied CLI output. Codex CLI 0.175.0, Node 24.21.0, requested gpt-6.2-sol, low reasoning, ChatGPT authentication, local Mac. No personal identifiers or session IDs published.

| Phase | Elapsed s | Raw input | Raw cached input | Raw output | Raw reasoning output | Raw cache write | Saved change |
|---|---:|---:|---:|---:|---:|---:|---|
| Initial | 17.932 | 117256 | 97152 | 369 | 0 | 0 | Yes |
| Remediation | 22.409 | 190417 | 168448 | 1167 | 17 | 0 | No |
| Retry | 16.534 | 292717 | 267776 | 1600 | 17 | 0 | Yes |

All three reported turn.completed and the same thread ID. Total execution wall time 56.875 s excludes operator time. Initial used workspace-write but approval policy was not explicitly set. First resume set approval_policy=never but was read-only; retry explicitly set sandbox_mode=workspace-write and successfully changed the file. This is a configuration failure, not an experimental treatment result. Retry retained. Use explicit sandbox and approval settings in every phase; verify actual configuration and isolation in a clean pilot.

Initial agent spontaneously searched files, read calculator.js, checked instruction locations, edited file and ran four assertions (three subtraction cases and one existing addition regression). Git status failed inside a multi-command shell invocation that returned exit code 0. Retain full command output, not merely exit codes. The failed remediation tested an in-memory candidate with 46 assertions, acknowledged no saved edit. Retry completion claimed 46 assertions against saved file; saved implementation is visible in supplied source but retry test command evidence and independent rerun remain to be inspected. Distinguish claimed delivery from observed artifact.

Usage values increase across resumes, consistent with cumulative accounting, but not conclusive. Do not add reported turns or subtract them as established measurements until local token_count records confirm semantics. Cache write and reasoning fields observed; actual cost and model request counts remain unknown. Session logs and receipts may reveal more, but never publish unredacted logs.

Updated recorder explicitly requests workspace-write and approval never, exports last message and timestamps received JSONL events. These changes have not been executed against live Codex yet. Receipt timestamps are not exact tool action times. Remaining: verify cumulative usage, recorder invocation, actual sandbox and isolated config, lockfiles, budgets, complete evaluator and four feature pilots.

## Verification update
Operator supplied local token_count records with total_token_usage matching each CLI boundary. Each of the three remediation and four retry request increments reconciles to its corresponding cumulative delta; last_usage_includes_reasoning=true. Cumulative semantics confirmed for this pilot/configuration. Total 294317 tokens, not sum of boundaries (603526). Incremental totals 117625, 73959, 102733; see telemetry-pilot-normalized.csv. Initial request count unknown because only tail of local log supplied. Actual monetary cost remains unknown. Do not generalise accounting to other CLI versions without checking.
Retry command log confirms 46 assertions against saved file; operator independently reran same 46 assertions successfully. This rerun is independent execution, not a new holdout test suite. Claim corroborated. Revised recorder and normalization tests still need execution; actual isolation and full feature pilots remain outstanding.

## Automated follow-up
The revised recorder and session-accounting pipeline completed successfully on the operator's Mac. The operator supplied the consolidated output preserved in automated-telemetry-pilot.json. Both phases used consistent requested permissions/settings, session continuity was verified, and 48 independent assertions passed. Total incremental usage 207903 tokens across nine recorded usage increments; execution wall time 31.208658376 seconds. This verifies recorder mechanics on the disposable fixture, not workspace isolation or the application evaluator. Do not compare this run to the earlier manual pilot as a treatment effect; prompts, fixture and number of attempts differ. No private filesystem paths, account details or session identifiers published.
