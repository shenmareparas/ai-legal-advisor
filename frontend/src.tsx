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

function App() {
  const [mode, setMode] = useState('renter')
  const [jurisdiction, setJurisdiction] = useState('US-CA')
  const [draft, setDraft] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [busy, setBusy] = useState(false)
  async function send(event: React.FormEvent) {
    event.preventDefault()
    const question = draft.trim()
    if (!question || busy) return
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
      <div className="brand"><span>§</span><div>AI Legal Advisor<small>Legal information workspace</small></div></div>
      <button className="new" disabled={busy} onClick={reset}>＋ New chat</button>
      <nav aria-label="Legal topics">{modes.map(([id, label, description]) =>
        <button key={id} aria-pressed={mode === id} disabled={busy} onClick={() => { setMode(id); reset() }}>
          <strong>{label}</strong><small>{description}</small>
        </button>)}</nav>
      <p className="aside-note">Legal information and research support. For advice about your situation, consult a qualified lawyer.</p>
    </aside>
    <main>
      <header><strong>Legal chat</strong><label>Jurisdiction <select value={jurisdiction} disabled={busy}
        onChange={event => { setJurisdiction(event.target.value); reset() }}>
        <option value="US-CA">California, USA</option><option value="IN-MH">Maharashtra, India</option>
      </select></label></header>
      <div className="conversation" aria-live="polite">
        {turns.length === 0 && <section className="welcome">
          <span className="mark" aria-hidden="true">§</span>
          <h1>Understand the law, one question at a time.</h1>
          <p>Ask a question and explore the official sources behind the answer.</p>
          <div className="examples">{examples[mode].map(example =>
            <button key={example} onClick={() => setDraft(example)}>{example} <span aria-hidden="true">↗</span></button>)}</div>
        </section>}
        {turns.map((turn, index) => <article key={index}>
          <p className="question">{turn.question}</p>
          <div className="answer">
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
        {busy && <p role="status">Looking for legal sources…</p>}
      </div>
      <form onSubmit={send}>
        <label htmlFor="question">Your question</label>
        <div className="composer"><textarea id="question" placeholder="Ask a legal question…" maxLength={3000}
          value={draft} onChange={event => setDraft(event.target.value)} />
          <button disabled={busy || !draft.trim()} type="submit">Send ↑</button></div>
        <small>Leave out names, addresses, and other identifying details.</small>
      </form>
    </main>
  </div>
}

createRoot(document.getElementById('root')!).render(<App />)
