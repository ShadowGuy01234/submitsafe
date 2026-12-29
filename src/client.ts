// Framework-independent transport. Persist the key before the first attempted write.
export interface Confirmation {
  receipt_id: string
  created_at: string
}
let ready: Promise<void> | undefined
function session(url: string) {
  if (!ready)
    ready = fetch(url, { signal: AbortSignal.timeout(12000) })
      .then((r) => {
        if (!r.ok) throw Error('No session')
      })
      .catch((e) => {
        ready = undefined
        throw e
      })
  return ready
}
export function createSubmitSafe<T>({
  key,
  endpoint,
  sessionEndpoint,
}: {
  key: string
  endpoint: string
  sessionEndpoint?: string
}) {
  async function receipt(r: Response): Promise<Confirmation> {
    const row = await r.json()
    if (typeof row?.receipt_id !== 'string' || !Number.isFinite(Date.parse(row.created_at)))
      throw Error('Invalid receipt')
    return row
  }
  return {
    async submit(data: T, interrupt = false): Promise<Confirmation | 'conflict' | 'invalid'> {
      // Establish a cookie before a possibly interrupted first write. Reuse it across retries.
      if (sessionEndpoint) await session(sessionEndpoint)
      const r = await fetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({ key, data }),
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(12000),
      })
      if (r.status === 409) return 'conflict'
      if (r.status === 422) return 'invalid'
      if (!r.ok || interrupt) throw Error('Unconfirmed')
      return receipt(r)
    },
    async reconcile() {
      const r = await fetch(endpoint + '/' + encodeURIComponent(key) + '/status', {
        signal: AbortSignal.timeout(10000),
      })
      if (r.status === 404) return
      if (!r.ok) throw Error('Unavailable')
      return receipt(r)
    },
  }
}
