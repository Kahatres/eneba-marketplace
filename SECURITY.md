# Marketplace security

This exercise simulates payment and generates non-redeemable DEMO codes. Use disposable accounts only. No card numbers, payment provider, webhook endpoint, merchant admin panel or real key inventory are involved. No PCI compliance claim is made.

## Controls in this repository

- PHP reads prices from the database, rejects stale totals and rolls back failed orders. A unique buyer/token pair prevents replayed purchases. Account ownership comes from the PHP session. Receipts and codes are scoped to that buyer.
- Passwords use PHP password_hash and password_verify. Authentication rotates the session ID. Production cookies use Secure, HttpOnly and SameSite=Lax. The server expires sessions after 30 minutes without a session endpoint request or eight hours from login. Public catalog requests do not extend the session. Logout expires the cookie and destroys server state. Sessions are local to the PHP instance and can end on restart.
- POST requests require JSON and the custom X-Market header. Origin and Sec-Fetch-Site must indicate the same origin when present. Non-browser clients without these headers must still supply X-Market. Keep credentialed cross-origin access disabled.
- HTML and JSON responses set a same-origin CSP, deny framing, disable MIME sniffing and restrict referrer and device permissions. Production uses HSTS.
- Security events record UTC time, action and outcome in the application error stream. These events exclude personal identifiers, request bodies, passwords, session IDs, payment tokens and codes. Infrastructure access logs are separate. No immutable log archive or live alert integration is configured.

## Rate limits

Each fixed window starts on the first attempt and lasts 60 seconds. Counts include successes and retries. The API returns HTTP 429 with Retry-After in seconds when either quota is exhausted.

| Action | Network address | Account |
| --- | ---: | ---: |
| Register | 20 | 4 |
| Login | 60 | 8 |
| Checkout | 60 | 20 |

Atomic database counters use a digest of the scope and address, normalized email or buyer ID. Digests are pseudonymous. Expired buckets reset on reuse and are periodically pruned on traffic. A proxy or shared network can group clients together. The proxy setting assumes an ingress-only deployment with the nearest forwarded address set by the proxy. Otherwise the application uses the direct peer. Verify the proxy chain before changing hosts. These limits reduce bursts but cannot prevent distributed abuse.

## Verification

Run the following checks on an isolated database. The API and browser tests create disposable accounts and orders.

- Run npm audit --audit-level=high with the committed lockfile.
- Install Semgrep 1.190.0 in a separate Python environment. Run semgrep scan --strict --error --metrics=off --config .semgrep.yml api router.php src. The four local rules cover selected SQL, PHP execution, DOM and JSX sinks. They do not cover every vulnerability or third-party container package.
- Run php api/setup.php and php tests/security.php in the SQLite environment. The latter checks timeout boundaries and counter resets.
- Run npm test against the test server, then python tests/browser.py. CI tests both SQLite and PostgreSQL and checks the rendered home page under CSP.

## Before accepting real payments

1. Use hosted checkout. Confirm the provider signature, event ID, order, currency, amount and final payment state before fulfillment. Use provider idempotency, 3DS and appropriate dispute controls. Reassess PCI obligations.
2. Reserve finite stock atomically, encrypt redeemable codes with a separate KMS, and isolate admin access with hardware-backed MFA. Require step-up verification for sensitive actions.
3. Add risk-based purchase limits and region eligibility checks, bot controls, verified email and secure recovery. Use a shared session store for multiple instances.
4. Send redacted events to an access-controlled append-only sink. Alert on abnormal failures, rejected payments, disputes and fulfillment errors. Add dependency and container patch monitoring and review rate limits under load.
