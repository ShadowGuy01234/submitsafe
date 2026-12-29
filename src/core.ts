import { schema, type FormData, type Receipt } from './shared'
import { z } from 'zod'
export const fields = [
  ['name', 'email', 'location'],
  ['university', 'year', 'skill'],
  ['portfolio', 'github', 'answer'],
] as const
const safeFields = schema
  .pick({ university: true, year: true, skill: true, answer: true })
  .partial()
const draft = z.object({ at: z.number(), key: z.uuid(), pending: z.boolean(), data: safeFields })
export type Draft = z.infer<typeof draft>
export function pack(key: string, pending: boolean, data: Partial<FormData>): Draft {
  const { university, year, skill, answer } = data
  return { key, pending, at: Date.now(), data: { university, year, skill, answer } }
}
export function unpack(raw: unknown) {
  const value = draft
    .extend({
      data: z
        .object({
          university: z.string().max(120),
          year: z.string().max(4),
          skill: z.string().max(60),
          answer: z.string().max(1200),
        })
        .partial(),
    })
    .safeParse(raw)
  return value.success &&
    (value.data.pending || Object.values(value.data.data).some(Boolean)) &&
    Date.now() - value.data.at < 86400000
    ? value.data
    : undefined
}
export const storage = (op: 'read' | 'save' | 'delete', v?: Draft) =>
  new Promise<Draft | undefined>((resolve, reject) => {
    const req = indexedDB.open('submitsafe', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('drafts')
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction('drafts', 'readwrite'),
        s = tx.objectStore('drafts')
      const task =
        op === 'save'
          ? s.put(v, 'current')
          : op === 'delete'
            ? s.delete('current')
            : s.get('current')
      if (op === 'read')
        task.onsuccess = () => {
          if (task.result && !unpack(task.result)) s.delete('current')
        }
      tx.oncomplete = () => {
        db.close()
        resolve(op === 'read' ? unpack(task.result) : undefined)
      }
      tx.onabort = () => {
        db.close()
        reject(tx.error)
      }
    }
  })
export function createSubmission(key: string) {
  return {
    saveDraft: (data: Partial<FormData>, pending = false) =>
      storage('save', pack(key, pending, data)),
    async submit(data: FormData, interrupt = false): Promise<Receipt | 'conflict' | 'invalid'> {
      const session = await fetch('/api/health', { signal: AbortSignal.timeout(12000) })
      if (!session.ok) throw Error('No session')
      const r = await fetch('/api/submissions', {
        method: 'POST',
        body: JSON.stringify({ key, data }),
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(12000),
      })
      if (r.status === 409) return 'conflict'
      if (r.status === 422) return 'invalid'
      if (!r.ok || interrupt) throw Error('Unconfirmed')
      return r.json()
    },
    async reconcile(): Promise<Receipt | undefined> {
      const r = await fetch('/api/submissions/' + key + '/status', {
        signal: AbortSignal.timeout(10000),
      })
      if (r.status === 404) return
      if (!r.ok) throw Error('Unavailable')
      return r.json()
    },
  }
}
