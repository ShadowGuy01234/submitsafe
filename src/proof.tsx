import { useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import type { Run, EventRow } from './shared'
export function Sequence({ events }: { events: EventRow[] }) {
  const still = useReducedMotion()
  const rows = events.filter((e) => e.source === 'SubmitSafe')
  if (!rows.length) return null
  return (
    <div className="sequence" aria-label="Protected operations in order">
      <div className="lanes">
        <span>Client</span>
        <span>API</span>
        <span>PostgreSQL</span>
      </div>
      {rows.map((row, i) => {
        const reverse = /committed|receipt|withheld|rolled back|Verified/i.test(row.label)
        const lost = row.label.includes('withheld')
        const data = /committed|rolled back|Verified/i.test(row.label)
        return (
          <motion.div
            key={i}
            className={'signal' + (lost ? ' lost' : '')}
            initial={still ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.09 }}
          >
            <div className={(data ? 'right ' : '') + (reverse ? 'reverse' : '')}>
              {lost ? '×' : reverse ? '◀' : '▶'}
            </div>
            <span>
              {row.label} · +{row.elapsed_ms} ms
            </span>
          </motion.div>
        )
      })}
    </div>
  )
}
export function Proof({ run }: { run: Run }) {
  const [data, set] = useState<string[]>([])
  if (!run.outcome) return null
  const { safe, standard } = run.outcome
  return (
    <>
      <div className="countGrid">
        {[standard, safe].map((v, i) => (
          <div key={i}>
            <b>{i ? 'SubmitSafe' : 'Standard'}</b>
            <div>
              <strong>{v.records}</strong> {v.records === 1 ? 'row' : 'rows'}
            </div>
            <h3>{v.status}</h3>
            <small>
              {v.requests} ops · {v.ms} ms
            </small>
          </div>
        ))}
      </div>
      {safe.status === 'Recovered' && run.scenario === 'lost' && (
        <p className="explain">
          The first write committed. Looking up its receipt avoided{' '}
          {standard.records - safe.records} extra{' '}
          {standard.records - safe.records === 1 ? 'write' : 'writes'}.
        </p>
      )}
      <details
        onToggle={async (e) => {
          if (!e.currentTarget.open) return
          try {
            const r = await fetch('/api/experiments/' + run.id + '/proof')
            if (!r.ok) throw Error()
            const result = await r.json()
            set([
              'Standard · ' + (result.standard.join(', ') || 'No rows'),
              'SubmitSafe · ' + (result.safe.join(', ') || 'No rows'),
            ])
          } catch {
            set(['Records unavailable or expired.'])
          }
        }}
      >
        <summary>Inspect database evidence</summary>
        <p>Live query · first eight characters of each row ID</p>
        {data.map((v) => (
          <code key={v}>{v}</code>
        ))}
      </details>
      <details open={run.scenario === 'lost'}>
        <summary>Protected path</summary>
        <Sequence events={run.events} />
      </details>
    </>
  )
}
