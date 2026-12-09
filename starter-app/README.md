# Starter application
Run npm install, npm run dev. For a production benchmark use npm run build then npm run preview. The Vite middleware supplies a deterministic local JSON API in both modes. This is a benchmark fixture, not a production backend.

Open /?size=1000&delay=300 for the standard dataset. Supported sizes: 100, 1000, 10000. Supported delays: 0, 300, 1000 ms. Add fail=1 for a recoverable HTTP 503. Retry removes this flag. Responses are not cached.

Existing behaviour: summary, first-ten preview, about dialog, loading/error/retry. Do not regress these. Search, filter, sort, pagination and result-specific states are the experimental task, not implemented here.

Run npm test for fixture checks. The independent evaluator must live outside the agent's workspace. Build/browser checks and lockfile remain to be verified before freezing.

## Distribution fixture
GET /api/distribution returns {distribution:[{category,active,archived}, ...]}. The same deterministic products underpin both endpoints. The page query parameters chartDelay (0, 300, 1000, 3000; default 1000 ms) and chartFail=1 (HTTP 503) are mapped by fetchDistribution to the endpoint's delay and fail parameters. The size parameter applies to both endpoints. The baseline does not call this endpoint or render a chart; that is part of the experimental task. Product loading and failure controls are unchanged.
