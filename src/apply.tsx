import { useForm } from 'react-hook-form'
import { useEffect, useState, useRef } from 'react'
import { CheckCircle2, Download, ArrowRight } from 'lucide-react'
import { sample, schema, type FormData, type Receipt } from './shared'
import { save } from './lab'
import { createSubmission, storage, fields, type Draft } from './core'
const names = {
  name: 'Full name',
  email: 'Email',
  location: 'Location',
  university: 'University',
  year: 'Graduation year',
  skill: 'Primary skill',
  portfolio: 'Portfolio URL',
  github: 'GitHub URL',
  answer: 'Why do you want to join?',
}
const steps = ['Details', 'Experience', 'Questions', 'Review']
export function Apply() {
  const { register, getValues, reset, watch } = useForm<FormData>({ defaultValues: {} })
  const [key, setKey] = useState<string>(crypto.randomUUID()),
    [step, go] = useState(0),
    [status, set] = useState<
      | 'Loading'
      | 'Editing'
      | 'Submitting'
      | 'Checking receipt'
      | 'Unconfirmed'
      | 'Receipt recovered'
      | 'Application received'
    >('Loading'),
    [note, tell] = useState(''),
    [draft, offer] = useState<Draft>(),
    [receipt, confirm] = useState<Receipt>(),
    [consent, agree] = useState(false),
    [offline, pause] = useState(false),
    [drop, lose] = useState(false),
    [issue, show] = useState('')
  const client = createSubmission(key),
    lock = useRef(false)
  async function done(r: Receipt, recovered = false) {
    try {
      sessionStorage.setItem('receipt', r.receipt_id)
    } catch {}
    confirm(r)
    set(recovered ? 'Receipt recovered' : 'Application received')
    try {
      await storage('delete')
    } catch {
      tell('Clear site data to remove the draft.')
    }
  }
  async function recover(k: string) {
    set('Checking receipt')
    try {
      const r = await createSubmission(k).reconcile()
      if (r) return done(r, true)
      set('Unconfirmed')
      show(
        'No receipt found in this session. Restore and retry the same answers with the original key.',
      )
    } catch {
      set('Unconfirmed')
      show('Reconnect and check the receipt again.')
    }
  }
  useEffect(() => {
    storage('read')
      .then((v) => {
        if (v) {
          setKey(v.key)
          offer(v)
          if (v.pending) return recover(v.key)
        }
        if (!v) {
          const id = sessionStorage.getItem('receipt')
          if (id) {
            set('Checking receipt')
            return fetch('/api/receipts/' + id)
              .then(async (res) => {
                if (res.ok) {
                  confirm(await res.json())
                  set('Receipt recovered')
                } else set('Editing')
              })
              .catch(() => set('Editing'))
          }
        }
        set('Editing')
      })
      .catch(() => {
        set('Editing')
        tell('Storage unavailable. Enable browser storage to submit.')
      })
  }, [])
  useEffect(() => {
    if (status !== 'Editing' || draft) return
    let active = true
    const sub = watch((values, change) => {
      // reset() has no input name. Only persist user edits to approved fields.
      if (!change.name || !['university', 'year', 'skill', 'answer'].includes(change.name)) return
      if (![values.university, values.year, values.skill, values.answer].some(Boolean)) {
        storage('delete')
          .then(() => active && tell(''))
          .catch(() => tell('Storage unavailable'))
        return
      }
      client
        .saveDraft(values)
        .then(() => active && tell('Draft saved locally'))
        .catch(() => tell('Draft could not be saved'))
    })
    return () => {
      active = false
      sub.unsubscribe()
    }
  }, [key, status, draft])
  useEffect(() => {
    if (status !== 'Unconfirmed') return
    const cb = () => recover(key)
    window.addEventListener('online', cb)
    return () => window.removeEventListener('online', cb)
  }, [status, key])
  function edit(restore: boolean) {
    if (restore && draft) reset(draft.data)
    offer(undefined)
    set('Editing')
    show('')
    go(0)
    agree(false)
  }
  async function discard() {
    try {
      sessionStorage.removeItem('receipt')
    } catch {}
    try {
      await storage('delete')
    } catch {
      show('Unable to discard. Check browser storage and retry.')
      return
    }
    reset({
      name: '',
      email: '',
      location: '',
      university: '',
      year: '',
      skill: '',
      github: '',
      portfolio: '',
      answer: '',
    })
    setKey(crypto.randomUUID())
    confirm(undefined)
    tell('')
    edit(false)
  }
  async function advance() {
    if (lock.current) return
    show('')
    const values = getValues()
    if (step < 3) {
      for (const f of fields[step]) {
        if (!schema.shape[f].safeParse(values[f]).success) {
          show(
            'Check ' +
              names[f] +
              (f === 'answer'
                ? ' (12 characters minimum)'
                : f === 'github'
                  ? ' (https://github.com/…)'
                  : f === 'portfolio'
                    ? ' (HTTPS only)'
                    : ''),
          )
          return
        }
      }
      go(step + 1)
      return
    }
    const result = schema.safeParse(values)
    if (!result.success || !consent) {
      show('Check your answers and consent.')
      return
    }
    if (offline || !navigator.onLine) {
      show('Offline. Reconnect and submit again.')
      return
    }
    lock.current = true
    set('Submitting')
    try {
      await client.saveDraft(result.data, true)
    } catch {
      lock.current = false
      set('Editing')
      show('Unable to persist recovery key. Enable storage.')
      return
    }
    try {
      const r = await client.submit(result.data, drop)
      if (typeof r === 'string') {
        set('Editing')
        show(
          r === 'conflict'
            ? 'This key already has different answers. Discard to start over.'
            : 'Review invalid fields.',
        )
        return
      }
      await done(r)
    } catch {
      set('Checking receipt')
      await new Promise((r) => setTimeout(r, 800))
      await recover(key)
    } finally {
      lock.current = false
    }
  }
  if (receipt)
    return (
      <article className="box form">
        <CheckCircle2 className="green" />
        <h2>{status}</h2>
        <p>Original receipt · {new Date(receipt.created_at).toLocaleString()}</p>
        <code>{receipt.receipt_id}</code>
        <div className="actions">
          <button
            className="primary"
            onClick={() => save('receipt.json', JSON.stringify(receipt, null, 2))}
          >
            <Download />
            Download receipt
          </button>
          <button onClick={() => window.print()}>Print receipt</button>
          <button onClick={discard}>New application</button>
        </div>
      </article>
    )
  if (status !== 'Editing' || draft)
    return (
      <article className="box form" aria-live="polite">
        <h2>{status === 'Editing' ? 'Restore saved draft?' : status}</h2>
        <p>
          {issue ||
            'Only education, skill and written answer fields are saved locally. Contact details and links must be re-entered.'}
        </p>
        <div className="actions">
          {status === 'Unconfirmed' && <button onClick={() => recover(key)}>Check receipt</button>}
          {(status === 'Editing' || status === 'Unconfirmed') && (
            <>
              <button className="primary" onClick={() => edit(true)}>
                {draft ? 'Restore draft' : 'Review answers'}
              </button>
              <button onClick={discard}>Discard draft</button>
            </>
          )}
        </div>
      </article>
    )
  return (
    <article className="box form">
      <div className="spread">
        <b>Software Engineering Intern</b>
        <small aria-live="polite">{note}</small>
      </div>
      <div className="steps">
        {steps.map((v, i) => (
          <span key={i} className={i <= step ? 'current' : ''}>
            {i + 1} · {v}
          </span>
        ))}
      </div>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          advance()
        }}
      >
        {step < 3 ? (
          fields[step].map((f) => (
            <label key={f}>
              {names[f]}
              {f === 'answer' ? (
                <textarea rows={4} maxLength={1200} {...register(f)} />
              ) : (
                <input maxLength={f === 'year' ? 4 : f === 'skill' ? 60 : 120} {...register(f)} />
              )}
            </label>
          ))
        ) : (
          <>
            {Object.entries(names).map(([k, v]) => (
              <div className="spread review" key={k}>
                <small>{v}</small>
                <span>{getValues(k as keyof FormData)}</span>
              </div>
            ))}
            <label>
              <input type="checkbox" checked={consent} onChange={(e) => agree(e.target.checked)} />{' '}
              I’m submitting fictional data for this demo.
            </label>
          </>
        )}
        {issue && <p role="alert">{issue}</p>}
        <div className="spread">
          <button type="button" onClick={() => (step ? go(step - 1) : discard())}>
            {step ? 'Back' : 'Discard draft'}
          </button>
          <button className="primary">
            {step === 3 ? 'Submit application' : 'Continue'}
            <ArrowRight />
          </button>
        </div>
      </form>
      <div className="actions">
        <button
          onClick={() => {
            reset(sample)
            client
              .saveDraft(sample)
              .then(() => tell('Draft saved locally'))
              .catch(() => tell('Storage unavailable'))
            show('')
          }}
        >
          Fill sample data
        </button>
        <button aria-pressed={offline} onClick={() => pause(!offline)}>
          {offline ? 'Reconnect' : 'Go offline'}
        </button>
        <button aria-pressed={drop} onClick={() => lose(!drop)}>
          Ignore response {drop ? '· on' : ''}
        </button>
      </div>
      <p className="fine">
        Use fictional data. Education, skill and answer drafts expire after 24 hours. “Ignore
        response” discards a successful reply in this client. “Go offline” pauses submission.
      </p>
    </article>
  )
}
