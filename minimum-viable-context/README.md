# Minimum Viable Context — v0.1

An evidence-informed starter kit for designers and engineers working with coding agents. It is not a new methodology or a validated context-quality framework.

## Start here

1. Read [Adopting the kit](adoption.md). Inventory existing knowledge before creating files.
2. Merge only the necessary instructions from [AGENTS.md template](templates/AGENTS.md) into your project's existing instructions. Do not overwrite them.
3. Use the [feature brief](templates/feature.md) for a real change. A small change may need only a few sentences.
4. Link to existing product knowledge, engineering constraints, reusable patterns and tests. Introduce the [optional decision record](templates/decision.md) only for consequential decisions.
5. Review the result with the [context checklist](checklist.md).

See the [worked retry example](examples/retry-recovery.md) and [research basis](evidence.md).

## Where knowledge belongs

| Knowledge | Preferred home | When to consult |
| --- | --- | --- |
| Essential project-wide rules and navigation | Existing AGENTS.md or equivalent | Start of work |
| User needs and domain constraints | Existing product documentation | Relevant feature |
| Architecture and conventions | Existing engineering documentation | Relevant implementation decision |
| Established interaction behaviour | Design system or reusable code | Before inventing a pattern |
| Intended outcome and acceptance criteria | Feature brief or issue | Before implementation |
| Executable expectations | Existing tests and CI | During and after implementation |
| Significant decision and rationale | Existing decision log or ADR | When choosing or revisiting an approach |

These are responsibilities, not mandatory directories. Do not create empty files or duplicate information merely to match the table.

## What this kit is not

No CLI, dependencies, mandatory process, automated context generator or promise of better code. It does not resolve RQ3 (when, where and how direct human judgement should be applied) or RQ4 (designing for human judgement).

Use existing conventions: [AGENTS.md](https://agents.md/), [Architecture Decision Records](https://adr.github.io/), [Agent Skills](https://agentskills.io/) for recurring specialist workflows, and [GitHub Spec Kit](https://github.com/github/spec-kit) if your team already benefits from structured specification workflows. These resources have not been compared experimentally in this research.
