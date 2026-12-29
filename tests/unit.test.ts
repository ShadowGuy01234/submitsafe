import { it, expect, vi } from 'vitest'
import { schema, sample, config } from '../src/shared'
import { pack, unpack, createSubmission, storage } from '../src/core'
const key = crypto.randomUUID()
for (const [k, v] of Object.entries({
  email: 'oops',
  name: '',
  location: '',
  year: '29',
  github: 'https://github.com.other.com',
  portfolio: 'http://invalid.com',
  answer: 'short',
  university: '',
  skill: '',
  secret: 'no',
}))
  it('rejects invalid ' + k, () =>
    expect(schema.safeParse({ ...sample, [k]: v }).success).toBe(false),
  )
for (const k of ['name', 'email', 'github', 'portfolio', 'location'])
  it('omits ' + k, () => expect(pack(key, true, sample).data).not.toHaveProperty(k))
it('preserves pending key', () =>
  expect(unpack(pack(key, true, sample))).toMatchObject({
    pending: true,
    key,
    data: { answer: sample.answer },
  }))
it('expired draft', () => expect(unpack({ ...pack(key, false, sample), at: 0 })).toBeUndefined())
it('corrupt draft', () => expect(unpack({ data: 'bad' })).toBeUndefined())
it('storage unavailable', async () => await expect(storage('read')).rejects.toThrow())
it('rejects oversized experiments', () =>
  expect(config.safeParse({ scenario: 'concurrent', count: 51 }).success).toBe(false))
it('does not accept unknown faults', () =>
  expect(config.safeParse({ scenario: 'other' }).success).toBe(false))
it('retains key across network failures', async () => {
  const fn = vi.fn(async (...args: any[]) => {
    if (args[0] === '/api/session') return { ok: true }
    throw Error('offline')
  })
  vi.stubGlobal('fetch', fn)
  try {
    const client = createSubmission(key)
    for (let i = 0; i < 2; i++) await expect(client.submit(sample)).rejects.toThrow()
    expect(
      fn.mock.calls
        .filter((c) => c[0] === '/api/submissions')
        .map((c) => JSON.parse(c[1].body).key),
    ).toEqual([key, key])
  } finally {
    vi.unstubAllGlobals()
  }
})
