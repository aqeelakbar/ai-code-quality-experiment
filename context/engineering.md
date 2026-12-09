# Engineering context (draft)
React and TypeScript, Vite, plain shared CSS with custom properties (no Tailwind dependency in this baseline). Prefer reuse to duplication; justify new dependencies. Keep data logic separate from rendering. Avoid unnecessary state and effects. Use semantic HTML, labelled controls, keyboard interaction and meaningful dynamic announcements.

## Architecture
src/api.ts is the data boundary. src/data.mjs generates deterministic data; do not replace the API or fixture. src/ui.tsx contains shared primitives. src/utils.ts contains normalise, pageSlice, formatPrice. src/styles.css contains shared tokens and component styles.

## Reuse inventory
Button (actions), Input (search), Select (filters and sort), Badge (status), Card (sections), Status (result updates/loading), EmptyState (zero results), ErrorState (retry), Table (catalogue), Dialog (if modal interaction needed). Use existing utilities for normalisation, pagination and currency formatting. Record justified deviations, not merely count imports. Reuse opportunities depend on the final frozen brief.

## Accessibility
Use native interactive elements with visible focus; meaningful names; logical keyboard order; announce changed result counts; preserve focus on filter changes; if using a modal restore focus on close. Use reflow and reduced-motion support. Target applicable WCAG 2.2 AA checks; do not claim full conformance from automation.

## API
GET /api/products returns {products}; fixture size and delay controlled by URL query, fail=1 returns 503. Preserve the overview, about dialog and error recovery. Do not modify fixture to improve benchmark results.

## Distribution
fetchDistribution in src/api.ts returns category-level active/archived counts for the entire catalogue. The chart uses its own request and failure controls; see starter-app/README.md. Reuse Card, Status and ErrorState where appropriate. Keep catalogue filters separate from the chart's scope. Existing primitives provide no chart component; a new visualisation is legitimate. Consider dependency cost and accessible exact values; choose an implementation appropriate to the requirement.
