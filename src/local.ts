import { makeApp } from './api.js'
import serve from '@fastify/static'
import { resolve } from 'node:path'
const app = makeApp()
app.register(serve, { root: resolve('dist') })
app.setNotFoundHandler((req, res) =>
  req.url.startsWith('/api/') ? res.code(404).send({}) : res.sendFile('index.html'),
)
await app.listen({ port: Number(process.env.PORT || 4173), host: '127.0.0.1' })
