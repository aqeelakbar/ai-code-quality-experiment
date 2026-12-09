# AI-assisted code quality experiment
Exploratory comparison of four AI-assisted development workflows, using one model and an identical starting application. No composite grades or rankings.

## Status
Protocol v1.4; catalogue baseline passed initial CI smoke checks, not yet frozen. No experimental runs yet.

## Structure
- research/: protocol and metrics
- prompts/: common brief and condition instructions
- context/: engineering and reuse inventory
- starter-app/: React catalogue baseline and deterministic API
- evaluation/: independent evaluation specification

## Getting started
cd starter-app; npm install; npm test; npm run build; npm run preview.
See starter-app/README.md for fixture settings. Do not start the main experiment until dependency lockfile, build, browser checks, independent holdout evaluation, performance budgets and telemetry are verified. Pilot runs are excluded.

## Scope boundary
One catalogue feature set and one distribution chart. The baseline supplies the chart data endpoint but not the visualisation. No further feature expansion before the pilot.

## Experimental design
2x2: explicit upfront context × requested post-build validation. A build only, B build/validate, C context/build/validate, D context/build. Five runs each, 20 total. Context discovery and preparation/reuse cost are measured without adding product features. No composite grades.

Claim verification compares natural completion statements against independent evidence, without confidence scores or extra prompts. See research/confidence-and-claims.md and research/experimental-controls.md.
