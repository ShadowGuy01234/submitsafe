import { writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { pool, submit, lookup } from '../src/db'
import { sample } from '../src/shared'
if (!['127.0.0.1', 'localhost'].includes(new URL(process.env.DATABASE_URL!).hostname))
  throw Error('Use local database')
const owner = crypto.randomUUID(),
  raw: { scenario: string; n: number; ms: number; records: number }[] = []
for (const [scenario, n, count] of [
  ['normal', 1, 100],
  ['double', 2, 100],
  ['lost', 1, 100],
  ['parallel10', 10, 30],
  ['parallel50', 50, 10],
  ['conflict', 1, 30],
] as const) {
  for (let i = 0; i < count; i++) {
    const key = crypto.randomUUID()
    const start = performance.now()
    const r = await Promise.all(Array.from({ length: n }, () => submit(owner, key, sample)))
    assert.equal(r.filter((x) => x.code === 201).length, 1)
    assert.equal(new Set(r.map((x) => x.body.receipt_id)).size, 1)
    if (scenario === 'lost')
      assert.equal((await lookup(owner, key))?.receipt_id, r[0].body.receipt_id)
    if (scenario === 'conflict')
      assert.equal((await submit(owner, key, { ...sample, name: 'second' })).code, 409)
    const ms = Math.round((performance.now() - start) * 100) / 100
    const records = (
      await pool.query('select id from submissions where owner_id=$1 and submission_key=$2', [
        owner,
        key,
      ])
    ).rowCount!
    assert.equal(records, 1)
    raw.push({ scenario, n, ms, records })
  }
}
const summary = Object.fromEntries(
  [...new Set(raw.map((r) => r.scenario))].map((k) => {
    const v = raw
      .filter((x) => x.scenario === k)
      .map((r) => r.ms)
      .sort((a, b) => a - b)
    return [
      k,
      {
        runs: v.length,
        p50: v[Math.ceil(v.length * 0.5) - 1],
        p95: v[Math.ceil(v.length * 0.95) - 1],
      },
    ]
  }),
)
console.table(summary)
writeFileSync('benchmarks.json', JSON.stringify(raw))
writeFileSync('src/metrics.json', JSON.stringify(summary, null, 2))
await pool.end()
