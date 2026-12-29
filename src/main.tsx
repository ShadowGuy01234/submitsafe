import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUpRight,
  ArrowRight,
  ShieldCheck,
  FlaskConical,
  BookOpen,
  Activity,
  FileCheck2,
} from 'lucide-react'
import { Lab, Diagnostics } from './lab'
import { Support } from './support'
import { Apply } from './apply'
import '@fontsource-variable/manrope'
import '@fontsource-variable/geist'
import './style.css'
import './review.css'
import metrics from './metrics.json'
const repo = 'https://github.com/ShadowGuy01234/submitsafe'
const nav = ['Overview', 'Failure lab', 'Application', 'Diagnostics', 'Docs']
const paths = ['/', '/lab', '/apply', '/diagnostics', '/docs', '/support']
const page = Math.max(0, paths.indexOf(location.pathname))
function Drawing({ phase }: { phase: string }) {
  return (
    <svg
      className={'drawing ' + phase}
      viewBox="0 0 540 367"
      role="img"
      aria-label="A request reaches the database. Its response is lost, then a receipt is recovered."
    >
      <defs>
        <pattern id="dots" width="15" height="15" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r=".95" fill="#b9cfc3" />
        </pattern>
        <linearGradient id="side">
          <stop stopColor="#00986c" />
          <stop offset="1" stopColor="#00573f" />
        </linearGradient>
        <linearGradient id="top" x2="0.8" y2="1">
          <stop stopColor="#e3fff0" />
          <stop offset="1" stopColor="#64d9ae" />
        </linearGradient>
      </defs>
      <rect width="540" height="367" fill="url(#dots)" />
      <g stroke="#134b3c" strokeWidth="1.6" strokeLinejoin="round">
        <path
          d="M121 213L300 109 419 177M97 199L287 89 434 174M128 234L317 126 401 177"
          fill="none"
          strokeDasharray="5 5"
          stroke="#6fa391"
        />
        <path
          className="wire"
          d="M119 212L299 109 418 178"
          stroke="#009969"
          strokeWidth="4"
          fill="none"
          strokeDasharray="9 38"
        />
        <path d="M150 244L283 321 444 228" fill="none" stroke="#07845f" strokeWidth="2" />
        <path
          className="wire"
          d="M444 228L283 321 150 244"
          fill="none"
          stroke="#18c28a"
          strokeWidth="6"
          strokeDasharray="13 280"
        />
        <g transform="translate(414 165)">
          {[39, 15, -9].map((y, i) => (
            <g key={i} transform={'translate(0 ' + y + ')'}>
              <path d="M-85 0v18L0 65 85 18V0" fill="url(#side)" />
              <path d="M-85 0L0 -47 85 0 0 47Z" fill="url(#top)" />
              <path d="M0 47V65M-68 19l17 9" stroke="#83f1bd" />
              <circle cx="68" cy="18" r="3.3" fill="#b1feda" />
            </g>
          ))}
          <g transform="translate(0 -10) scale(1 .55)">
            <path d="M-32 -23v45c0 24 64 24 64 0v-45" fill="#00835f" />
            <ellipse cy="-23" rx="32" ry="15" fill="white" />
            <path d="M-32 -3c0 24 64 24 64 0" stroke="white" fill="none" />
          </g>
        </g>
        <g transform="translate(114 211)">
          <path d="M-84 0v14L0 62 84 14V0" fill="#c7ded3" />
          <path d="M-84 0L0 -48 84 0 0 48Z" fill="white" />
          <path d="M-43 -18V-130L-35 -135 50 -86V26L42 31Z" fill="#96d9bc" />
          <path d="M-43 -18V-130L42 -81V31Z" fill="#fff" />
          <path
            d="M-43 -106L42 -57M-30 -81L14 -56M-30 -64L26 -32M-30 -48L-7 -35"
            strokeWidth="4"
            stroke="#659e87"
          />
          <circle cx="-30" cy="-111" r="3" fill="#00a472" />
          <circle cx="-19" cy="-105" r="3" fill="#00a472" />
          <path d="M2 -30L30 -14V0L2 -16Z" fill="#00976c" />
        </g>
        <g transform="translate(270 163)">
          <circle r="17" stroke="#ba502a" fill="#ffefe0" />
          <path d="M-5 -5L5 5M-5 5L5 -5" stroke="#bd4925" strokeWidth="3" />
        </g>
        <g transform="translate(288 279)">
          <path d="M-31 -34L0 -44 31 -34V-4Q30 21 0 39Q-30 21 -31 -4Z" fill="#007e57" />
          <path d="M-13 -4L-3 6 15 -13" stroke="white" strokeWidth="5" fill="none" />
        </g>
      </g>
      <g
        fontSize="11"
        fill="#185244"
        textAnchor="middle"
        letterSpacing="1.2"
        fontFamily="monospace"
      >
        <text x="114" y="302">
          CLIENT
        </text>
        <text x="417" y="289">
          {phase === 'writing'
            ? 'WRITING'
            : phase === 'checking' || phase === 'recovered'
              ? 'COMMITTED'
              : 'DATABASE'}
        </text>
        <text x="288" y="350">
          {phase === 'checking' ? 'CHECKING' : phase === 'recovered' ? 'RECOVERED' : 'RECEIPT'}
        </text>
        <text x="270" y="199" fill="#99452a">
          LOST REPLY
        </text>
      </g>
    </svg>
  )
}
function Home() {
  const [phase, display] = useState('')
  return (
    <>
      <section className="hero">
        <div>
          <div className="eyebrow">
            <span className="dot" />
            Submission reliability lab
          </div>
          <h1>
            Lost connection.
            <br />
            <em>Saved application.</em>
          </h1>
          <p>
            See what happens when the server saves your form but the reply never arrives. Recover
            the receipt without creating a duplicate.
          </p>
          <div className="actions">
            <a className="primary btn" href="/lab">
              <FlaskConical />
              Open failure lab
            </a>
            <a href="/apply">
              Try the form <ArrowRight />
            </a>
          </div>
        </div>
        <Drawing phase={phase} />
      </section>
      <Lab compact display={display} />
      <div className="links">
        {[
          ['/docs', 'Engineering notes', BookOpen],
          ['/diagnostics', 'Run history', Activity],
          ['/apply', 'Draft recovery', FileCheck2],
        ].map(([url, title, Icon]) => (
          <a key={String(url)} href={String(url)}>
            <Icon />
            {String(title)}
            <ArrowUpRight />
          </a>
        ))}
      </div>
    </>
  )
}
function Docs() {
  return (
    <article className="box docs">
      <h2>From click to receipt</h2>
      <p>
        Fill the demo application, turn on Ignore response and submit. A receipt lookup recovers the
        original timestamp. For the comparison, run Lost response in the lab.
      </p>
      <h3>Integration</h3>
      <pre>
        {
          'const client = createSubmission(key)\nawait client.saveDraft(data, true)\nconst result = await client.submit(data)\n// After a network error, retain the key.\nconst receipt = await client.reconcile()'
        }
      </pre>
      <p>
        Keep the same browser session and UUID through retries. The client uses IndexedDB for
        selected draft fields. PostgreSQL enforces uniqueness on the session and key. A new SQL
        statement reads the winning receipt after a concurrent insert.
      </p>
      <h3>HTTP contract</h3>
      <p>
        POST /api/submissions accepts a key and data. A new write returns 201, a replay 200, changed
        answers 409 and invalid fields 422. Use GET /api/submissions/:key/status to confirm. A
        missing receipt can mean a write is still in flight. Retry only with the same key.
      </p>
      <a href="/support">
        Try the independent support form <ArrowRight />
      </a>
      <h3>Wire-level checks</h3>
      <p>
        A local proxy closed 25 replies after commit and 10 connections before forwarding. Each case
        ended with one row. Across 200 alternating pairs the local median was 1.174 ms for an
        unprotected insert and 1.202 ms for a protected write. These measurements exclude browser
        and network time.
      </p>
      <a href={repo + '/blob/main/evidence.json'}>
        Inspect raw observations <ArrowUpRight />
      </a>
      <h3>Local test results</h3>
      <p>
        Median and 95th percentile in milliseconds per group, on local PostgreSQL. Lost measures a
        committed write and lookup. Network travel and final verification queries are excluded.
      </p>
      <pre>{JSON.stringify(metrics, null, 2)}</pre>
      <h3>How to read the lab</h3>
      <p>
        Both paths write to isolated tables. Operations count writes and receipt lookups, excluding
        verification queries. Lost response suppresses an acknowledgement inside the runner. Offline
        and reload model client decisions. Use the form for actual browser storage and the automated
        tests for network interruption. Timings include database waits and simulated delay.
      </p>
      <h3>Data boundaries</h3>
      <p>
        Use sample data only. The server records a payload fingerprint, session ID, receipt and
        technical events. Experiment history shows the last 50 completed runs in your session.
        Experiments trigger cleanup of rows older than 24 hours. Clearing cookies loses access. No
        emails, uploads or cross-device recovery.
      </p>
      <a href={repo}>
        Source, setup and evidence <ArrowUpRight />
      </a>
    </article>
  )
}
function App() {
  const [menu, toggle] = useState(false)
  return (
    <>
      <header>
        <div className="shell">
          <a className="brand" href="/">
            <ShieldCheck />
            SubmitSafe
          </a>
          <button className="mobileOnly" aria-expanded={menu} onClick={() => toggle(!menu)}>
            {menu ? 'Close' : 'Menu'}
          </button>
          <nav className={menu ? 'expanded' : ''}>
            {nav.map((v, i) => (
              <a href={paths[i]} key={i} aria-current={page === i ? 'page' : undefined}>
                {v}
              </a>
            ))}
          </nav>
          <a className="git" href={repo}>
            GitHub <ArrowUpRight />
          </a>
        </div>
      </header>
      <main className="shell">
        {page === 0 ? (
          <Home />
        ) : (
          <>
            <div className="intro">
              <div className="eyebrow">SubmitSafe / 0{page}</div>
              <h1>
                {
                  [
                    '',
                    'Failure lab',
                    'Sample application',
                    'Diagnostics',
                    'Engineering notes',
                    'Support demo',
                  ][page]
                }
              </h1>
              <p>
                {
                  [
                    '',
                    'Compare PostgreSQL writes under controlled failures.',
                    'Try draft recovery with fictional answers.',
                    'Inspect the latest 50 experiments in this browser session.',
                    'The contract, tradeoffs and evidence behind the demo.',
                    'Try the same retry policy on a different payload.',
                  ][page]
                }
              </p>
            </div>
            {[null, <Lab />, <Apply />, <Diagnostics />, <Docs />, <Support />][page]}
          </>
        )}
      </main>
      <footer className="shell">
        <span>SubmitSafe · Anurag Banerjee</span>
        <a href="/docs">
          Methods & limitations <ArrowRight />
        </a>
      </footer>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
