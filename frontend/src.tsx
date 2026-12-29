import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'

type Source = { title: string; jurisdiction: string; topic: string; url: string; excerpt: string; reviewedOn?: string }
type Turn = { question: string; message: string; sources: Source[] }
const modes = [
  ['renter', 'Renter help', 'Deposits, repairs, and housing questions'],
  ['contract', 'Contract review', 'Understand a clause and its implications'],
  ['research', 'Legal research', 'Find and read official legal sources'],
]
const examples: Record<string, string[]> = {
  renter: ['How do security deposit deductions work?', 'Who handles essential repairs?'],
  contract: ['What makes an agreement a contract?', 'How do I read a termination clause?'],
  research: ['Find sources about deposits', 'Find sources about contracts'],
}

function ThemePicker() {
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('theme') || 'system' }
    catch { return 'system' }
  })

  React.useLayoutEffect(() => {
    document.documentElement.style.colorScheme = theme === 'system' ? 'light dark' : theme
  }, [theme])

  return <label className="theme" title={"Theme · "+theme}><Icon name={theme}/><select aria-label="Theme" value={theme} onChange={event => {
    const value = event.target.value
    setTheme(value)
    try { localStorage.setItem('theme', value) }
    catch { /* Storage may be disabled. Keep the selection for this session. */ }
  }}>
    <option value="system">System</option>
    <option value="light">Light</option>
    <option value="dark">Dark</option>
  </select></label>
}

const paths: Record<string,string> = {
  scales:'M12 3v17M7 21h10M3 7l9-2 9 2M5 7l-4 8h8L5 7Zm14 0-4 8h8l-4-8ZM1 15q4 6 8 0m6 0q4 6 8 0',
  renter:'M3 10l9-7 9 7v11h-7v-7h-4v7H3Z',
  contract:'M5 2h10l4 4v16H5ZM14 2v5h5M9 11h6m-6 4h6m-6 4h3',
  research:'M10 3a7 7 0 1 0 .01 14A7 7 0 0 0 10 3Zm5 12 6 6',
  arrow:'M4 12h16m-7-7 7 7-7 7',
  up:'M12 20V4m-7 7 7-7 7 7',
  system:'M3 4h18v13H3ZM8 21h8m-4-4v4',
  dark:'M20 15A9 9 0 0 1 9 3a9.2 9.2 0 1 0 11 12Z',
  light:'M12 7a5 5 0 1 0 .01 10A5 5 0 0 0 12 7ZM12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  pin:'M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13ZM12 6a3 3 0 1 0 .01 6A3 3 0 0 0 12 6Z',
}
function Icon({name}:{name:string}) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>
}
function Brand() {
  return <a className="brand" href="/"><Icon name="scales"/>AI Legal Advisor</a>
}

