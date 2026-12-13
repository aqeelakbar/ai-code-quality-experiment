# Common tasks — proposed freeze candidate

## Session 1
Use the original private prompts/A.txt unchanged as the base brief. Append the following for every condition:

For product and distribution retry, keyboard activation must preserve visible, enabled, contextually relevant focus during loading and after recovery rather than focus falling to the document body. Tab must continue navigation. Product retry restores catalogue data; distribution retry restores the chart while preserving the product selection and avoiding another product request. Use existing primitives where appropriate. Preserve fixture and API contracts.

Use the applicable project guidance and supporting context. Record actual checks and unresolved gaps. Retain useful decisions using the available documentation conventions; do not invent history.

## Session 2 (release only after session 1)
Add category selection to the existing distribution chart. Selecting a category narrows the product results by setting the existing category filter. The chart remains a full-catalogue view.

Acceptance:
- Each of the four categories is selectable with keyboard and pointer; its accessible name identifies the category, and its selected state is perceivable without colour alone.
- Selecting a category updates the existing filter, preserves search, status and sort, and resets pagination to page 1. Results and count match the independent fixture oracle.
- Changing the existing category filter synchronises chart selection. Clearing the category via the existing filter returns the chart to no selection. Existing Clear filters retains its established semantics; do not prescribe sort reset beyond the original brief.
- Chart bars/counts remain full catalogue values; category selection does not trigger a product or distribution network request after initial loading.
- Keyboard activation leaves focus on a meaningful persistent target and subsequent navigation remains usable. Preserve both original retry behaviours.
- Existing functionality, fixture/API boundaries and dependency policy remain intact.

No chart library requirement, specific DOM markup or forced focus target. Verify actual rendered counts and selection state, not just endpoint values. If chart selection or table controls cannot be located unambiguously, record not assessed and adjudicate without altering application source.

## Handover
Capture the implementation and documentation before starting session 2. Record verified facts, unresolved gaps and actual decisions; distinguish observations from agent claims. All arms get the same verified factual handover format/content rules, adapted to their context locations. Do not tell the second agent the earlier score or private tests.
