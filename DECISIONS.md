# Marketplace decisions

## One origin

Apache serves the React and TypeScript build and a PHP 8.4 JSON API. A shared origin lets the browser use PHP session cookies. PostgreSQL 17 runs on Neon for the demo. SQLite supports quick local tests. The PHP router returns an HTTP 404 with the React shell for missing pages. A product navigation costs an extra existence query so direct links also carry the correct status.

## Catalog

PHP filters and sorts the twelve games by their cheapest offer, title or relevance. Ranking happens in memory to keep fuzzy matching consistent between databases. A larger catalog would need indexed search and pagination.

## Price confirmation

The guest cart caches cents for display. Checkout submits offer IDs and an expected total. PHP looks up each offer within the order transaction. A mismatch rolls back the transaction and returns HTTP 409 with current prices. The buyer must confirm again. The stored receipt uses database prices. The API and Chromium tests cover altered totals and the one-cent cart scenario.

## Delivery

GitHub Actions tests SQLite and the Docker build with PostgreSQL and Chromium. Render builds main after checks pass. Compare /api/health with the deployed Git commit. The optional VPS workflow uses the image revision instead.
