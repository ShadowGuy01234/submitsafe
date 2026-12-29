import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import limit from '@fastify/rate-limit'
import { PassThrough } from 'node:stream'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { pool, submit, lookup, prune } from './db.js'
import { schema, config } from './shared.js'
import { experiment } from './experiment.js'
declare module 'fastify' {
  interface FastifyRequest {
    owner: string
  }
}
export function makeApp() {
  const app = Fastify({ bodyLimit: 8192 })
  app.register(cookie)
  app.register(limit, {
    allowList: (req) => !req.url.startsWith('/api/'),
    max: 120,
    timeWindow: '1 minute',
  })
  app.addHook('onRequest', async (req, res) => {
    if (!req.url.startsWith('/api/')) return
    res.header('Cache-Control', 'no-store')
    if (req.headers['sec-fetch-site'] === 'cross-site' && req.url.startsWith('/api'))
      return res.code(403).send({})
    const existing = z.uuid().safeParse(req.cookies.ss_session)
    req.owner = existing.success ? existing.data : randomUUID()
    if (!existing.success)
      res.setCookie('ss_session', req.owner, {
        httpOnly: true,
        sameSite: 'lax',
        secure: !!process.env.VERCEL,
        path: '/',
        maxAge: 172800,
      })
  })
  app.setErrorHandler((err, req, res) => {
    const status = (err as { statusCode?: number }).statusCode || 503
    res
      .code(status)
      .send({ error: status === 429 ? 'Slow down and retry in a minute' : 'Request unavailable' })
  })
  app.get('/api/session', async () => ({ ready: true }))
  app.post('/api/support', async (req, res) => {
    const input = z
      .object({
        key: z.uuid(),
        data: z.object({ message: z.string().trim().min(5).max(400) }).strict(),
      })
      .strict()
      .safeParse(req.body)
    if (!input.success) return res.code(422).send({})
    const result = await submit(req.owner, input.data.key, input.data.data)
    return res.code(result.code).send(result.body)
  })
  app.get<{ Params: { key: string } }>('/api/support/:key/status', async (req, res) => {
    const row =
      z.uuid().safeParse(req.params.key).success && (await lookup(req.owner, req.params.key))
    return row || res.code(404).send({})
  })
  app.get<{ Params: { id: string } }>('/api/experiments/:id/proof', async (req, res) => {
    const { id } = req.params
    if (!z.uuid().safeParse(id).success) return res.code(404).send({})
    const data = await pool.query(
      `select array(select left(r.id::text,8) from reference_submissions r where r.run_id=e.id) as standard,
    array(select left(s.id::text,8) from submissions s where s.owner_id=e.owner_id and s.submission_key=e.id) as safe
    from experiments e where e.id=$1 and e.owner_id=$2`,
      [id, req.owner],
    )
    return data.rows[0] || res.code(404).send({})
  })
  app.get('/api/health', async () => {
    await pool.query('select 1')
    return { ok: true }
  })
  app.post('/api/submissions', async (req, res) => {
    const input = z.object({ key: z.uuid(), data: schema }).strict().safeParse(req.body)
    if (!input.success) return res.code(422).send({ error: 'Invalid fields' })
    const { key, data } = input.data
    const result = await submit(req.owner, key, data)
    return res.code(result.code).send(result.body)
  })
  app.get<{ Params: { key: string } }>('/api/submissions/:key/status', async (req, res) => {
    const receipt =
      z.uuid().safeParse(req.params.key).success && (await lookup(req.owner, req.params.key))
    return receipt || res.code(404).send({})
  })
  app.get<{ Params: { id: string } }>('/api/receipts/:id', async (req, res) => {
    const receipt =
      z.uuid().safeParse(req.params.id).success &&
      (
        await pool.query(
          'select receipt_id,created_at from submissions where owner_id=$1 and receipt_id=$2',
          [req.owner, req.params.id],
        )
      ).rows[0]
    return receipt || res.code(404).send({})
  })
  app.post(
    '/api/experiments',
    { config: { rateLimit: { max: 15, timeWindow: '1 minute' } } },
    async (req, res) => {
      const input = config.safeParse(req.body)
      if (!input.success) return res.code(422).send({})
      await prune()
      const stream = new PassThrough()
      void experiment(req.owner, input.data, (row) => stream.write(JSON.stringify({ row }) + '\n'))
        .then((run) => stream.end(JSON.stringify({ run }) + '\n'))
        .catch(() => stream.end('{"error":true}\n'))
      return res.type('application/x-ndjson').send(stream)
    },
  )
  app.get(
    '/api/experiments',
    async (req) =>
      (
        await pool.query(
          'select id,scenario,created_at,config,outcome from experiments where owner_id=$1 and outcome is not null order by created_at desc limit 50',
          [req.owner],
        )
      ).rows,
  )
  for (const suffix of ['', '/events'])
    app.get<{ Params: { id: string } }>('/api/experiments/:id' + suffix, async (req, res) => {
      const { id } = req.params
      if (!z.uuid().safeParse(id).success) return res.code(404).send({})
      const row = (
        await pool.query(
          'select id,scenario,created_at,config,outcome from experiments where id=$1 and owner_id=$2',
          [id, req.owner],
        )
      ).rows[0]
      if (!row) return res.code(404).send({})
      const events = (
        await pool.query(
          'select source,label,elapsed_ms from diagnostic_events where run_id=$1 order by id',
          [id],
        )
      ).rows
      return suffix ? events : { ...row, events }
    })
  return app
}
