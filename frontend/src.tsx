import React, { useState } from 'react'
import { flushSync } from 'react-dom'
import { Documents, FileList, ChatDocuments, Paperclip, sizeLabel, useDocuments, ReviewButton } from './documents'
import { createRoot } from 'react-dom/client'
import './style.css'
import { ConnectionPicker, catalog } from './connection'
import { ask } from './stream'
import {canSave, contextFor} from './conversation'
import {CopyAnswer, ExportChat} from './chat-tools'
import {Feedback} from './feedback'
import { Account, AuthForm, Session } from './account'
import type { SavedChat } from './history'
import type { User } from 'firebase/auth'

const Cases = React.lazy(() => import('./cases'))
const Admin = React.lazy(() => import('./admin'))

type Source = { id?:string; title: string; jurisdiction: string; topic: string; url: string; excerpt: string; reviewedOn?: string }
export type Turn = { question: string; message: string; sources: Source[] }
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
  edit:'M14 5l5 5M4 16 17 3a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1z',
  history:'M3 5v5h5M3 10a9 9 0 1 1 1 7M12 7v5l4 2',
  temporary:'M20 7a9 9 0 0 1-10 14l-7 1 2-6a9 9 0 0 1 0-8M8 5l1-1m4-1h1m3 1 1 1',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  panel:'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM9 4v16',
  plus:'M5 12h14M12 5v14',
  close:'M6 6l12 12M18 6 6 18',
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
          <a href="#features">Chat features</a>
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

const chatFeatures = [
  ['research', 'Check a citation', 'Read the excerpt and review status, then follow the link to the court or legislature that published the source.'],
  ['edit', 'Refine a question', 'Ask a follow-up or edit an earlier question. Editing a saved chat creates a separate conversation and preserves the original.'],
  ['download', 'Take a copy with you', 'Copy an answer with its citations, download the conversation as text or save a PDF from the print dialog.'],
  ['contract', 'Compare documents', 'Review key passages, flag clauses to check and see what changed between two versions. English text recognition works on scans and photos.'],
  ['history', 'Pick up where you left off', 'Search saved questions and replies across devices. Reopen a chat or manage uploaded files from your profile.'],
  ['temporary', 'Keep a chat temporary', 'Chat as a guest or turn on Temporary chat when signed in. Your messages and attachments stay out of saved history.'],
  ['scales', 'Prepare a lawyer brief', 'Sign in and open My cases to organize saved chats and evidence, build a timeline, track tasks and export a brief for a lawyer.'],
]

function FeatureGuide() {
  return <section id="features" className="feature-guide" aria-labelledby="features-title">
    <div className="wrap block">
      <div className="eyebrow">Chat features</div>
      <h2 id="features-title">From your first question to a copy you can keep</h2>
      <div className="feature-grid">{chatFeatures.map(([icon,title,description]) =>
        <div key={icon}>
          <Icon name={icon}/>
          <h3>{title}</h3>
          <p>{description}</p>
        </div>)}</div>
      <ReviewButton label="Review or compare documents"/>
      <div className="source-options">
        <div>
          <h3>Choose your answer source</h3>
          <p>Open <strong>Catalog</strong> beside the attachment button. Catalog search is the default and works without an AI model.</p>
          <a href="/chat?mode=research">Search the catalog <Icon name="arrow"/></a>
        </div>
        <div>
          <strong>Optional AI connections</strong>
          <p>Ollama requires running the app on your computer. Gemini requires a configured Google Cloud connection. Neither is active on this site.</p>
          <p>Models can rank draft references. Streamed explanations require reviewed excerpts. You can stop a response and revise your question.</p>
        </div>
      </div>
    </div>
  </section>
}

