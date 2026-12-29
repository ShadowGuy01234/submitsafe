import pg from 'pg'
import { drizzle } from 'drizzle-orm/node-postgres'
import { sql } from 'drizzle-orm'
import { createHash } from 'node:crypto'
import type { Receipt } from './shared.js'
if (!process.env.DATABASE_URL) throw Error('Set DATABASE_URL')
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 8,
  idleTimeoutMillis: 5000,
  connectionTimeoutMillis: 10000,
})
const db = drizzle(pool)
export async function lookup(owner: string, key: string): Promise<Receipt | undefined> {
  return (
    await pool.query(
      'select receipt_id,created_at from submissions where owner_id=$1 and submission_key=$2',
      [owner, key],
    )
  ).rows[0]
}
export async function submit(
  owner: string,
  key: string,
  data: Record<string, string>,
  rollback = false,
) {
  const hash = createHash('sha256')
    .update(JSON.stringify(data, Object.keys(data).sort()))
    .digest('hex')
  return db.transaction(async (tx) => {
    const added = await tx.execute(
      sql`insert into submissions(owner_id,submission_key,fingerprint) values (${owner},${key},${hash}) on conflict(owner_id,submission_key) do nothing returning receipt_id,created_at`,
    )
    if (rollback) throw Error('Injected rollback')
    if (added.rowCount)
      return {
        code: 201,
        body: {
          receipt_id: added.rows[0].receipt_id,
          created_at: new Date(String(added.rows[0].created_at)).toISOString(),
        },
      }
    // A separate statement at READ COMMITTED sees a concurrent winner after the insert waits.
    const found = await tx.execute(
      sql`select receipt_id, created_at, fingerprint from submissions where owner_id=${owner} and submission_key=${key}`,
    )
    const { receipt_id, created_at, fingerprint } = found.rows[0]
    return fingerprint === hash
      ? { code: 200, body: { receipt_id, created_at: new Date(String(created_at)).toISOString() } }
      : { code: 409, body: { error: 'Different answers already submitted with this key' } }
  })
}
export async function prune() {
  await pool.query("delete from experiments where created_at < now()-interval '24 hours'")
  await pool.query("delete from submissions where created_at < now()-interval '24 hours'")
}
