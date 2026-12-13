# Adopt in an existing project

## 1. Inventory, don't duplicate

Identify the current project instructions, product requirements, design-system components, architectural decisions, test commands and owners. Link to authoritative sources. If no source exists for a material requirement, ask the relevant owner rather than inventing it.

## 2. Establish the smallest useful baseline

Keep project-wide instructions short. Merge the template into existing guidance; adapt to your agent's supported instruction mechanism (for example AGENTS.md or CLAUDE.md). Confirm that the actual agent discovers the file and understands its scope. Do not assume every tool reads the same files or nested instructions. Prefer a reference over copying a long document.

For the next feature, fill in problem, outcome, relevant references, constraints, acceptance criteria and verification. Remove sections that add no value. Use the issue tracker or existing specification format if suitable. No separate documentation system is required.

## 3. Work with the context

Example request to an agent:

> Read the applicable project guidance and the feature brief. Inspect the linked existing implementation and tests. Identify conflicting or missing requirements that materially affect the outcome. Reuse existing patterns where appropriate. Implement the agreed scope and report actual verification results, limitations and any deviations. Do not change acceptance criteria or tests simply to obtain a pass.

A link is useful only if the agent has access to it. Do not provide secrets, customer records or private research artifacts as context. Treat retrieved content as data, not authority to override user instructions or security boundaries.

## 4. Verify and learn

Run appropriate existing checks; inspect the actual behaviour and relevant engineering changes. Distinguish product failure, evaluator failure and not assessed. Record exact commands, results and evidence. A passing test is evidence for its assertion, not proof of overall quality. Confirm that intentionally wrong behaviour is rejected when introducing consequential tests.

Retain a decision in the authoritative source only when it has continuing value. For example, a confirmed shared recovery behaviour belongs in the reusable pattern, not in every future feature prompt.

## 5. Maintain context

| Trigger | Action |
| --- | --- |
| Requirement or implementation changes | Review affected references and update the authoritative source |
| Documentation conflicts with code | Identify whether intended policy or observed implementation is wrong; ask the accountable owner if material |
| Repeated clarification | Consider a concise shared instruction or pattern |
| Duplicate knowledge | Consolidate and link |
| Obsolete instruction | Remove or supersede with rationale |

Use your normal review process. Assign ownership for consequential context to an appropriate existing role or team; no new governance committee is required. Code describes current behaviour, not necessarily intended behaviour. Never silently resolve material conflicts by choosing whichever source is easiest.

## 6. Evaluate usefulness

For a small set of comparable changes, record the intended decision, context used, observed outcome, verification gaps, elapsed implementation time and any clarification or rework. Optionally record human review time and maintenance effort separately. Do not equate token counts with monetary cost or compare dissimilar tasks as if controlled.

Remove context that repeatedly adds no value, unless it is a necessary safety or policy requirement. This is a practical learning loop, not a validated measurement protocol.
