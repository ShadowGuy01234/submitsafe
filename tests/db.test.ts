import { expect, it, afterAll } from 'vitest'
import { makeApp } from '../src/api'
import { pool, submit, lookup } from '../src/db'
import { sample, scenarios, config } from '../src/shared'
import { experiment } from '../src/experiment'
const id = () => crypto.randomUUID(),
  owner = id(),
  app = makeApp()
const post = (key: string, data = sample) =>
  app.inject({
    method: 'POST',
    url: '/api/submissions',
    cookies: { ss_session: owner },
    payload: { key, data },
  })
afterAll(async () => {
  await app.close()
  await pool.end()
})
it('returns original receipt', async () => {
  const key = id(),
    r = await post(key),
    retry = await post(key)
  expect(r.statusCode).toBe(201)
  expect(retry.statusCode).toBe(200)
  expect(retry.json()).toEqual(r.json())
  expect((await post(key, { ...sample, name: 'Other' })).statusCode).toBe(409)
  expect((await app.inject('/api/submissions/' + key + '/status')).statusCode).toBe(404)
  expect((await app.inject('/api/receipts/' + r.json().receipt_id)).statusCode).toBe(404)
  const fresh = makeApp()
  expect(
    (
      await fresh.inject({
        url: '/api/submissions/' + key + '/status',
        cookies: { ss_session: owner },
      })
    ).json(),
  ).toEqual(r.json())
  await fresh.close()
})
it('rejects malformed fields', async () =>
  expect((await post(id(), { ...sample, name: '' })).statusCode).toBe(422))
it('isolates users', async () => {
  const k = id()
  await post(k)
  expect((await submit(id(), k, sample)).code).toBe(201)
})
it('aborted transactions leave no row', async () => {
  const k = id()
  await expect(submit(owner, k, sample, true)).rejects.toThrow('Injected')
  expect(await lookup(owner, k)).toBeUndefined()
})
it.each([2, 10, 50])('races %i HTTP writes', async (n) => {
  const k = id(),
    r = await Promise.all(Array.from({ length: n }, () => post(k)))
  expect(r.filter((x) => x.statusCode === 201)).toHaveLength(1)
  expect(new Set(r.map((x) => x.json().receipt_id)).size).toBe(1)
  expect(
    (await pool.query('select * from submissions where submission_key=$1', [k])).rowCount,
  ).toBe(1)
})
it.each(Object.keys(scenarios))('lab %s', async (scenario) => {
  const run = await experiment(owner, config.parse({ scenario, delay: 100 }), () => {})
  expect(run.outcome.safe.records).toBe(1)
  expect(JSON.stringify(run.events)).not.toContain(sample.email)
  if (['double', 'changed', 'concurrent', 'lost'].includes(scenario))
    expect(run.outcome.standard.records).toBeGreaterThan(1)
  expect((await app.inject('/api/experiments/' + run.id)).statusCode).toBe(404)
})
