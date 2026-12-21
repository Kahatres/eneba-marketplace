# Digital game marketplace

Unofficial Eneba internship exercise. Browse 12 titles, compare three sellers per title and complete a simulated purchase. Prices, popularity, ratings and sellers are fixtures. Checkout uses a single **simulated payment** button. There is no card form, test card, payment gateway or card-decline simulation. Keys beginning with DEMO cannot be redeemed.

## Try the marketplace

[Open the free-tier demo](https://eneba-marketplace-demo-46a3.onrender.com) · [Check its running commit](https://eneba-marketplace-demo-46a3.onrender.com/api/health)

The free service may take a moment to wake up. You can browse as a guest. To try checkout, register with a disposable email address and a unique test password. Each deployment keeps its own accounts and orders.

[Buyer walkthrough](#walkthrough) · [Architecture decisions](DECISIONS.md) · [CI and deployment runs](https://github.com/Kahatres/eneba-marketplace/actions/workflows/check.yml)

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

## Testing and AI-assisted review

CI runs eight API tests against each database. Four Chromium scenarios cover checkout and price reconfirmation, cross-tab account changes, catalog discovery, and mobile navigation. To repeat the browser tests locally, start the app against an isolated seeded database, install Python and Playwright, then run the following commands. The tests create accounts and orders.

```sh
python -m pip install playwright==1.55.0
python -m playwright install chromium
python tests/browser.py
```

ChatGPT assisted with implementation, debugging, tests and documentation. Two Igris sessions reviewed the same ten files from the initial draft. Claude and Codex completed the first review after Gemini failed to respond. The second session recorded three responses, three peer reviews and a Claude synthesis. The later UI and deployment work fell outside those reviews. Conversation records are kept separate from the public repository.

| Finding | Change | Regression coverage |
| --- | --- | --- |
| An altered cart could replay an earlier receipt | Compare sorted offer IDs and the total before returning a stored receipt | [API tests](tests/api.mjs) cover equivalent retries and changed carts |
| A tab could purchase under a different signed-in account | Check the displayed account against the server session and synchronize cart edits with Web Locks where available | [Browser tests](tests/browser.py) exercise two tabs and an account switch |
| Multi-word searches missed common product labels | Match title terms with optional platform and key qualifiers | [API tests](tests/api.mjs) exercise all seeded labels and unrelated terms |

Browsers without Web Locks still use storage events and snapshot checks. Simultaneous edits can race in those browsers.
