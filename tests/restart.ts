import { spawn } from 'node:child_process'
import { setTimeout as wait } from 'node:timers/promises'
import { strict as assert } from 'node:assert'
import { sample } from '../src/shared'
import { once } from 'node:events'
const base = 'http://127.0.0.1:4478/api/'
async function boot() {
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/local.ts'], {
    env: { ...process.env, PORT: '4478' },
    stdio: 'inherit',
  })
  for (let i = 0; i < 150; i++) {
    await wait(200)
    if (child.exitCode !== null) throw Error('Process exited')
    try {
      if ((await fetch(base + 'health')).ok) return child
    } catch {}
  }
  child.kill()
  throw Error('Startup timed out')
}
const key = crypto.randomUUID()
const first = await boot()
let cookie = '',
  id = ''
try {
  const r = await fetch(base + 'submissions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ key, data: sample }),
  })
  assert.equal(r.status, 201)
  cookie = r.headers.get('set-cookie')!.split(';')[0]
  id = (await r.json()).receipt_id
} finally {
  first.kill()
  await once(first, 'exit')
}
const second = await boot()
try {
  const r = await fetch(base + 'submissions/' + key + '/status', { headers: { cookie } })
  assert.equal((await r.json()).receipt_id, id)
  console.log('Original receipt confirmed after process restart')
} finally {
  second.kill()
}