const demos = [
  ['What can my landlord deduct from my deposit?', 'Start by checking each charge against your move-in photos and lease. The California Courts guide covers cleaning, damage and unpaid rent.', 'California Courts · Security deposits', 'https://selfhelp.courts.ca.gov/guide-security-deposits-california'],
  ['What should I check before signing?', 'Look for the names of the parties, what each side promises and the deadlines. For the basic elements of a contract, read Section 1550.', 'California Civil Code § 1550', 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CIV&sectionNum=1550.'],
  ['Where can I read the law on rental repairs?', 'Start with Section 1941.1. Search the text for the issue you’re researching, such as plumbing or heating, and check the surrounding sections.', 'California Civil Code § 1941.1', 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CIV&sectionNum=1941.1.'],
]
function Preview() {
  const [index, choose] = useState(0)
  const [question, answer, title, url] = demos[index]
  return <section className="preview" aria-label="Example conversations">
    <div className="bar"><strong><Icon name="scales"/> Example chat</strong><span><Icon name="pin"/> California</span></div>
    <div className="tabs">{modes.map(([id],i) =>
      <button key={id} aria-pressed={i===index} onClick={()=>choose(i)}>{['Rentals','Contracts','Research'][i]}</button>)}</div>
    <div aria-live="polite">
      <div key={index} className="sample">
        <p className="question">{question}</p>
        <div className="reply"><Icon name="scales"/><p>{answer} <a href={url} target="_blank" rel="noreferrer">[1]</a></p></div>
        <a className="source" href={url} target="_blank" rel="noreferrer"><Icon name="contract"/>{title}<span>↗</span></a>
      </div>
    </div>
    <a className="mock" href={'/chat?mode='+modes[index][0]}>Ask your own question…<Icon name="up"/></a>
  </section>
}

function JusticeIllustration() {
  return <svg className="justice" viewBox="0 0 540 485" aria-hidden="true">
    <defs>
      <pattern id="hatch" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(31)">
        <path d="M1 0v3" stroke="currentColor" strokeWidth=".85"/>
      </pattern>
      <linearGradient id="metal">
        {[[0,.9],[.13,.5],[.26,0],[.41,.12],[.53,.6],[.69,1],[.83,.82],[.95,.18],[1,.7]].map(([offset,opacity])=>
          <stop key={offset} offset={offset} stopColor="currentColor" stopOpacity={opacity}/>)}
      </linearGradient>
      <path id="column" d="M259 126Q266 152 256 327L251 338Q256 345 248 354Q248 369 258 374Q257 388 236 395L236 401Q223 408 193 411V419H347V411Q317 408 304 401V395Q283 388 282 374Q292 369 292 354Q284 345 289 338L284 327Q274 152 281 126Z"/>
      <path id="bowl" d="M-78 157Q-57 187-14 190L-7 194H7L14 190Q57 187 78 157Z"/>
      <g id="tray">
        <use href="#bowl" fill="var(--plate)"/>
        <use href="#bowl" fill="url(#hatch)"/>
        <g fill="none" strokeWidth=".85">
          {Array.from({length:8},(_,i)=><path key={i} d={`M${-76+i*5} 158q${76-i*5} ${54-i*3} ${152-i*10} 0`}/>)}
        </g>
        <ellipse cy="154" rx="81" ry="9" fill="var(--plate)"/>
        <ellipse cy="154" rx="77" ry="6.5" fill="url(#hatch)" strokeWidth="1"/>
        <path d="M-80 155Q0 172 80 155" fill="none" strokeWidth="2"/>
        <g strokeWidth="1.7" fill="none">
          <path d="M0 5-74 151M0 5 74 151M0 5V162" strokeDasharray="2.2 1" strokeLinecap="round"/>
          {[-74,0,74].map(x=><circle key={x} cx={x} cy={x?152:162} r="2.5"/>)}
          <ellipse rx="5" ry="7"/>
        </g>
      </g>
      <g id="arm" fill="var(--plate)">
        <path fillRule="evenodd" d="M0-15C46-18 106 15 159 8Q176 5 176 20Q171 32 162 22Q119 28 47 13Q24 8 0 19ZM27-5Q81 6 122 16Q86 15 27 4Z"/>
        <path d="M9-12C54-11 102 17 165 11M21 6Q106 26 164 19" fill="none" strokeWidth="1.2"/>
        <path d="M132 10q-26-20-32-7t12 6q-11 1-7-5t25 9M19-9Q39-31 52-16T37-9Q53-10 46-17T22-6" fill="none"/>
        <circle cx="169" cy="16" r="4" fill="currentColor"/>
        <path d="M169 20v7"/>
      </g>
    </defs>
    <g stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" fill="var(--plate)">
      <ellipse cx="270" cy="432" rx="145" ry="9" fill="url(#hatch)" opacity=".48" stroke="none"/>
      <use href="#column"/>
      <use href="#column" fill="url(#metal)"/>
      {[-2,-1,0,1,2].map(i=><path key={i} d={`M${270+i*3.5} 155l${i*1.4} 166`} strokeWidth=".85"/>)}
      <path d="M259 143Q259 126 249 114L260 84Q254 72 266 60L270 39L274 60Q286 72 280 84L291 114Q281 126 281 143Z" fill="url(#metal)"/>
      <circle cx="270" cy="43" r="5" fill="url(#metal)"/>
      {[[83,24],[137,28],[144,25],[324,34],[332,39],[350,44],[372,32],[394,72],[401,82],[412,160]].map(([y,w])=>
        <g key={y} transform={'translate(270 '+y+')'}>
          <rect x={-w/2} width={w} height="6" rx="3"/>
          <rect x={-w/2} width={w} height="6" rx="3" fill="url(#metal)"/>
        </g>)}
      <path d="M190 419H350L363 426V432H177V426Z"/>
      <path d="M190 419H350L363 426V432H177V426Z" fill="url(#hatch)"/>
      <path d="M178 426H362" strokeWidth="3"/>
      <g className="beam">
        <use href="#arm" transform="translate(270 106)"/>
        <use href="#arm" transform="translate(270 106) scale(-1 1)"/>
        {[101,439].map(x=><g key={x} transform={'translate('+x+' 133)'}>
          <g className="pan"><use href="#tray"/></g>
        </g>)}
        <circle cx="270" cy="106" r="18"/>
        <circle cx="270" cy="106" r="14" fill="url(#hatch)"/>
        <circle cx="270" cy="106" r="8"/>
        <circle cx="270" cy="106" r="4" fill="currentColor"/>
      </g>
    </g>
  </svg>
}

function Landscape() {
  return <svg className="landscape" viewBox="0 0 1440 400" preserveAspectRatio="none" aria-hidden="true">
    {['M-10 185Q190 284 440 277T925 193T1450 74','M-10 252Q230 221 510 319T1040 239T1450 155','M-10 300Q295 365 535 338T980 321T1450 202','M-10 335Q170 302 430 371T940 355T1450 284'].map((d,i)=>
      <g key={d}>
        <path d={d+'V550H-10Z'} fill={'var(--hill'+i+')'}/>
        {Array.from({length:60},(_,j)=><path key={j} d={d} transform={'translate(0 '+j*5+')'} fill="none" stroke="currentColor" opacity=".24" strokeWidth=".9"/>)}
      </g>)}
  </svg>
}

function Footer() {
  return <footer>
    <Landscape/>
    <div className="wrap">
      <div className="footer-grid">
        <div className="footer-intro">
          <Brand/>
          <p>Explore rental and contract questions with links to official sources.</p>
          <a className="footer-cta" href="/chat">Start a chat <Icon name="arrow"/></a>
        </div>
        <div>
          <h3>Tools</h3>
          {modes.map(([id,label]) => <a key={id} href={'/chat?mode='+id}>{label}</a>)}
        </div>
        <div>
          <h3>Explore</h3>
          <a href="#tools">All tools</a>
          <a href="#how">How it works</a>
          <a href="#faq">Common questions</a>
        </div>
        <div className="coverage">
          <h3>Coverage</h3>
          <p>California, USA</p>
          <p>Maharashtra, India</p>
          <small>Topics vary by location.</small>
        </div>
      </div>
      <div className="footer-base">
        <small>© {new Date().getFullYear()} AI Legal Advisor</small>
        <small>For legal information only. Consult a qualified lawyer for advice.</small>
        <a href="#top">Back to top <Icon name="up"/></a>
      </div>
    </div>
  </footer>
}

function FAQItem({question, answer}: {question: string; answer: string}) {
  const [open, setOpen] = useState(false)
  const id = React.useId()
  return <div className="faq-item">
    <h3>
      <button aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)}>
        {question}<span aria-hidden="true"/>
      </button>
    </h3>
    <div className="faq-panel" id={id} aria-hidden={!open}>
      <div><p>{answer}</p></div>
    </div>
  </div>
}

