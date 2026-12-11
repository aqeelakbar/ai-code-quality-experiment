# Quality prevention — exploratory protocol v1

Separate from the frozen main and follow-up experiments. No previous evidence is overwritten.

## Question
Which development-environment intervention prevents loss of keyboard focus during product and distribution retry, and what resources does it require?

## Conditions
A: original baseline and common feature brief.
B: A + reusable focus-recovery hook, with a minimal usage example.
C: A + general engineering guidance on disappearing controls and asynchronous state.
D: A + explicit product/distribution retry acceptance outcomes.
E: A + executable development browser checks.
F: A + all four additions.
The same common prompt, original starter, model request, 600-second implementation budget and fresh session apply throughout. No explicit remediation phase. The development checks expose expected behaviour (so E cannot isolate testing from communicating those expectations). The component example also communicates behaviour. Interpret each as an intervention package, not orthogonal causal mechanisms.

## Allocation
Five blocks, each containing every condition once, deterministic hash-based ordering. IDs P-A01 through P-F05. Separate private prevention directory; freeze the plan, prompts, input hashes, intervention bytes, evaluator and checkout before execution. No substitution or rerun of a reserved allocation. Record deadlines and infrastructure errors, stop on unresolved failures. No broad statistical generalisations or pooling with earlier runs.

## Outcomes
Primary: per implementation, both retry scenarios pass the independent focus-continuity and recovery checks. Secondary: each retry separately, preserved search selection and product request count, original public/holdout functional tests, static findings, source reuse review, token and time telemetry. Clear and reflow observations are exploratory only. Distinguish missing measurements from failures. Focus proxy is not accessibility conformance. Use independent evaluator under existing isolation; development tests are not final evidence. Record preparation effort where observed; historical human preparation and maintenance effort unknown, not zero. No composite quality score.

## Gates
Before any model call, verify original input hashes, condition assets, test-tool provisioning and isolation. Calibrate development tests against preserved failing and passing snapshots in a credential-free evaluator. Verify the hook on a representative integration and confirm the tests can run inside the actual restricted agent context. Keep private evaluation fixtures out of agent workspaces. Do not claim a ready-to-run experiment until gates pass.
