# SubmitSafe

[![Verify SubmitSafe](https://github.com/ShadowGuy01234/submitsafe/actions/workflows/check.yml/badge.svg)](https://github.com/ShadowGuy01234/submitsafe/actions/workflows/check.yml)

**What if the server saves an application just before the connection drops?**

[Run the experiment](https://submitsafe-lab.vercel.app/lab) · [Try the form](https://submitsafe-lab.vercel.app/apply) · [Support example](https://submitsafe-lab.vercel.app/support) · [Watch the demo](https://raw.githubusercontent.com/ShadowGuy01234/submitsafe/main/docs/walkthrough.mp4) · [Code review and evidence](docs/decision.md)

[![Live comparison of two retry policies](docs/lab.png)](https://submitsafe-lab.vercel.app/lab)

| Evidence | Observed result |
|---|---|
| [370 protected trial groups](benchmarks.json) | One database row per key, including 50 scheduled writes |
| [35 interrupted connections](evidence.json) | One row each, whether dropped before forwarding or after commit |
| [20 races with conflicting answers](evidence.json) | Every pair returned 201 and 409 |
| [10 discard and recovery cycles](browser-evidence.json) | No discarded prompt returned. Every original receipt recovered |
| [200 paired local writes](evidence.json) | Median 1.174 ms reference, 1.202 ms protected. p95 2.373 ms and 2.368 ms respectively |

These are controlled Windows measurements, not production impact estimates. The CI suite includes 22 unit checks, 16 integration checks and nine browser cases across three engines.

## How the receipt survives

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API
    participant P as PostgreSQL
    B->>A: POST with retained key
    A->>P: Insert under unique session and key
    P-->>A: Commit receipt
    A--xB: Reply lost
    B->>A: Check same key
    A->>P: Look up committed receipt
    P-->>A: Original ID and timestamp
    A-->>B: Confirm original submission
```

A failed lookup cannot prove the first write failed. Retry with the same key. [Integration contract, test design and limits](docs/decision.md).

## A regression found in the demo

[Issue #1](https://github.com/ShadowGuy01234/submitsafe/issues/1) reproduced an empty restore prompt after discard. [Test before fix](https://github.com/ShadowGuy01234/submitsafe/commit/f99dad2) · [Autosave fix](https://github.com/ShadowGuy01234/submitsafe/commit/3e9e0f3) · [Merged PR and automated checks](https://github.com/ShadowGuy01234/submitsafe/pull/2).

## A 60-second review

1. Run **Lost response**. The standard path retries a committed write. The protected path looks up the receipt. Compare the counts and event order.
2. Run **Concurrent requests**. Open Controls to vary the number of writes. Two operations may overlap even though the browser shows one click.
3. Open **Application**, fill sample data and refresh. Restore the draft. Contact and URL fields should be empty. Refill the sample, enable Ignore response, continue and submit. Refresh the receipt.
4. Open **Diagnostics** to download a lab run or replay its configuration. Replays generate fresh identifiers.

## Local setup

Use Node 22.14 or a newer 22.x, npm and a dedicated PostgreSQL database. Tests write data. Never point them at a shared production database.

```sh
npm ci
cp .env.example .env
# Enter your local DATABASE_URL in .env
npm run migrate
npm run build
npm start
```

Open http://127.0.0.1:4173. For frontend development run npx vite in a second terminal with the API running. On Windows use Copy-Item instead of cp.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run test:integration
npx playwright install chromium firefox webkit
npm run test:e2e
node --env-file=.env --import tsx tests/restart.ts
npm run benchmark
```

The lint script checks formatting with Prettier. Vitest covers schema, storage, API and concurrent writes. Playwright verifies browser flows and aborts an HTTP response after route.fetch observes a 201. The restart check starts two successive processes on port 4478 against the same database. The benchmark requires localhost, overwrites benchmarks.json and src/metrics.json and asserts the durable count after each group. Rebuild to display fresh measurements.

## Why this problem

[Formspree's troubleshooting guide](https://help.formspree.io/articles/troubleshooting/delay-on-submit-or-double-submissions/) describes duplicate records from repeated clicks. In a [historical ODK field report](https://forum.getodk.org/t/duplicate-form-submissions-network-latency/1325), contributors identify a lost acknowledgement as a likely explanation for duplicated forms. These sources establish a failure mode, not its prevalence at a particular employer.

[Stripe's API](https://docs.stripe.com/api/idempotent_requests) and [AWS Lambda Powertools](https://docs.aws.amazon.com/powertools/typescript/latest/features/idempotency/) illustrate established retry and concurrency patterns. This experiment connects the database decision to a visible recovery state and a shareable trace.

## Architecture and guarantees

- [Browser client](src/core.ts) persists an opaque key and a draft allowlist in IndexedDB before submission. Editing â†’ submitting â†’ confirmed, or uncertain â†’ checking â†’ confirmed / review. After a reload the browser may need excluded values again. Keep the session cookie and original key.
- [API](src/api.ts) validates input with Zod and assigns a random HttpOnly demo session. POST /api/submissions takes {key,data}. New writes return 201, matching replays 200, key conflicts 409, invalid bodies 422. GET /api/submissions/:key/status returns the receipt or 404. A lookup miss can race an uncommitted insert.
- [Storage](src/db.ts) uses a unique (owner_id, submission_key) constraint. INSERT ON CONFLICT DO NOTHING waits on a competing insert. Under READ COMMITTED the next statement sees the winner. Compare the fingerprint before returning its receipt. This is scoped to a retained key and session. It does not deduplicate independently generated keys or external side effects.
- [Lab runner](src/experiment.ts) streams NDJSON. It models lost acknowledgements, offline decisions and page reloads. The controlled rollback, SQL writes, lookups and record counts are real. The reference deliberately lacks deduplication. It is a teaching baseline, not a comparison against another product.
- [Diagnostics](src/lab.tsx) shows the latest 50 completed experiments in the same session. Only controlled labels, timings, settings and results enter the trace. The lab does not capture application inputs. Synthetic delays, diagnostic writes and pooled connection waits contribute to lab timings.

## Measurements and limitations

[Raw trials](benchmarks.json) and [summary](src/metrics.json) cover 370 local groups on Windows with Node 22.14 and PostgreSQL 18. A group measures service calls through completion, excluding the final verification query. Times are milliseconds, nearest-rank percentiles. The 50-request test schedules 50 promises against an eight-connection pool. The lost group measures a write followed by lookup. This is not a production latency estimate.

Use fictional inputs only. A hash is not anonymization. This demo stores no retrievable application text. A real integration must save the business record and receipt in one transaction. The draft contains education, skill and answer data in browser storage. Expired drafts are deleted on next read. Server cleanup runs at experiment start for rows older than 24 hours. Expiry ends replay protection. No hard deletion deadline, user accounts, offline page cache, multi-tab coordination, file uploads, email guarantees or cross-device recovery. The session is a demo bearer cookie, not production authentication. Rate limits are per process. Use central quotas and a retention job before wider use.

## Authorship

Anurag Banerjee Â· Software Engineering Intern practical assignment. OpenAI Codex helped research and compare ideas, design and implement the prototype, run tests, diagnose failures and prepare the documentation and submission. The author selected the project and scope.
