# Recovery contract

## Why the server decides

The browser cannot tell whether a timeout happened before or after the commit. A disabled button cannot resolve that ambiguity. The application retains a key before sending data. The unique constraint has the last word even when two handlers start together.

| Current state | Observation | Next action |
|---|---|---|
| Editing | Local validation fails | Keep the draft and show the field |
| Submitting | Server returns 200 or 201 | Persist the receipt ID in the tab and clear the draft |
| Submitting | 409 or 422 | Do not overwrite a committed application |
| Submitting | Connection interrupted | Check the original key |
| Checking | Receipt found | Show its original time |
| Checking | Lookup unavailable or missing | Stay unconfirmed. On reconnect check again. Retry with the same key |
| Reload | Pending draft in IndexedDB | Check status before offering any new write |

A 404 is not proof of failure. The initial transaction might still be in progress. Multiple tabs, independent keys, late retries after expiration and lost sessions require additional product rules. The sample application and support example each generate random UUIDs in a shared session namespace. Separate authenticated endpoint scopes would be necessary in production.

## Two integrations

The [framework-independent transport](../src/client.ts) has no React or database dependency. [Application](../src/core.ts) adds IndexedDB draft policy. [Support](../src/support.tsx) keeps only a tab-local key, leaving message content out of browser storage. Demo session setup obtains a cookie before the first write without querying PostgreSQL. A host application that already establishes identity can omit sessionEndpoint.

```ts
import { createSubmitSafe } from './src/client'
const request = createSubmitSafe<{message:string}>({
  key: retainedKey,
  endpoint: '/api/support',
  sessionEndpoint: '/api/session'
})
// Save retainedKey before the first attempt. A new intent needs a fresh key.
try {
  const outcome = await request.submit({message: 'Example question'})
  // Handle 'invalid' and 'conflict' separately from a receipt.
} catch {
  const receipt = await request.reconcile()
  // Keep the original key if the receipt is missing or lookup fails.
}
```

## A real defect found during review

[Issue #1](https://github.com/ShadowGuy01234/submitsafe/issues/1) and [PR #2](https://github.com/ShadowGuy01234/submitsafe/pull/2) cover a lifecycle bug. After deleting the saved draft, reset triggered the generic form watcher. It saved an empty draft and offered restoration after refresh. This did not establish that deleted answers survived.

The [regression test](../tests/discard.spec.ts) asserted zero restore prompts. Chromium found one on the original release. The fix only saves named edits to approved fields. The test verifies that a subsequent university edit persists and contact fields remain blank. The PR was self-reviewed with automated CI.

## Interpreting the evidence

- [GOV.UK Frontend #6190](https://github.com/alphagov/govuk-frontend/issues/6190), August 2025. The reporter describes a production incident where repeated clicks passed a one-second guard. Test rapid repeated writes.
- [WooCommerce #62659](https://github.com/woocommerce/woocommerce/issues/62659), January 2026. The reporter describes concurrent requests passing validation. Test conflicting payloads under a shared key.
- [ODK discussion](https://forum.getodk.org/t/duplicate-form-submissions-network-latency/1325). A lost response was a proposed explanation. Exercise both sides of the commit boundary instead of assuming a cause.

These are external reports. They do not measure the prevalence of duplicate applications at Brotherhood.

## Local methodology

Run npm run build, then node --env-file=.env --import tsx tests/evidence.ts on a dedicated local database after migration. A local HTTP proxy either ends the socket before forwarding or waits for a confirmed 201 and drops the reply. The client verifies status and retries only the former. Twenty pairs vary the name while retaining the key. Failures abort the script before publication of results.

The performance comparison warms up 20 pairs, alternates 200 measured pairs and computes nearest-rank statistics. The reference table has the same columns and primary/receipt indexes. Both paths hash a flat validated payload, transact and return receipt fields. Only the protected path enforces the extra unique key and handles conflicts. This measures the service call, including driver work, not production response time. Repeated runs leave rows in the isolated benchmark table. See [raw timings](../evidence.json).

With npm start running, node --import tsx tests/repeat.ts performs ten Chromium cycles of discard, refresh, fresh application, response interruption, failed lookup and reload. It checks receipt identity and writes browser-evidence.json. Use fictional data only.
