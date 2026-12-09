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
