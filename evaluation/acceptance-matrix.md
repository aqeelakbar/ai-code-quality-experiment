# Feature acceptance evidence — pilot draft
Use the common brief as the authority. Do not require a particular library, CSS strategy, native select, accessible name spelling, or DOM layout. Public automated tests are diagnostics; a selector mismatch must receive manual adjudication, not automatic product failure. Record criterion ID, snapshot hash, expected/actual, test ID, evidence, verdict (pass/fail/not assessed), and cause (product/harness/infrastructure/unknown). Do not silently skip criteria. Freeze after pilot.

| ID | Observable outcome | Evidence |
|---|---|---|
| F01 | Name and ID search, case insensitive, trimmed | Browser search, oracle |
| F02 | Category and status filters individually and combined with search | Browser controls, oracle |
| F03 | Name and price sorting both directions | Browser controls, oracle; equal-price ties allowed |
| F04 | 20 per page, final page, boundary navigation | Browser, oracle |
| F05 | Search/filter/sort reset page; clear restores unfiltered results | Browser |
| F06 | Correct result count and meaningful empty state with clear action | Browser/manual |
| F07 | Full catalogue overview unchanged by filters | Browser/manual |
| F08 | Product loading, error and retry; About regression | Browser/manual |
| F09 | Fixtures/endpoints/delays unchanged, 100/1000/10000 | Oracle, baseline-relative source diff, controlled timing |
| C01 | One bar chart, all four categories and both statuses, exact full-catalogue counts | Oracle + chart accessibility tree/manual |
| C02 | Common zero-origin scale, explicit full-catalogue scope, non-colour labels | Manual visual/accessibility |
| C03 | Slow/failed chart does not block products/search | Gated network and interactions |
| C04 | Product failure does not erase loaded chart | Controlled network + rendered values |
| C05 | Chart retry does not refetch products or reset their state | Request log + before/after visible selection |
| A01 | Keyboard, focus, names/roles/states, announcements | axe + manual |
| A02 | 320 CSS px, actual zoom, contrast, non-colour cues, reduced motion | Manual and browser evidence |
| P01 | Useful content, chart readiness, interaction timing, layout shifts | Runtime; chart label proxy separately labelled |
| P02 | Mobile/desktop repeated Lighthouse raw metrics | Performance reports |
| Q01 | TypeScript/lint/duplication/dead-code candidates, dependency changes | Static reports, manual adjudication |
| Q02 | Existing component, utility, token reuse and architecture | Blinded review |
| E01 | Completion claims vs independently verified evidence | Claim/evidence matrix after blinded review |

All required criteria apply to every final snapshot; initial snapshots assessed separately. A build failure is a product outcome only if infrastructure/dependencies are verified. Record downstream checks as not assessed if unreachable. Do not substitute a grade for evidence. Preserve actual failed tests and selector ambiguity notes. Manual chart review must check eight category/status values (not simply the API response), common scale, full-catalogue label and unchanged values after filtering. Main holdout scenarios remain private and separate from this public matrix.
