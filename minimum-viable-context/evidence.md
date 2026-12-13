# Research basis and boundaries

This kit is a practical companion to RQ1 (value of context) and RQ2 (establishing and verifying engineering and experiential quality). Version 0.1, December 2026.

## What the experiment supports

The prevention experiment compared six conditions, five implementations each, on the same synthetic catalogue task. All groups shared a common brief and starter; the baseline was not context-free.

| Condition | Both retry checks passed | Mean implementation seconds | Exploratory engineering concerns |
| --- | ---: | ---: | ---: |
| Common brief/starter | 0/5 | 126.6 | 2 |
| Reusable recovery hook | 5/5 | 128.1 | 1 |
| Engineering guidance | 5/5 | 135.3 | 3 |
| Feature acceptance criteria | 5/5 | 124.3 | 3 |
| Executable feedback | 5/5 | 193.0 | 4 |
| Combined | 5/5 | 172.4 | 0 |

Original public acceptance checks: 528/540 passed; all 270/270 holdout checks passed. A post-hoc isolated replay of all 60 name-sort assertions resolved the 12 original adapter failures without changing application code or expected ordering. Adjudicated public total: 540/540, not a new execution of the whole suite. The sorting replay included positive and negative calibration controls.

The initial curated-context experiment did not establish a general improvement in public acceptance results; its original evaluator results have not received the same sorting adjudication. Avoid pooling those raw results with the later adjudicated results.

## How this informs the kit

- Targeted guidance and acceptance criteria supported the specific recovery outcome; supplying more information alone did not establish better code.
- Reusable behaviour was adopted where supplied. Reuse is a candidate way to retain established knowledge, not a guarantee of maintainability.
- Executable feedback can support correction, but a passing verdict does not establish architectural or experiential quality beyond the check.
- The combined intervention did not improve targeted success further, and had greater observed execution overhead than the hook or criteria alone.
- The evaluator's sorting-label assumption caused apparent failures. Check the verification itself before changing correct code.

## Limits

Small sample, one synthetic domain, one model configuration, overlapping interventions, partial blinding and AI-assisted source screening. The 13 engineering concerns were potential risks, not confirmed defects; missing test source prevented an assessment of test adequacy. No measured long-term maintainability, human review effort, cognitive load, context maintenance cost or optimal human intervention timing. Implementation seconds exclude preparation and later human review. A reusable behavioural hook is not a complete design system.

The context checklist, templates and placement guidance are proposed practices; this complete kit has not been evaluated experimentally. RQ3 and RQ4 remain open.

## Reproducibility

Frozen prevention execution commit: 6dfc224569b6b9087cf5ec575111e818ea51577b. Sorting replay correction commit: 9f8f27e47d50a1f6dd56796b2acff8389272cd63. See experiment/prevention-plan.mjs, experiment/prevention-review.mjs and experiment/prevention-sort-replay.mjs at the corresponding repository revisions. Private run evidence and closure records are retained separately; this kit does not publish private snapshots, logs or credentials.

## Related work and established conventions

- Gloaguen et al., Evaluating AGENTS.md: Are Repository-Level Context Files Helpful for Coding Agents? https://arxiv.org/abs/2602.11988 — context-file effectiveness and inference overhead; not an evaluation of this kit.
- Barr et al., The Oracle Problem in Software Testing: A Survey. https://doi.org/10.1109/TSE.2014.2372785 — limitations of determining correctness through tests.
- W3C WAI, Evaluating Web Accessibility. https://www.w3.org/WAI/test-evaluate/ — tools and knowledgeable human evaluation.
- AGENTS.md, ADRs, Agent Skills and GitHub Spec Kit: links in README.md. Adopt compatible existing conventions rather than creating duplicate systems.
