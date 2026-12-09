# Independent evaluation — not implemented yet
Keep holdout tests outside the agent workspace. Planned tools: TypeScript, ESLint, Knip, jscpd, Stylelint/PostCSS, Playwright, axe-core, Lighthouse, browser coverage and Git diff. Use immutable snapshots and emit JSON reports. Manual reviews should be blinded and evidence-backed. No grading. Do not launch main runs until these checks and telemetry have been piloted.

## Distribution checks (planned)
Compare displayed counts to deterministic fixture values; verify full-catalogue scope after filter changes; check common zero-based scale, non-colour labels and accessible exact counts. Measure catalogue usable time and chart visible time independently. Under chartDelay=3000 or chartFail=1, verify products remain usable. Retry chart and inspect network requests and product state; test product failure with chart success. Record duplicate requests and endpoint waterfall. Include chart bundle impact in existing bundle metrics. No composite score.
