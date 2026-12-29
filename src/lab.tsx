import { Proof, Sequence } from './proof'
import { useState, useEffect } from 'react'
import {
  ArrowRight,
  Play,
  SlidersHorizontal,
  Download,
  Copy,
  RotateCcw,
  Search,
  CheckCircle2,
  AlertTriangle,
  Activity,
  LoaderCircle,
} from 'lucide-react'
import { motion } from 'motion/react'
import { scenarios, config, type Config, type Run, type EventRow, type Scenario } from './shared'
export function save(name: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
export const descriptions: Record<Scenario, string> = {
  lost: 'Commit the application, then withhold the reply. Compare a blind retry with a receipt lookup.',
  double: 'Send two writes at once, as if the applicant clicked twice.',
  concurrent: 'Race multiple writes against one submission key. Count the records in PostgreSQL.',
  slow: 'Delay the write and watch both implementations wait for confirmation.',
  offline: 'Model an offline attempt and reconnect. Try real browser recovery in the application.',
  refresh:
    'Model losing the page before submit. The application lets you test actual IndexedDB restoration.',
  changed: 'Reuse a key after changing an answer. The original submission should stay intact.',
  rollback: 'Roll back the first insert before commit, then try a safe retry.',
  normal: 'Submit once with a stable connection to establish a baseline.',
}
function Timeline({ events }: { events: EventRow[] }) {
  return (
    <div className="timeline" aria-live="polite">
      {events.map((e, i) => (
        <div key={i}>
          <code>+{e.elapsed_ms} ms</code>
          <strong className={e.source === 'SubmitSafe' ? 'green' : ''}>{e.source}</strong>
          <span>{e.label}</span>
        </div>
      ))}
    </div>
  )
}
function Report({ run }: { run: Run }) {
  const [copied, copy] = useState('')
  if (!run.outcome) return null
  const md = [
    '# ' + scenarios[run.scenario],
    run.id + ' · ' + run.created_at,
    JSON.stringify(run.config),
    ...Object.entries(run.outcome).map(
      ([k, v]) =>
        k +
        ' · ' +
        v.status +
        ' · ' +
        v.records +
        ' records · ' +
        v.requests +
        ' operations · ' +
        v.ms +
        ' ms',
    ),
    ...run.events.map((e) => '- ' + e.elapsed_ms + ' ms / ' + e.source + ' / ' + e.label),
  ].join('\n\n')
  return (
    <div>
      <Proof run={run} />
      <div className="spread">
        <h3>Event timeline</h3>
        <code>{run.id.slice(0, 8)}</code>
      </div>
      <Timeline events={run.events} />
      <div className="actions">
        <button onClick={() => save(run.id + '.json', JSON.stringify(run, null, 2))}>
          <Download />
          JSON
        </button>
        <button onClick={() => save(run.id + '.md', md)}>Markdown</button>
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(md)
              copy('Copied')
            } catch {
              copy('Use download')
            }
          }}
        >
          <Copy />
          {copied || 'Copy report'}
        </button>
        <a className="btn" href={'/lab?run=' + run.id}>
          <RotateCcw />
          Replay
        </a>
      </div>
    </div>
  )
}
export function Lab({
  compact = false,
  display,
}: {
  compact?: boolean
  display?: (phase: string) => void
}) {
  const [c, set] = useState(config.parse({ scenario: 'lost' })),
    [advanced, toggle] = useState(false),
    [busy, start] = useState(false),
    [events, append] = useState<EventRow[]>([]),
    [run, finish] = useState<Run>(),
    [error, warn] = useState('')
  useEffect(() => {
    if (!display) return
    const committed = events.some((e) => e.source === 'SubmitSafe' && e.label.includes('committed'))
    display(
      c.scenario !== 'lost'
        ? ''
        : busy
          ? committed
            ? 'checking'
            : 'writing'
          : run?.outcome?.safe.status === 'Recovered'
            ? 'recovered'
            : '',
    )
  }, [busy, events, c.scenario, run, display])
  const update = (v: Partial<Config>) => {
    set({ ...c, ...v })
    finish(undefined)
    append([])
    warn('')
  }
  async function execute(opts = c) {
    start(true)
    finish(undefined)
    append([])
    warn('')
    try {
      const res = await fetch('/api/experiments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(opts),
      })
      if (!res.ok || !res.body)
        throw Error(
          res.status === 429
            ? 'Rate limit reached. Retry in one minute.'
            : 'Experiment unavailable. Check the connection and settings.',
        )
      const stream = res.body.pipeThrough(new TextDecoderStream()).getReader()
      let text = '',
        done = false
      while (true) {
        const part = await stream.read()
        if (part.done) break
        text += part.value
        const lines = text.split('\n')
        text = lines.pop()!
        for (const line of lines) {
          const x = JSON.parse(line)
          if (x.row) append((prev) => prev.concat(x.row))
          if (x.run) {
            finish(x.run)
            done = true
          }
        }
      }
      if (!done) throw Error('Incomplete run. Check diagnostics before retrying.')
    } catch (e) {
      warn((e as Error).message)
    } finally {
      start(false)
    }
  }
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('run')
    if (id)
      fetch('/api/experiments/' + encodeURIComponent(id))
        .then((r) => r.json())
        .then((r) => {
          const opts = config.parse(r.config)
          set(opts)
          execute(opts)
        })
        .catch(() => warn('Run unavailable in this session.'))
  }, [])
  const choices = Object.entries(scenarios)
  return (
    <section id="experiment" className={'lab ' + (compact ? 'compact' : 'full')}>
      {!compact && (
        <aside>
          <div className="eyebrow">Scenarios</div>
          {choices.map(([k, v], i) => (
            <button
              key={k}
              disabled={busy}
              className={k === c.scenario ? 'chosen' : ''}
              onClick={() => update({ scenario: k as Scenario })}
            >
              <code>0{i + 1}</code>
              {v}
            </button>
          ))}
        </aside>
      )}
      <article className="box">
        <div className="spread">
          <div className="eyebrow">
            <span className="dot" /> {busy ? 'Running experiment' : 'Interactive experiment'}
          </div>
          {compact ? (
            <a href="/lab">
              All scenarios <ArrowRight />
            </a>
          ) : (
            <button disabled={busy} onClick={() => toggle(!advanced)}>
              <SlidersHorizontal />
              Controls
            </button>
          )}
        </div>
        <div className="spread labtitle">
          {compact ? (
            <select
              aria-label="Scenario"
              disabled={busy}
              value={c.scenario}
              onChange={(e) => update({ scenario: e.target.value as Scenario })}
            >
              {choices.map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          ) : (
            <>
              <h2 className="wideOnly">{scenarios[c.scenario]}</h2>
              <select
                className="mobileOnly"
                disabled={busy}
                aria-label="Choose scenario"
                value={c.scenario}
                onChange={(e) => update({ scenario: e.target.value as Scenario })}
              >
                {choices.map(([value, title]) => (
                  <option key={value} value={value}>
                    {title}
                  </option>
                ))}
              </select>
            </>
          )}
          <button className="primary" disabled={busy} onClick={() => execute()}>
            {busy ? <LoaderCircle className="animate-spin" /> : <Play fill="currentColor" />}
            {busy ? 'Running…' : 'Run experiment'}
          </button>
        </div>
        <p>{descriptions[c.scenario]}</p>
        {advanced && (
          <fieldset disabled={busy} className="controls">
            {(['count', 'delay', 'retries'] as const).map((k, i) => (
              <label key={k}>
                {['Concurrent writes', 'Delay (ms)', 'Blind retries'][i]} · {c[k]}
                <input
                  type="range"
                  value={c[k]}
                  min={[2, 100, 1][i]}
                  max={[50, 4000, 3][i]}
                  step={i === 1 ? 100 : 1}
                  onChange={(e) => update({ [k]: +e.target.value })}
                />
              </label>
            ))}
            <label>
              <input
                type="checkbox"
                checked={c.auto}
                onChange={(e) => update({ auto: e.target.checked })}
              />{' '}
              Automatic recovery
            </label>
          </fieldset>
        )}
        {error && <p role="alert">{error}</p>}
        {!busy && !run && (
          <div className="duo preview">
            <div>
              <Activity />
              Standard<span>Direct write</span>
            </div>
            <div>
              <CheckCircle2 />
              SubmitSafe<span>Keyed write</span>
            </div>
          </div>
        )}
        {busy && (
          <>
            <Sequence events={events} />
            <Timeline events={events} />
          </>
        )}
        {run && (
          <motion.div initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }}>
            <Report run={run} />
          </motion.div>
        )}
      </article>
    </section>
  )
}
export function Diagnostics() {
  const [runs, set] = useState<Run[]>([]),
    [run, view] = useState<Run>(),
    [q, search] = useState(''),
    [status, filter] = useState(''),
    [kind, select] = useState(''),
    [error, warn] = useState('')
  async function open(id: string) {
    try {
      const res = await fetch('/api/experiments/' + id)
      if (!res.ok) throw Error()
      view(await res.json())
    } catch {
      warn('Report unavailable')
    }
  }
  useEffect(() => {
    fetch('/api/experiments')
      .then((r) => r.json())
      .then((x) => {
        if (!Array.isArray(x)) throw Error()
        set(x)
        if (x.length) open(x[0].id)
      })
      .catch(() => warn('Unable to load history.'))
  }, [])
  const rows = runs.filter(
    (r) =>
      r.id.includes(q) &&
      (!status || r.outcome?.safe.status === status) &&
      (!kind || r.scenario === kind),
  )
  return (
    <div className="box">
      <div className="actions">
        <Search />
        <input
          placeholder="Search run ID"
          aria-label="Search run ID"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select aria-label="Status" onChange={(e) => filter(e.target.value)}>
          <option value="">All statuses</option>
          {[...new Set(runs.map((r) => r.outcome?.safe.status))].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <select aria-label="Scenario" onChange={(e) => select(e.target.value)}>
          <option value="">All scenarios</option>
          {Object.entries(scenarios).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="history">
        {rows.map((r) => (
          <button
            key={r.id}
            className={run?.id === r.id ? 'chosen' : ''}
            onClick={() => open(r.id)}
          >
            <code>{r.id.slice(0, 8)}</code>
            {scenarios[r.scenario]}
            <span>{r.outcome?.safe.status}</span>
            <small>{new Date(r.created_at).toLocaleString()}</small>
          </button>
        ))}
      </div>
      {!rows.length && (
        <p>
          No matching experiments. <a href="/lab">Open failure lab →</a>
        </p>
      )}
      {run && rows.some((r) => r.id === run.id) && <Report key={run.id} run={run} />}
    </div>
  )
}