function Landing() {
  React.useLayoutEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({behavior:'instant'})
  }, [])
  return <>
  <main className="landing" id="top">
    <header className="wrap">
      <Brand/>
      <nav><a href="#tools">Tools</a><a href="#how">How it works</a><a href="#faq">FAQ</a></nav>
      <ThemePicker/><a className="primary" href="/chat">Open chat <Icon name="arrow"/></a>
    </header>
    <div className="stage">
      <Landscape/>
      <div className="hero wrap">
        <section>
          <div className="eyebrow">AI-powered legal research</div>
          <h1>Legal answers,<br/><em>in plain English.</em></h1>
          <p>Ask about a rental deposit, unpack a contract, or find a law. Check the original sources behind each answer.</p>
          <div className="actions"><a className="primary" href="/chat">Ask a question <Icon name="arrow"/></a><a href="#how">How it works ↓</a></div>
          <small><Icon name="pin"/> Made for the USA and India</small>
        </section>
        <JusticeIllustration/>
      </div>
    </div>
    <section id="tools" className="wrap block">
      <div className="eyebrow">Explore the tools</div>
      <h2>What can we help with?</h2>
      <div className="topics">{modes.map(([id,label],i)=>
        <a key={id} href={'/chat?mode='+id}>
          <Icon name={id}/><span>↗</span><h3>{label}</h3>
          <p>{['Compare deposit deductions with court guidance or look up repair responsibilities.', 'Break down a clause and identify questions to ask before signing.', 'Find relevant statutes, read excerpts and open the original text.'][i]}</p>
        </a>)}</div>
    </section>
    <section id="how" className="block wrap split">
      <div><div className="eyebrow">Try an example</div>
        <h2>How it works</h2>
      <ol>
        <li><strong>Choose a topic and location</strong><p>Select California or Maharashtra to narrow the search.</p></li>
        <li><strong>Ask in your own words</strong><p>Describe the issue or paste a short clause. Leave out names, addresses and other personal details.</p></li>
        <li><strong>Check the citations</strong><p>Select a numbered reference to read the excerpt and follow the link to the official source.</p></li>
      </ol></div>
      <Preview/>
    </section>
    <section id="faq" className="block wrap split">
      <h2>Common questions</h2>
      <div>{[
        ['Is this legal advice?', 'No. AI Legal Advisor provides legal information and can make mistakes. Verify the sources and consult a qualified lawyer for advice about your situation.'],
        ['Which laws can I search?', 'The collection covers selected rental and contract topics in California and contract law in India for Maharashtra. Coverage varies by topic.'],
        ['Can I upload a contract?', 'You can paste a short, redacted clause into Contract review. File uploads are unavailable.']
      ].map(([q,a])=><FAQItem key={q} question={q} answer={a}/>)}</div>
    </section>
  </main>
  <Footer/>
  </>
}

