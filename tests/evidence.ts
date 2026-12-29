import { strict as assert } from 'node:assert'
import { writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { makeApp } from '../src/api'
import { pool, submit } from '../src/db'
import { sample } from '../src/shared'
if (!['127.0.0.1', 'localhost'].includes(new URL(process.env.DATABASE_URL!).hostname))
  throw Error('Local only')
const app = makeApp()
const base = await app.listen({ host: '127.0.0.1', port: 0 })
const owner = crypto.randomUUID()
const headers = { 'content-type': 'application/json', cookie: 'ss_session=' + owner }
const post = (key: string, name = sample.name) =>
  fetch(base + '/api/submissions', {
    method: 'POST',
    headers,
    body: JSON.stringify({ key, data: { ...sample, name } }),
  })
const rows: object[] = []
let written = ''
const proxy = createServer(async (req, res) => {
  const key = req.url!.slice(1)
  if (req.method === 'POST') {
    const r = await post(key)
    assert.equal(r.status, 201)
    written = (await r.json()).receipt_id
  }
  res.destroy()
})
proxy.listen(0, '127.0.0.1')
await once(proxy, 'listening')
const addr = proxy.address()
if (!addr || typeof addr === 'string') throw Error()
const verify = async (key: string) =>
  pool.query('select receipt_id from submissions where owner_id=$1 and submission_key=$2', [
    owner,
    key,
  ])
try {
  for (let i = 0; i < 35; i++) {
    const key = crypto.randomUUID(),
      after = i < 25
    await assert.rejects(
      fetch('http://127.0.0.1:' + addr.port + '/' + key, { method: after ? 'POST' : 'PUT' }),
      /fetch failed/,
    )
    const r = await fetch(base + '/api/submissions/' + key + '/status', { headers })
    assert.equal(r.status, after ? 200 : 404)
    if (after) assert.equal((await r.json()).receipt_id, written)
    else {
      assert.equal((await verify(key)).rowCount, 0)
      assert.equal((await post(key)).status, 201)
    }
    const stored = await verify(key)
    assert.equal(stored.rowCount, 1)
    rows.push({
      stage: after ? 'afterCommit' : 'beforeForward',
      lookup: r.status,
      records: stored.rowCount,
    })
  }
  for (let i = 0; i < 20; i++) {
    const key = crypto.randomUUID()
    const pair = await Promise.all([post(key), post(key, 'Other applicant')])
    const codes = pair.map((x) => x.status).sort()
    assert.deepEqual(codes, [201, 409])
    const n = (await verify(key)).rowCount
    assert.equal(n, 1)
    rows.push({ stage: 'conflictingRace', codes, records: n })
  }
  const timings: { standard: number; safe: number }[] = []
  // Use equal shaped tables, payload, hash and driver. Only the conflict/receipt path differs.
  const { drizzle } = await import('drizzle-orm/node-postgres')
  const { sql } = await import('drizzle-orm')
  const { createHash } = await import('node:crypto')
  const db = drizzle(pool)
  await pool.query(
    'create table if not exists timing_reference (like submissions including defaults)',
  )
  await pool.query('create unique index if not exists timing_pk on timing_reference(id)')
  await pool.query(
    'create unique index if not exists timing_receipt on timing_reference(receipt_id)',
  )
  async function time(protectedWrite: boolean) {
    const key = crypto.randomUUID(),
      start = performance.now()
    if (protectedWrite) await submit(owner, key, sample)
    else {
      const hash = createHash('sha256')
        .update(JSON.stringify(sample, Object.keys(sample).sort()))
        .digest('hex')
      await db.transaction(async (tx) => {
        await tx.execute(
          sql`insert into timing_reference(owner_id,submission_key,fingerprint) values (${owner},${key},${hash}) returning receipt_id,created_at`,
        )
      })
    }
    return +(performance.now() - start).toFixed(3)
  }
  for (let i = -20; i < 200; i++) {
    const first = await time(i % 2 === 0),
      second = await time(i % 2 !== 0)
    if (i >= 0)
      timings.push(
        i % 2 === 0 ? { standard: second, safe: first } : { standard: first, safe: second },
      )
  }
  const stats = (k: 'standard' | 'safe') => {
    const v = timings.map((r) => r[k]).sort((a, b) => a - b)
    return { median: v[99], p95: v[189] }
  }
  const summary = { standard: stats('standard'), safe: stats('safe') }
  writeFileSync('evidence.json', JSON.stringify({ summary, rows, timings }, null, 2))
  console.log(rows.length, summary)
} finally {
  proxy.close()
  await app.close()
  await pool.end()
}
