import { makeApp } from '../src/api.js'
import type { IncomingMessage, ServerResponse } from 'node:http'
const app = makeApp()
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await app.ready()
  app.server.emit('request', req, res)
}