function Landing() {
  React.useLayoutEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({behavior:'instant'})
  }, [])
  return <>
  <main className="landing" id="top">
    <header className="wrap">
      <Brand/>
      <nav><a href="#tools">Topics</a><a href="#features">Features</a><a href="#how">How it works</a><a href="#faq">FAQ</a></nav>
      <ThemePicker/>
      <span className="session-slot">
        <Session fallback={null}>{user =>
          <a className="login-link" href={user ? "/chat?login" : "/login"}>{user ? "My chats" : "Log in"}</a>
        }</Session>
      </span>
      <a className="primary" href="/chat">Open chat <Icon name="arrow"/></a>
    </header>
    <div className="stage">
      <Landscape/>
      <div className="hero wrap">
        <section>
          <div className="eyebrow">Rental and contract research</div>
          <h1>Legal questions,<br/><em>official sources.</em></h1>
          <p>Ask about a deposit or a contract clause. Check the sources, refine your question and take a copy of the conversation to your lawyer.</p>
          <div className="actions"><a className="primary" href="/chat">Ask a question <Icon name="arrow"/></a><a href="#features">Explore features ↓</a></div>
          <small><Icon name="pin"/> California, USA · Maharashtra, India</small>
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
          <p>{['Compare deposit deductions with court guidance or look up repair responsibilities.', 'Paste a clause or attach a redacted agreement to look up related contract law.', 'Find relevant statutes, read excerpts and open the original text.'][i]}</p>
        </a>)}</div>
    </section>
    <FeatureGuide/>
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
        ['Do I need an account?', 'Guests can search, edit questions and export a chat. Sign in with email and password to save conversations or attach files. Google sign-in also requires the site administrator to enable it. You can edit your display name or log out from View profile.'],
        ['What happens to a temporary chat?', 'The service still processes your questions and any extracted text. Temporary chats and files are not saved to your account. Leaving the page can clear them. Copies you download or print remain yours.'],
        ['Can I delete saved files and chats?', 'Open a chat to manage its files, or go to View profile → All documents. Removing a file keeps the conversation. Deleting a saved conversation removes its uploads too.'],
        ['Can I use dark mode?', 'Use the theme button in the header to choose light, dark or your device’s setting.'],
        ['Can I upload a contract?', 'Review a file in your browser without signing in, or sign in and attach a redacted PDF, DOCX, TXT, PNG or JPEG to chat. Chat sends up to 12,000 characters per message for search and the selected model. Check OCR results against the original.']
      ].map(([q,a])=><FAQItem key={q} question={q} answer={a}/>)}</div>
    </section>
  </main>
  <Footer/>
  </>
}

