# SubmitSafe

[Run the failure lab](https://submitsafe-lab.vercel.app/lab) · [Try the application](https://submitsafe-lab.vercel.app/apply) · [Read the results](src/metrics.json)

What if your application reached the server just before the connection dropped?

SubmitSafe is a TypeScript prototype for recovering an original receipt after an ambiguous write. It compares two retry policies using real PostgreSQL inserts. The public demo uses fictional data and stores a fingerprint instead of applicant text.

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

- [Browser client](src/core.ts) persists an opaque key and a draft allowlist in IndexedDB before submission. Editing → submitting → confirmed, or uncertain → checking → confirmed / review. After a reload the browser may need excluded values again. Keep the session cookie and original key.
- [API](src/api.ts) validates input with Zod and assigns a random HttpOnly demo session. POST /api/submissions takes {key,data}. New writes return 201, matching replays 200, key conflicts 409, invalid bodies 422. GET /api/submissions/:key/status returns the receipt or 404. A lookup miss can race an uncommitted insert.
- [Storage](src/db.ts) uses a unique (owner_id, submission_key) constraint. INSERT ON CONFLICT DO NOTHING waits on a competing insert. Under READ COMMITTED the next statement sees the winner. Compare the fingerprint before returning its receipt. This is scoped to a retained key and session. It does not deduplicate independently generated keys or external side effects.
- [Lab runner](src/experiment.ts) streams NDJSON. It models lost acknowledgements, offline decisions and page reloads. The controlled rollback, SQL writes, lookups and record counts are real. The reference deliberately lacks deduplication. It is a teaching baseline, not a comparison against another product.
- [Diagnostics](src/lab.tsx) shows the latest 50 completed experiments in the same session. Only controlled labels, timings, settings and results enter the trace. The lab does not capture application inputs. Synthetic delays and pooled connection waits contribute to lab timings.

## Measurements and limitations

[Raw trials](benchmarks.json) and [summary](src/metrics.json) cover 370 local groups on Windows with Node 22.14 and PostgreSQL 18. A group measures service calls through completion, excluding the final verification query. Times are milliseconds, nearest-rank percentiles. The 50-request test schedules 50 promises against an eight-connection pool. The lost group measures a write followed by lookup. This is not a production latency estimate.

Use fictional inputs only. A hash is not anonymization. This demo stores no retrievable application text. A real integration must save the business record and receipt in one transaction. The draft contains education, skill and answer data in browser storage. Drafts older than 24 hours are ignored. Server cleanup runs at experiment start for rows older than 24 hours. Expiry ends replay protection. No hard deletion deadline, user accounts, offline page cache, multi-tab coordination, file uploads, email guarantees or cross-device recovery. The session is a demo bearer cookie, not production authentication. Rate limits are per process. Use central quotas and a retention job before wider use.

## Authorship

Anurag Banerjee · Software Engineering Intern practical assignment. OpenAI Codex helped research and compare ideas, design and implement the prototype, run tests, diagnose failures and prepare the documentation and submission. The author selected the project and scope.
