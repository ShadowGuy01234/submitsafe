import { z } from 'zod'
export const schema = z
  .object({
    name: z.string().trim().min(2).max(80),
    email: z.email().max(180),
    location: z.string().trim().min(2).max(80),
    university: z.string().trim().min(2).max(120),
    year: z.string().regex(/^20[0-9]{2}$/),
    skill: z.string().trim().min(2).max(60),
    portfolio: z.url({ protocol: /^https$/ }).max(240),
    github: z.url({ hostname: /^github\.com$/, protocol: /^https$/ }).max(240),
    answer: z.string().trim().min(12).max(1200),
  })
  .strict()
export type FormData = z.infer<typeof schema>
export const sample: FormData = {
  name: 'Riya Sen',
  email: 'riya@example.com',
  location: 'Pune',
  university: 'Example University',
  year: '2027',
  skill: 'TypeScript',
  portfolio: 'https://example.com',
  github: 'https://github.com/example',
  answer: 'I like investigating failures and turning them into regression tests.',
}
export const scenarios = {
  lost: 'Lost response',
  double: 'Double click',
  concurrent: 'Concurrent requests',
  slow: 'Slow network',
  offline: 'Offline submit',
  refresh: 'Page reload',
  changed: 'Changed answers',
  rollback: 'Server failure',
  normal: 'Normal submission',
}
export type Scenario = keyof typeof scenarios
export const config = z.object({
  scenario: z.enum(Object.keys(scenarios) as [Scenario, ...Scenario[]]),
  count: z.number().int().min(2).max(50).default(10),
  delay: z.number().int().min(100).max(4000).default(800),
  retries: z.number().int().min(1).max(3).default(1),
  auto: z.boolean().default(true),
})
export type Config = z.infer<typeof config>
export type Receipt = { receipt_id: string; created_at: string }
export type EventRow = { label: string; source: string; elapsed_ms: number }
export type Result = { records: number; requests: number; ms: number; status: string }
export type Run = {
  id: string
  scenario: Scenario
  created_at: string
  config: Config
  outcome: { standard: Result; safe: Result } | null
  events: EventRow[]
}
