# AI-assisted code quality experiment

Exploratory comparison of three AI-assisted development workflows, using one model and an identical starting application. No composite grades or rankings.

## Status
Protocol v1.1; starter scaffold, not a frozen benchmark. No experimental runs yet.

## Structure
- `research/`: protocol and measurement definitions
- `prompts/`: common brief and condition-specific instructions
- `context/`: initial engineering context
- `starter-app/`: baseline React application
- `evaluation/`: independent evaluation scaffold

## Before running
Install dependencies in starter-app, commit the lockfile, finish and test the baseline components, implement independent holdout tests, calibrate performance budgets, verify actual agent telemetry and freeze the model, prompts and baseline commit. Pilot runs are excluded from the main study.