function Chat() {
  const [mode, setMode] = useState(() => {
    const requested = new URLSearchParams(location.search).get('mode')
    return modes.find(([id]) => id === requested)?.[0] ?? 'renter'
  })
  const [jurisdiction, setJurisdiction] = useState('US-CA')
  const [draft, setDraft] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [pending, setPending] = useState('')
  const [busy, setBusy] = useState(false)
  React.useEffect(() => {
    document.querySelector('.conversation article:last-child')?.scrollIntoView({block:'start'})
  }, [busy, turns])
  async function send(event: React.FormEvent) {
    event.preventDefault()
    const question = draft.trim()
    if (!question || busy) return
    setPending(question)
    setBusy(true)
    setDraft('')
    try {
      const response = await fetch('/api/v1/questions', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, jurisdiction, text: question, recentTurns: turns.slice(-4).map(turn => turn.question) }),
      })
      if (!response.ok) throw new Error()
      const result = await response.json()
      setTurns(previous => [...previous, { question, message: result.message, sources: result.sources }])
    } catch {
      setTurns(previous => [...previous, { question, message: 'The service is unavailable. Please try again.', sources: [] }])
    } finally {
      setBusy(false)
    }
  }
  function reset() {
    setTurns([])
    setDraft('')
  }
  return <div className="workspace">
    <aside>
      <Brand/>
      <button className="new" disabled={busy} onClick={reset}>＋ New chat</button>
      <nav aria-label="Legal topics">{modes.map(([id, label, description]) =>
        <button key={id} aria-pressed={mode === id} disabled={busy} onClick={() => { history.replaceState(null, '', '/chat?mode='+id); setMode(id); reset() }}>
          <Icon name={id}/><div><strong>{label}</strong><small>{description}</small></div>
        </button>)}</nav>
      <p className="aside-note">Legal information and research support. For advice about your situation, consult a qualified lawyer.</p>
    </aside>
    <main>
      <header><strong>Legal chat</strong><label><Icon name="pin"/><select aria-label="Jurisdiction" value={jurisdiction} disabled={busy}
        onChange={event => { setJurisdiction(event.target.value); reset() }}>
        <option value="US-CA">California, USA</option><option value="IN-MH">Maharashtra, India</option>
      </select></label>
        <ThemePicker />
      </header>
      <div className="conversation" aria-live="polite">
        {!busy && turns.length === 0 && <section key={mode+jurisdiction} className="welcome">
          <Icon name={mode}/>
          <h1>{mode === 'renter' ? 'What’s happening with your rental?' : mode === 'contract' ? 'Which clause can we unpack?' : 'What are you researching?'}</h1>
          <p>Ask a question and explore the official sources behind the answer.</p>
          <div className="examples">{examples[mode].map(example =>
            <button key={example} onClick={() => { setDraft(example); document.getElementById('question')?.focus() }}>{example} <span aria-hidden="true">↗</span></button>)}</div>
        </section>}
        {turns.map((turn, index) => <article key={index}>
          <p className="question">{turn.question}</p>
          <div className="answer"><strong><Icon name="scales"/> AI Legal Advisor</strong>
            <p>{turn.message.split(/(\[\d+\])/).map((part, piece) => {
              const citation = /^\[(\d+)\]$/.exec(part)
              const sourceIndex = citation ? Number(citation[1]) - 1 : -1
              return turn.sources[sourceIndex]
                ? <a key={piece} href={`#source-${index}-${sourceIndex}`}
                    onClick={() => {
                      const panel = document.getElementById(`source-${index}-${sourceIndex}`) as HTMLDetailsElement | null
                      if (panel) panel.open = true
                    }}>{part}</a>
                : part
            })}</p>
            {turn.sources.map((source, citation) => <details key={citation} id={`source-${index}-${citation}`}>
              <summary>[{citation + 1}] {source.title}</summary>
              <p>{source.jurisdiction} · {source.reviewedOn ? 'Reviewed ' + source.reviewedOn : 'Review pending'}</p>
              {source.excerpt && <p>{source.excerpt}</p>}
              <a href={source.url} target="_blank" rel="noreferrer">Open official source ↗</a>
            </details>)}
          </div>
        </article>)}
        {busy && <article><p className="question">{pending}</p><p role="status">Looking for legal sources…</p></article>}
      </div>
      <form onSubmit={send}>
        <label htmlFor="question">Your question</label>
        <div className="composer"><textarea id="question" placeholder="Ask a legal question…" maxLength={3000}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }
          }}
          value={draft} onChange={event => setDraft(event.target.value)} />
          <button disabled={busy || !draft.trim()} type="submit" aria-label="Send question"><Icon name="up"/></button></div>
        <small>Leave out names, addresses, and other identifying details.</small>
      </form>
    </main>
  </div>
}

createRoot(document.getElementById('root')!).render(
  location.pathname === '/chat' || location.pathname === '/chat/' ? <Chat /> : <Landing />
)
