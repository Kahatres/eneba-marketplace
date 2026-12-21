# Digital game marketplace

Unofficial Eneba internship exercise. Browse 12 titles, compare three sellers per title and complete a simulated purchase. Prices, popularity, ratings and sellers are fixtures. Checkout uses a single **simulated payment** button. There is no card form, test card, payment gateway or card-decline simulation. Keys beginning with DEMO cannot be redeemed.

[Live demo](https://eneba-marketplace-demo-46a3.onrender.com) · [Architecture decisions](DECISIONS.md) · [Running revision](https://eneba-marketplace-demo-46a3.onrender.com/api/health)

## Search checks

Try these in the store search box against the 12 seeded games.

| Input | Expected first match |
| --- | --- |
| `eldn rng` | Elden Ring |
| `cyberpnuk` | Cyberpunk 2077 |
| `red ded` | Red Dead Redemption 2 |
| `%` | No results (use `q=%25` in a URL) |

Search has no acronym or alias dictionary. Minecraft and Grand Theft Auto are outside the seeded catalog.

## Run locally

With Docker Desktop running, execute `docker compose up --build` from the directory containing compose.yaml. Open http://127.0.0.1:8080. The database lives in a local named volume. Use `docker compose down` to stop. The Compose credentials are for an isolated local database only.

Alternatively use Node 24, PHP 8.4 with PDO SQLite and a writable PHP session directory.

```sh
npm ci
npm run build
php api/setup.php
php -S 127.0.0.1:8080 -t dist router.php
```

Rebuild after editing the frontend. With either local server running, run `npm test` in another terminal. The suite creates unique test accounts and sample orders. CI checks the SQLite path and the Docker/PostgreSQL path separately.

## Finding a game

Select a featured game to change the homepage banner. The server supplies the image, platform, region and prices for each slide. The lowest price is computed from the same offers shown on the product page. The banner never advances automatically.

Type two or more characters for up to five suggestions. The client waits 220 ms and cancels superseded requests. Arrow keys select a suggestion, Enter opens the selection or submits the query, and Escape closes the list. Store filters live in the URL. On mobile, open Filters to edit them. Saved games are browser-local, shared on this device and retained on logout. The heart toggles them. Demo seller ratings are illustrative.

## Walkthrough

1. Search for `elden rng`, then open Elden Ring. Compare prices, seller names and positive ratings. Add the second offer.
2. Open the cart and check the seller. Proceed to checkout. Register with a disposable test address and a unique password. Registration signs you in and takes you back to checkout.
3. Pay the simulated total and copy the key. Reload and verify the same key. Log out and register a different account. Its order history should be empty.
4. Open Store and combine Steam, GLOBAL, €10 and ascending price. Reset filters. Try a nonsense query and recover with the clear link.

## How it works

The same origin serves a React + TypeScript build and a PHP JSON API. Internal links, search and filters use the History API with shareable URLs. A React session provider reads /api/me once per full page load. Login and registration return the email directly. Logout clears the session state. Other tabs reload on authentication changes, and a 401 from orders or checkout returns the current tab to login. No cross-origin session setup is required.

- GET /api/home assembles five featured slides from banners and offers, best sellers from a seeded popularity ranking and deals from current minimum prices. The frontend renders blocks in response order. These are separate database queries within one service. The popularity numbers are illustrative.
- GET /api/store accepts q, platform, region, genre, max and sort. PHP ranks by relevance by default (empty or relevance), price (low/high) or title (title). Unsupported sort values return HTTP 400. A normalized exact match outranks a prefix, substring and approximate substring. Short queries below four characters require a literal match. A sliding window allows one edit at four to six characters and two thereafter. See api/catalog.php. This is a linear scan across products with multiple distance computations per title. At larger scale use indexed PostgreSQL trigram search, pagination and SQL filtering.
- GET /api/product/{id} joins offers with sellers. A product describes a specific platform and region. Each offer has a seller and integer euro cents. The cart holds one copy per offer in browser storage, retained during sign-in and cleared on explicit logout. It contains no keys or credentials.
- POST /api/register, /api/login and /api/logout manage PHP sessions. GET /api/me returns the current email or null. Passwords are hashed. Mutations require X-Market: 1 and use same-origin requests. Session cookies are HttpOnly, SameSite=Lax and Secure in production.
- POST /api/checkout accepts offer IDs, expected cents, a retry token and expectedEmail. The session determines the buyer. A different or missing displayed email triggers HTTP 409. The server verifies prices from the database, generates mock keys and writes the order and items in one transaction. A unique buyer/token constraint allows retries. The server compares sorted offer IDs and the expected total with the original receipt before returning the order. Reusing the token with different data returns HTTP 409. A stale total on a new purchase returns current prices for explicit reconfirmation. Clients must use a fresh token for a changed cart. GET /api/orders scopes items to the session owner. Purchased prices and codes are persisted, while seller names and titles come from the catalog.
- api/setup.php creates tables and seeds an empty catalog. It is not a migration framework. API tests cover combined filters, fuzzy search, failed totals, missing offers, guest requests, duplicate emails, retries, logout, login and buyer isolation.

## Continuous integration and deployment

The [GitHub Actions workflow](.github/workflows/check.yml) runs two independent jobs for pull requests and pushes to main. One checks PHP syntax, the TypeScript build, shell scripts, simulated rollbacks and REST behavior on SQLite. The other builds the application container, starts PostgreSQL and runs API and Chromium tests. A failing job blocks the VPS release.

For an enabled main-branch release, a separate job checks the archive checksum and verifies the commit is still the branch head. It streams the tested linux/amd64 image over SSH. The VPS checks the image label, waits for Docker health checks and verifies the exact revision through Caddy over HTTPS. Failed local checks trigger a previous-image restore when available. External checks report public connectivity failures separately. A database rollback is never attempted.

The [operator guide](ops/DEPLOY.md) covers VPS setup, release verification, backups and manual rollback. The separate [Render Blueprint](render.yaml) supports the assignment's free-tier URL. Each deployment has its own database. Use test credentials only.

## Security

See [SECURITY.md](SECURITY.md) for rate limits, session rules, CI security checks, and the production roadmap. The SQLite job also runs npm audit and Semgrep. Both checks must pass before deployment.

## Boundaries and credits

The scope is a demo. There is no live inventory, real payment provider, email verification, password reset, seller administration or refunds. Production would require these controls, distributed sessions, stronger abuse prevention and asset permissions. Artwork comes from Steam store assets, https://cdn.cloudflare.steamstatic.com/steam/apps/{appID}/library_600x900.jpg and https://cdn.cloudflare.steamstatic.com/steam/apps/{appID}/library_hero.jpg for the five featured games. Each numbered file uses its Steam app ID. Rights remain with their respective owners. Design reference https://www.eneba.com/. The brand mark is an approximation. Montserrat via Fontsource and Lucide icons are used. AI assisted with design, code, testing and documentation. See the accompanying conversation record.

## Review follow-up

The initial implementation was reviewed through Igris. Claude and Codex answered and peer-reviewed. In the first run the Gemini request failed before an answer. Claude synthesized the review. The log records requested models, not independently verified runtime versions.

The changed-cart replay test reproduced HTTP 200 on the initial implementation. The revised handler rejects it with HTTP 409 while preserving reordered retries. Comparing stored order items avoids a schema change. Invalid cart data falls back to an empty cart. Malformed filters and account inputs now return client errors. The review's possible missing background was already covered by index.html.

The optional mobile smoke test runs with Python and Playwright installed against a local seeded server. Run `python -m playwright install chromium` then `python tests/browser.py`. It simulates a stale cart by changing the browser price, checks that no order exists before reconfirmation, and verifies key persistence. It creates a disposable account and a demo order. Use an isolated test database.

## Second council review (V3)

Igris run a8ebcc24acc2412cabbb149476c5eb38 reviewed the same ten original V1 files as the earlier run. The log shows three answers, three peer reviews and Claude synthesis. Requested settings were opus, gpt-6.3-astra and gemini-4-neon-high at high effort. This was static review. Subsequent implementation and verification were separate.

- The V2 baseline lost one of two additions from pre-opened tabs. Its stale checkout also placed an order under a switched session during a browser test. The new cart module reads the latest state for each edit and serializes edits and payments through Web Locks where supported. Other tabs update on storage changes. Browsers without Web Locks still use storage events and snapshot checks, but truly simultaneous edits can race. Cart state is local to the browser. The checkout account guard also covers session changes that generate no browser notification.
- V2 returned no match for Elden Ring Steam Key and god war. Red redemption already worked. V3 keeps the original title ranking and adds a fallback for multiple terms that requires a title match and accepts platform and Key qualifiers. The API tests cover every seeded card label and negative cases.
- Replay validation was already present in V2. The regression test still verifies changed contents are rejected and equivalent retries return the original order.

Validation on local PHP with SQLite and PostgreSQL passed the three Node test groups and two Chromium workflows, including stale session rejection. Docker deployment and hosted browser testing remain separate checks. The attached council logs should be kept separate from this source distribution.

## V4 review and testing

The UI revision was developed in ChatGPT after the Igris reviews of V1. Those earlier reviews did not inspect this revision. The additional browser workflow exercises featured selection, saving and removing a game, keyboard search, mobile filters and ascending prices at 390 and 1380 px. API tests compare all featured prices and titles against the product endpoint. Local tests passed on SQLite and PostgreSQL. Re-run the setup script when upgrading an existing demo database to seed the new slides. Verify the Docker build and production HTTPS checkout separately before submission.
