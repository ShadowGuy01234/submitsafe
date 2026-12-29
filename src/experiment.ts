import { randomUUID } from 'node:crypto'
import { setTimeout as pause } from 'node:timers/promises'
import { pool, lookup, submit } from './db.js'
import { sample, type Config, type EventRow, type Result } from './shared.js'
export async function experiment(owner: string, c: Config, send: (row: EventRow) => void) {
  const id = randomUUID(),
    start = performance.now(),
    events: EventRow[] = []
  const log = (source: string, label: string) => {
    const event = { source, label, elapsed_ms: Math.round(performance.now() - start) }
    events.push(event)
    send(event)
  }
  await pool.query('insert into experiments(id,owner_id,scenario,config) values($1,$2,$3,$4)', [
    id,
    owner,
    c.scenario,
    c,
  ])
  const s = c.scenario
  async function run(safe: boolean): Promise<Result> {
    const source = safe ? 'SubmitSafe' : 'Standard'
    let requests = 0,
      status = 'Confirmed'
    const begin = performance.now()
    async function write(fail = false, changed = false) {
      requests++
      if (safe)
        return (await submit(owner, id, changed ? { ...sample, name: 'Changed' } : sample, fail))
          .code
      if (fail) {
        const client = await pool.connect()
        try {
          await client.query('BEGIN')
          await client.query('insert into reference_submissions(run_id) values($1)', [id])
        } finally {
          await client.query('ROLLBACK')
          client.release()
        }
        return 503
      }
      await pool.query('insert into reference_submissions(run_id) values($1)', [id])
      return 201
    }
    const n = s === 'double' ? 2 : s === 'concurrent' ? c.count : 1
    log(source, n > 1 ? 'Dispatching ' + n + ' writes' : 'Starting submission')
    if (s === 'offline' || s === 'refresh') {
      log(
        source,
        s === 'offline' ? 'Network unavailable (modelled)' : 'Client restarted (modelled)',
      )
      status = s === 'offline' ? 'Offline' : 'Draft lost'
      if (safe) {
        status = 'Draft retained'
        if (c.auto) {
          await write()
          status = 'Recovered'
          log(source, 'Submitted after simulated return')
        }
      }
    } else if (s === 'rollback') {
      try {
        await write(true)
      } catch (e) {
        if (!(e instanceof Error && e.message === 'Injected rollback')) throw e
      }
      log(source, 'Transaction rolled back')
      status = 'Rolled back'
      if (safe && c.auto) {
        await write()
        status = 'Recovered'
      }
    } else {
      if (s === 'slow') {
        log(source, 'Delaying ' + c.delay + ' ms')
        await pause(c.delay)
      }
      const codes = await Promise.all(Array.from({ length: n }, () => write()))
      const writes = codes.filter((x) => x === 201).length
      log(source, writes === 1 ? '1 new record committed' : writes + ' new records committed')
      if (s === 'lost') {
        log(source, 'Acknowledgement withheld after commit')
        status = 'Uncertain'
        await pause(c.delay)
        if (c.auto) {
          if (safe) {
            requests++
            const receipt = await lookup(owner, id)
            if (!receipt) throw Error('Missing receipt')
            log(source, 'Original receipt found by key')
            status = 'Recovered'
          } else {
            for (let i = 0; i < c.retries; i++) await write()
            log(source, 'Retried without a key')
            status = 'Retried'
          }
        }
      }
      if (s === 'changed') {
        const code = await write(false, true)
        status = code === 409 ? 'Conflict blocked' : 'Accepted change'
        log(source, 'Changed payload returned ' + code)
      }
    }
    const records = Number(
      (
        await pool.query(
          safe
            ? 'select count(*) from submissions where submission_key=$1 and owner_id=$2'
            : 'select count(*) from reference_submissions where run_id=$1',
          safe ? [id, owner] : [id],
        )
      ).rows[0].count,
    )
    if (records > 1) status = 'Duplicates'
    if (safe && n > 1 && records === 1) status = 'Protected'
    log(source, 'Verified ' + records + ' stored')
    return { records, status, requests, ms: Math.round(performance.now() - begin) }
  }
  const [standard, safe] = await Promise.all([run(false), run(true)])
  const outcome = { standard, safe }
  await pool.query(
    'insert into diagnostic_events(run_id,source,label,elapsed_ms) select $1,source,label,elapsed_ms from jsonb_to_recordset($2::jsonb) as x(source text,label text,elapsed_ms integer)',
    [id, JSON.stringify(events)],
  )
  await pool.query('update experiments set outcome=$2 where id=$1', [id, outcome])
  return { id, scenario: s, config: c, outcome, events, created_at: new Date().toISOString() }
}
