import { useState } from 'react'
import { createSubmitSafe, type Confirmation } from './client'
export function Support() {
  const [key, change] = useState(() => sessionStorage.getItem('support-key') || crypto.randomUUID())
  const [message, set] = useState('The demo receipt needs a timestamp.'),
    [note, tell] = useState(''),
    [result, show] = useState<Confirmation>(),
    [busy, start] = useState(false)
  const api = createSubmitSafe<{ message: string }>({
    key,
    endpoint: '/api/support',
    sessionEndpoint: '/api/session',
  })
  async function run(check: boolean) {
    start(true)
    try {
      sessionStorage.setItem('support-key', key)
      const receipt = check ? await api.reconcile() : await api.submit({ message })
      if (typeof receipt === 'string')
        tell(
          receipt === 'conflict'
            ? 'Different message already recorded. Check the original receipt.'
            : 'Use 5 to 400 characters.',
        )
      else if (!receipt) tell('No receipt found. Keep the same key if you retry.')
      else {
        show(receipt)
        tell('Support receipt confirmed')
      }
    } catch {
      tell('Outcome unknown. Check the receipt before retrying.')
    } finally {
      start(false)
    }
  }
  return (
    <article className="box form">
      <h2>Support request</h2>
      <p>
        Second integration using the same client. Only a fingerprint is stored. No ticket is sent.
      </p>
      <label>
        Sample message
        <textarea rows={3} value={message} disabled={busy} onChange={(e) => set(e.target.value)} />
      </label>
      <div className="actions">
        <button disabled={busy} className="primary" onClick={() => run(false)}>
          Submit request
        </button>
        <button disabled={busy} onClick={() => run(true)}>
          Check receipt
        </button>
        <button
          disabled={busy}
          onClick={() => {
            sessionStorage.removeItem('support-key')
            change(crypto.randomUUID())
            tell('')
            show(undefined)
          }}
        >
          New request
        </button>
      </div>
      <p role="status">{note}</p>
      {result && <code>{result.receipt_id}</code>}
    </article>
  )
}