function Chat({ user }: { user: User | null }) {
  const [mode, setMode] = useState(() => {
    const requested = new URLSearchParams(location.search).get('mode')
    return modes.find(([id]) => id === requested)?.[0] ?? 'renter'
  })
  const [connection, setConnection] = useState(catalog)
  const local = connection.provider === 'ollama'
  const [temporary, setTemporary] = useState(false)
  const [editing, setEditing] = useState<number | null>(null)
  const savingEnabled = canSave(!!user, temporary, connection.provider)
  const [reports,setReports] = useState(false)
  React.useEffect(()=>{
    if (!savingEnabled) return
    const signal = new AbortController()
    fetch('/api/v1/feedback/status',{signal:signal.signal,cache:'no-store'})
      .then(r=>r.ok ? r.json() : false).then(enabled=>setReports(enabled===true)).catch(()=>{})
    return ()=>signal.abort()
  },[savingEnabled])
  const [progress, setProgress] = useState('')
  const request = React.useRef<AbortController | null>(null)
  React.useEffect(() => () => request.current?.abort(), [])
  const [jurisdiction, setJurisdiction] = useState('US-CA')
  const [draft, setDraft] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const full = savingEnabled && editing === null && turns.length >= 100
  const [record, setRecord] = useState({id: '', revision: 0})
  const documents = useDocuments(user)
  const picker = React.useRef<HTMLInputElement>(null)
  const [uploads, setUploads] = useState<File[]>([])
  const [fileError, setFileError] = useState('')
  const [over, setOver] = useState(false)
  const [unsaved, setUnsaved] = useState(false)
  const [busy, setBusy] = useState(false)
  function attach(list: FileList | null) {
    if (!list?.length || busy || unsaved) return
    const next = uploads.concat(Array.from(list))
    if (!user) return setFileError('Log in to attach documents.')
    if (next.some(file => !/\.(pdf|docx|txt|png|jpe?g)$/i.test(file.name) || !file.size || file.name.length > 255))
      return setFileError('Choose a non-empty PDF, DOCX, TXT, PNG or JPEG. Names must be 255 characters or less.')
    if (next.length > 3 || next.reduce((sum,file) => sum + file.size,0) > 4194304)
      return setFileError('Attach up to 3 files totaling 4 MB per message.')
    setFileError('')
    setUploads(next)
  }
  async function persist(next: Turn[], target = record) {
    if (!user || !savingEnabled) return
    try {
      const {saveChat} = await import('./history')
      setRecord(await saveChat(user, {...target, mode, jurisdiction, turns: next}, uploads))
      setUploads([])
      setUnsaved(false)
    } catch { setUnsaved(true) }
  }
  const [failed, setFailed] = useState(false)
  const [pending, setPending] = useState('')
  React.useEffect(() => {
    document.querySelector('.conversation article:last-child')?.scrollIntoView({block:'start'})
  }, [busy, turns])
  async function send(event: React.FormEvent) {
    event.preventDefault()
    const question = draft.trim() || (uploads.length ? 'Find relevant sources for the attached documents.' : '')
    if (!question || busy || unsaved || full) return
    const context = contextFor(turns, editing)
    if (editing !== null && !savingEnabled && !confirm('Replace this exchange and all later messages? This chat has no saved copy.')) return
    setFailed(false)
    const controller = new AbortController()
    request.current = controller
    setProgress('Looking for legal sources…')
    setPending(question)
    setBusy(true)
    setDraft('')
    setFileError('')
    let documentText = ''
    if (uploads.length) {
      try {
        const extract = await import('./extract')
        documentText = await extract.documentText(uploads, controller.signal, setProgress)
      } catch (error) {
        if (!controller.signal.aborted) setFileError(error instanceof Error ? error.message : 'Could not read the documents.')
        setBusy(false)
        setPending('')
        setDraft(draft)
        return
      }
    }
    try {
      const result = await ask({ mode, jurisdiction, text: question, documentText,
        recentTurns: context.slice(-4).map(turn => turn.question) }, connection, controller.signal, setProgress)
      controller.signal.throwIfAborted()
      const next = [...context, { question, message: result.message, sources: result.sources }]
      setTurns(next)
      setPending('')
      const target = editing === null ? record : {id:'', revision:0}
      setEditing(null)
      setRecord(target)
      if (!savingEnabled) setUploads([])
      else await persist(next, target)
    } catch {
      setFailed(!controller.signal.aborted)
      setPending('')
      setDraft(draft)
    } finally {
      setBusy(false)
    }
  }
  const [drawer, setDrawer] = useState(() => !!user && matchMedia('(max-width:820px)').matches &&
    new URLSearchParams(location.search).has('login'))
  const [compact, setCompact] = useState(false)
  const [mobile, setMobile] = useState(() => matchMedia('(max-width:820px)').matches)
  const expanded = mobile ? drawer : !compact
  const menu = React.useRef<HTMLButtonElement>(null)
  const close = React.useRef<HTMLButtonElement>(null)
  const swipe = React.useRef<{x:number; y:number; time:number; moving:boolean} | null>(null)
  React.useEffect(() => {
    const narrow = matchMedia('(max-width:820px)')
    function resize() {
      document.querySelector<HTMLDialogElement>('#sidebar dialog[open]')?.close()
      setDrawer(false)
      setMobile(narrow.matches)
    }
    narrow.addEventListener('change', resize)
    return () => narrow.removeEventListener('change', resize)
  }, [])
  React.useEffect(() => {
    if (!drawer) return
    close.current?.focus({preventScroll:true})
    return () => menu.current?.focus({preventScroll:true})
  }, [drawer])
  function toggleSidebar() {
    if (mobile) setDrawer(!drawer)
    else {
      setCompact(!compact)
      requestAnimationFrame(() => (compact ? close : menu).current?.focus({preventScroll:true}))
    }
  }
  function finishSwipe(panel: HTMLElement, cancelled = false) {
    const start = swipe.current
    swipe.current = null
    if (!start?.moving) return
    const distance = -parseFloat(panel.style.getPropertyValue('--drag'))
    panel.removeAttribute('data-dragging')
    panel.style.removeProperty('--drag')
    if (!cancelled && (distance > panel.clientWidth * .3 ||
        (distance > 36 && distance / Math.max(performance.now() - start.time,1) > .5))) setDrawer(false)
  }
  function canLeave() {
    return !(draft || uploads.length || unsaved || editing !== null || (!savingEnabled && turns.length)) || confirm('Discard unsaved changes?')
  }
  function editQuestion(index: number) {
    if ((draft || uploads.length) && !confirm('Discard your draft and pending attachments?')) return
    setUploads([])
    setFileError('')
    setFailed(false)
    setEditing(index)
    setDraft(turns[index].question)
    requestAnimationFrame(() => document.getElementById('question')?.focus())
  }
  function reset() {
    setEditing(null)
    setDrawer(false)
    setUploads([])
    setFileError('')
    setFailed(false)
    setRecord({id: '', revision: 0})
    setUnsaved(false)
    setTurns([])
    setDraft('')
  }
  function openChat(chat: SavedChat) {
    if (!canLeave()) return false
    reset()
    setConnection(catalog)
    setTemporary(false)
    setMode(chat.mode)
    setJurisdiction(chat.jurisdiction)
    setRecord({id: chat.id, revision: chat.revision})
    setTurns(chat.turns)
    history.replaceState(null, '', '/chat?mode='+chat.mode)
    return true
  }
  return <Documents.Provider value={documents}><div className="workspace" data-compact={compact} data-open={drawer} onDragOver={event => {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    setOver(true)
  }} onDragLeave={event => {
    if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setOver(false)
  }} onDrop={event => {
    event.preventDefault()
    setOver(false)
    attach(event.dataTransfer.files)
  }}>
    {over && <div className="drop-zone"><Paperclip/>Drop documents or images here</div>}
    <div className="scrim" aria-hidden="true" onClick={() => setDrawer(false)}/>
    <aside id="sidebar" inert={!expanded} aria-label="Chat sidebar"
      onTouchStart={event => {
        if (!drawer || event.touches.length !== 1 || (event.target as Element).closest('input,dialog')) return
        const {clientX:x,clientY:y} = event.touches[0]
        swipe.current = {x,y,time:performance.now(),moving:false}
      }}
      onTouchMove={event => {
        const start = swipe.current
        if (!start) return
        const dx = event.touches[0].clientX - start.x
        const dy = event.touches[0].clientY - start.y
        if (!start.moving) {
          if (Math.max(Math.abs(dx),Math.abs(dy)) < 10) return
          if (dx >= 0 || Math.abs(dy) > -dx) {swipe.current = null; return}
          start.moving = true
          event.currentTarget.dataset.dragging = 'true'
        }
        event.currentTarget.style.setProperty('--drag', Math.min(0,dx)+'px')
      }}
      onTouchEnd={event => finishSwipe(event.currentTarget)}
      onTouchCancel={event => finishSwipe(event.currentTarget,true)}
      onKeyDown={event => {
        if (drawer && event.key === 'Escape' && !document.querySelector('dialog[open]')) setDrawer(false)
      }}>
      <div className="sidebar-top">
        <Brand/>
        <button className="drawer-toggle" ref={close} aria-label={mobile ? 'Close sidebar' : 'Collapse sidebar'}
          title={mobile ? 'Close sidebar' : 'Collapse sidebar'} onClick={toggleSidebar}><Icon name={mobile ? 'close' : 'panel'}/></button>
      </div>
      <button className="new" disabled={busy} onClick={() => {if (canLeave()) {reset(); document.getElementById('question')?.focus()}}}>
        <Icon name="plus"/>New chat
      </button>
      {user && <React.Suspense fallback={null}>
        <Cases user={user} active={record.id} jurisdiction={jurisdiction} busy={busy} openChat={openChat}/>
      </React.Suspense>}
      <div className="topic-label">Legal topics</div>
      <nav aria-label="Legal topics" style={{'--topic':modes.findIndex(([id]) => mode === id)} as React.CSSProperties}>{modes.map(([id, label, description]) =>
        <button key={id} title={description} aria-pressed={mode === id} disabled={busy} onClick={() => {
          if (!canLeave()) return
          history.replaceState(null, '', '/chat?mode='+id)
          setMode(id)
          reset()
        }}>
          <Icon name={id}/>{label}
        </button>)}</nav>
      <Account user={user} busy={busy} active={record.id} openChat={openChat} reset={reset}
        hasDraft={!!draft || !!uploads.length || unsaved || (!savingEnabled && turns.length > 0)}/>
    </aside>
    <main inert={mobile && drawer}>
      <header>
        <button ref={menu} className="drawer-toggle" aria-expanded={expanded} aria-controls="sidebar"
          aria-label="Open sidebar" title="Open sidebar" onClick={toggleSidebar}>
          <Icon name="panel"/>
        </button>
        <strong>{modes.find(([id]) => id === mode)?.[1]}</strong><label><Icon name="pin"/><select aria-label="Jurisdiction" value={jurisdiction} disabled={busy}
        onChange={event => { if (!canLeave()) return; setJurisdiction(event.target.value); reset() }}>
        <option value="US-CA">California, USA</option><option value="IN-MH">Maharashtra, India</option>
      </select></label>
        {savingEnabled && <ChatDocuments chatId={record.id} busy={busy}/>}
        <ThemePicker />
      </header>
      <div className="chat-tools">
        {user && !local ? <button type="button" aria-pressed={temporary} disabled={busy || unsaved}
          title="Switching starts a new chat without carrying over messages or files"
          onClick={() => {
            if (!canLeave()) return
            reset()
            setTemporary(!temporary)
          }}><span aria-hidden="true"/>Temporary chat</button>
          : <span>{local ? 'Local temporary chat' : 'Guest chat'}</span>}
        <ReviewButton initial={uploads} disabled={busy}/>
        {!!turns.length && <ExportChat turns={turns} topic={modes.find(([id]) => id === mode)?.[1] ?? mode} jurisdiction={jurisdiction}/>}
      </div>
      <div className="conversation" aria-live="polite">
        {!busy && turns.length === 0 && <section key={mode+jurisdiction} className="welcome">
          <Icon name={mode}/>
          <h1>{mode === 'renter' ? 'What’s happening with your rental?' : mode === 'contract' ? 'Which clause can we unpack?' : 'What are you researching?'}</h1>
          <p>Ask a question and explore the official sources behind the answer.</p>
          <div className="examples">{examples[mode].map(example =>
            <button key={example} onClick={() => { setDraft(example); document.getElementById('question')?.focus() }}>{example} <span aria-hidden="true">↗</span></button>)}</div>
        </section>}
        {turns.map((turn, index) => <article key={index}>
          {savingEnabled && <FileList chatId={record.id} turn={index} busy={busy}/>}
          <p className="question">{turn.question}</p>
          <div className="edit-question"><button type="button" disabled={busy || unsaved} onClick={() => editQuestion(index)}>Edit question</button></div>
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
              <a href={/^https:\/\//i.test(source.url) ? source.url : undefined} target="_blank" rel="noreferrer">Open official source ↗</a>
            </details>)}
            <div className="answer-tools"><CopyAnswer turn={turn}/>
              {user && savingEnabled && reports && <Feedback key={record.id+'-'+index} user={user} mode={mode} jurisdiction={jurisdiction} turn={turn}/>}
            </div>
          </div>
        </article>)}
        {busy && pending && <article><p className="question">{pending}</p><div className="answer"><p role="status">{progress}</p></div></article>}
      </div>
      <form onSubmit={send}>
        {editing !== null && <div className="editing-note">
          <span>Editing question {editing + 1}. {savingEnabled ? 'Sends as a new chat with earlier messages.' : 'Replaces this and later messages.'} Reattach any files you need.</span>
          <button type="button" disabled={busy} onClick={() => {
            setEditing(null); setDraft(''); setUploads([]); setFailed(false); setFileError('')
          }}>Cancel edit</button>
        </div>}
        {failed && <p role="alert">The service is unavailable. Please try again.</p>}
        {unsaved && <p role="alert">Changes not saved. Check your connection or reopen the latest version in the sidebar. <button type="button" disabled={busy} onClick={async () => {
          setBusy(true)
          try { await persist(turns) } finally { setBusy(false) }
        }}>Retry</button></p>}
        {fileError && <p role="alert">{fileError} {!user && <a href="/login">Log in</a>}</p>}
        <label htmlFor="question">Your question</label>
        <div className="composer">
          {uploads.length > 0 && <div className="staged">
            {uploads.map((file,index) => <div key={index}><Paperclip/><span>{file.name}</span><small>{sizeLabel(file.size)}</small>
              <button type="button" aria-label={'Remove '+file.name} disabled={busy || unsaved} onClick={() => {
                setUploads(uploads.filter((_,i) => i !== index)); setFileError('')
              }}>×</button></div>)}
            <small>Use redacted files. Up to 12,000 characters are used for search and the selected model.</small>
          </div>}
          <input ref={picker} type="file" hidden accept=".pdf,.docx,.txt,.png,.jpg,.jpeg" multiple onChange={e => {
            attach(e.target.files); e.target.value = ''
          }}/>
          <textarea id="question" rows={1} disabled={busy || unsaved || (full)} placeholder={full ? "Chat full. Start a new chat." : uploads.length ? "Ask about your documents…" : "Ask a legal question…"} maxLength={3000}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }
          }}
          value={draft} onChange={event => setDraft(event.target.value)} />
          <div className="composer-tools">
          <button className="attach" type="button" aria-label="Attach documents" title="Attach documents" disabled={busy || unsaved || full}
            onClick={() => user ? picker.current?.click() : setFileError('Log in to attach documents.')}>
            <Paperclip/>Attach</button>
          <ConnectionPicker value={connection} disabled={busy || unsaved} onChange={next => {
            if (connection.provider === next.provider && connection.model === next.model) return true
            if (turns.length || draft || uploads.length) {
              if (!confirm('Start a new chat? Temporary messages, drafts and pending attachments will be cleared.')) return false
              reset()
            }
            setConnection(next)
            return true
          }}/>
          {busy && pending ? <button className="stop" type="button" onClick={() => request.current?.abort()}>Stop</button> :
          <button disabled={busy || unsaved || full || (!draft.trim() && !uploads.length)} type="submit" aria-label="Send question"><Icon name="up"/></button>}</div></div>
        <small>{local ? connection.model + " · Local temporary chat. Nothing saved." : temporary ? "Chat and files won’t be saved. Your selected service still processes them." : user ? (busy ? (pending ? 'Working…' : 'Saving…') : unsaved ? 'Unsaved changes.' : 'Chats saved to your account.') : 'Guest chats aren’t saved.'} Leave out personal details. Consult a lawyer for legal advice.</small>
      </form>
    </main>
  </div></Documents.Provider>
}

