# Worked example: accessible retry recovery

An illustrative feature brief derived from the completed product catalogue experiment. The combined example below is proposed practice, not the exact prompt for any one experimental condition.

## Problem and outcome

A product list and an independently loaded distribution chart can each fail. When a keyboard user activates Retry, the button can disappear while loading. Data may recover successfully while focus is lost to the document body. The user should retain a meaningful position in the experience during recovery.

## Relevant knowledge

- Existing request lifecycle and independent product/chart API boundaries: inspect the project's current request code.
- Existing design-system recovery pattern: where available, use the recovery-focus hook and a persistent section heading. The experiment supplied a hook named useRecoveryFocus; do not assume it exists in other projects.
- Accessibility evaluation guidance: https://www.w3.org/WAI/test-evaluate/

In the experimental repository, the original public requirements and evaluation machinery are under evaluation/; the prevention intervention is defined in experiment/prevention-plan.mjs. These are research assets, not files to copy blindly into production.

## Constraints

Keep product and chart requests independent. Preserve product selection during chart retry. Do not introduce a dependency solely for focus recovery if existing primitives suffice. Keep normal loading/error announcements. Do not dictate the exact focus target if another suitable persistent target better serves the interaction; validate it in context.

## Acceptance and verification

| ID | Expected behaviour | Verification |
| --- | --- | --- |
| R1 | Activating product retry by keyboard restores data and keeps focus on a meaningful persistent target during loading and after recovery | Browser check of requests, focus and recovered content |
| R2 | Chart retry restores chart content, preserves product selection and does not issue another product request | Browser check with controlled first failure |
| R3 | Focus remains visible, and the next keyboard action is sensible in context | Browser observation and manual keyboard review |
| R4 | Existing search, sorting and pagination still work | Existing acceptance and regression checks |
| E1 | Request lifecycle and UI focus responsibilities remain understandable; use existing abstractions where appropriate | Source inspection and relevant unit tests |

Use a known failure fixture and verify that the check distinguishes correct from incorrect behaviour. Check chart numerical correctness separately; a visible chart is only a proxy for recovery. A screen-reader review is still needed before claiming accessibility.

## Unresolved decisions

Which focus target best supports this particular layout? Is moving focus on filter reset appropriate when the initiating control remains available? These require contextual decisions; do not automatically generalise retry behaviour to all interactions.

## Example learning

The study observed data recovery in all 60 retry scenarios, but focus continuity in only 50: the ten failures were in the baseline. All 25 intervention implementations met both targeted retry checks. Where an existing recovery hook was supplied, all ten implementations adopted it (source evidence).

A reasonable next step for a project with recurring recovery interactions is to validate and retain a reusable pattern, document when to use it and add behavioural regression coverage. This is a recommendation, not proof that the whole design system or starter kit has been validated.
