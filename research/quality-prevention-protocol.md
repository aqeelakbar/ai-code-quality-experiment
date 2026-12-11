# Quality prevention — exploratory protocol v2

Separate from the frozen main and follow-up experiments. No previous evidence is overwritten.

## Question
Which development-environment intervention prevents loss of keyboard focus during product and distribution retry, and what resources does it require?

## Conditions
A: original baseline and common feature brief.
B: A + reusable focus-recovery hook, with a minimal usage example.
C: A + general engineering guidance on disappearing controls and asynchronous state.
D: A + explicit product/distribution retry acceptance outcomes.
E: A + executable development test requests using an external credential-free browser evaluator.
F: A + all four additions.
The same common prompt, original starter, model request, 600-second implementation budget and fresh session apply throughout. No explicit remediation phase. The development checks expose expected behaviour (so E cannot isolate testing from communicating those expectations). The component example also communicates behaviour. Interpret each as an intervention package, not orthogonal causal mechanisms.

## Allocation
Five blocks, each containing every condition once, deterministic hash-based ordering. IDs P-A01 through P-F05. Separate private prevention directory; freeze the plan, prompts, input hashes, intervention bytes, evaluator and checkout before execution. No substitution or rerun of a reserved allocation. Record deadlines and infrastructure errors, stop on unresolved failures. No broad statistical generalisations or pooling with earlier runs.

## Outcomes
Primary: per implementation, both retry scenarios pass the independent focus-continuity and recovery checks. Secondary: each retry separately, preserved search selection and product request count, original public/holdout functional tests, static findings, source reuse review, token and time telemetry. Clear and reflow observations are exploratory only. Distinguish missing measurements from failures. Focus proxy is not accessibility conformance. Use independent evaluator under existing isolation; development tests are not final evidence. Record preparation effort where observed; historical human preparation and maintenance effort unknown, not zero. No composite quality score.

## Process and investment evidence
Distinguish final success from the observed path to success. A recorded failure of the relevant behaviour followed by a code change and a recorded passing check supports observed self-correction. A first observed passing check supports first-observed success, not proof that no earlier defect existed. Where the sequence is absent or ambiguous, classify the path as unknown. Retain ordered command results, file-change events and timestamps from existing telemetry. Do not require extra agent narration or extra testing in conditions A–D; this would alter the intervention. Compare observability separately because conditions E/F expose more behavioural feedback.
Record preparation time prospectively when available, intervention sizes, implementation tokens/time, and observed rework. Preparation and maintenance effort that was not measured remains unknown. Reuse and long-term savings are hypotheses, not measured returns.
Evaluate behaviour independently of component usage or adherence to guidance. Record adoption separately; alternative correct solutions count equally. The focus proxy does not itself establish contextual appropriateness: review the actual focused element and next tab destination, without prescribing a heading or hook.

## Development feedback transport (v2)
The v1 zero-model verification demonstrated that the existing agent sandbox denies listening on loopback (EPERM). Keep the network policy unchanged. In E/F only, a filesystem client requests a snapshot-based browser evaluation; a trusted host broker transports data to a disposable credential-free evaluator and returns allowlisted observations. At most two requests, each waiting up to 240 seconds, within the same 600-second wall-clock implementation budget; evaluator startup and feedback latency count against that budget. No additional model phase. Record actual request duration, snapshot identity and response. A failed or unavailable check is not a product failure. This compares the practical feedback package, including its latency, not browser testing in isolation. Prior calibration can be reused only if evaluator inputs and retained evidence hashes match; the new transport and representative hook integration must pass fresh calibration.

## Gates
Before any model call, verify original input hashes, condition assets, test-tool provisioning and isolation. Calibrate development tests against preserved failing and passing snapshots in a credential-free evaluator. Verify the hook on a representative integration and confirm the tests can run inside the actual restricted agent context. Keep private evaluation fixtures out of agent workspaces. Do not claim a ready-to-run experiment until gates pass.