function App() {
  const [path, setPath] = useState(() => location.pathname.replace(/\/$/, ''))
  React.useEffect(() => {
    function route() {
      const next = location.pathname.replace(/\/$/, '')
      if (next === path) return
      const update = () => {
        flushSync(() => setPath(next))
        window.scrollTo({top:0, behavior:'instant'})
      }
      if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) update()
      else document.startViewTransition(update)
    }
    function navigate(event: MouseEvent) {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const link = (event.target as Element).closest<HTMLAnchorElement>('a[href]')
      if (!link || link.target || link.origin !== location.origin || link.hash || link.hasAttribute('download')) return
      if (!(path === '/chat' && link.pathname === '/' || path === '' && link.pathname === '/chat')) return
      event.preventDefault()
      history.pushState(null, '', link.href)
      route()
    }
    document.addEventListener('click', navigate)
    window.addEventListener('popstate', route)
    return () => {
      document.removeEventListener('click', navigate)
      window.removeEventListener('popstate', route)
    }
  }, [path])
  if (path === '/admin') return <Session>{user=><React.Suspense fallback={<p className="loading">Opening administration…</p>}><Admin user={user}/></React.Suspense>}</Session>
  if (path === '/chat') return <Session>{user => <Chat user={user}/>}</Session>
  if (path === '/login' || path === '/signup' || path === '/forgot-password') {
    return <main className="auth-page">
      <header><Brand/><ThemePicker/></header>
      <div className="auth-art" aria-hidden="true"><JusticeIllustration/><Landscape/></div>
      <AuthForm page={path === '/login' ? 'login' : path === '/signup' ? 'signup' : 'reset'}/>
    </main>
  }
  return <Landing/>
}

function BackendBanner() {
  const [unavailable, setUnavailable] = useState(false)

  React.useEffect(() => {
    let stopped = false
    let retry: number
    const controller = new AbortController()

    async function check() {
      let healthy = false
      try {
        const response = await fetch('/api/v1/health', {
          cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)])
        })
        healthy = response.ok && await response.text() === 'UP'
      } catch {
        // Network failures and timeouts both mean the API is unreachable.
      }
      if (stopped) return
      setUnavailable(!healthy)
      retry = window.setTimeout(check, healthy ? 30000 : 5000)
    }

    check()
    return () => {
      stopped = true
      controller.abort()
      window.clearTimeout(retry)
    }
  }, [])

  return unavailable ? <div className="backend-banner" role="status">
    Can’t reach the backend. Retrying automatically…
  </div> : null
}

createRoot(document.getElementById('root')!).render(<><BackendBanner/><App/></>)
