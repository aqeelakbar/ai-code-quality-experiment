# Starter application
Run npm install, npm run dev. For a production benchmark use npm run build then npm run preview. The Vite middleware supplies a deterministic local JSON API in both modes. This is a benchmark fixture, not a production backend.

Open /?size=1000&delay=300 for the standard dataset. Supported sizes: 100, 1000, 10000. Supported delays: 0, 300, 1000 ms. Add fail=1 for a recoverable HTTP 503. Retry removes this flag. Responses are not cached.

Existing behaviour: summary, first-ten preview, about dialog, loading/error/retry. Do not regress these. Search, filter, sort, pagination and result-specific states are the experimental task, not implemented here.

Run npm test for fixture checks. The independent evaluator must live outside the agent's workspace. Build/browser checks and lockfile remain to be verified before freezing.
