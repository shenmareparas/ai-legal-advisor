import React, {useContext, useEffect, useRef, useState} from 'react'
import {createPortal} from 'react-dom'
import type {User} from 'firebase/auth'
import {collection, doc, getFirestore, onSnapshot, orderBy, query, runTransaction, serverTimestamp} from 'firebase/firestore'
import type {SavedChat} from './history'
import {Documents, ReviewButton} from './documents'
import {brief, calendar, dateLabel, dueCount, materials, newCase, ordered, taskState, today, type Case, type Entry} from './case-data'
import {downloadContent, printText} from './conversation'
import './cases.css'

const tabs = ['Overview','Records','Timeline','Tasks','Lawyer brief'] as const
type Tab = typeof tabs[number]
type Props = {user:User; busy:boolean; jurisdiction:string; active:string; openChat:(chat:SavedChat)=>boolean}
const locations:Record<string,string> = {'US-CA':'California','IN-MH':'Maharashtra'}
const cases = (user:User) => collection(getFirestore(),'users',user.uid,'cases')

async function commit(user:User, draft:Case, remove=false) {
  const {id,revision,...content} = draft
  const ref = id ? doc(cases(user),id) : doc(cases(user))
  await runTransaction(getFirestore(),async transaction=>{
    const current = await transaction.get(ref)
    if (id ? !current.exists() || current.data().revision !== revision : current.exists())
      throw Error('conflict')
    if (remove) transaction.delete(ref)
    else transaction.set(ref,{...content,revision:revision+1,updated:serverTimestamp()})
  })
  return {...draft,id:ref.id,revision:revision+1}
}

export default function Cases(props:Props) {
  const [items,setItems] = useState<Case[]>([])
  const [status,setStatus] = useState('Loading cases…')
  const [day,setDay] = useState(today())
  const [open,setOpen] = useState(false)
  const [retry,setRetry] = useState(0)
  useEffect(()=>{
    setStatus('Loading cases…')
    return onSnapshot(query(cases(props.user),orderBy('updated','desc')), snapshot=>{
      setItems(snapshot.docs.map(row=>({...row.data(),id:row.id} as Case)))
      setStatus('')
    },()=>setStatus('Could not load cases. Check your connection and case permissions.'))
  },[props.user,retry])
  useEffect(()=>{
    const tick = () => setDay(today())
    const timer = setInterval(tick,60000)
    window.addEventListener('focus',tick)
    return ()=>{clearInterval(timer);window.removeEventListener('focus',tick)}
  },[])
  const due = items.reduce((n,c)=>n+dueCount(c,day),0)
  return <>
    <button type="button" className="case-launch" disabled={props.busy} aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><path d="M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 10h18"/></svg>
      My cases {due>0 && <span>{due} due</span>}
    </button>
    {open && createPortal(<Workspace {...props} items={items} status={status} day={day}
      close={()=>setOpen(false)} retry={()=>setRetry(n=>n+1)}/>,document.body)}
  </>
}

function Workspace({user,jurisdiction,active,openChat,items,day,close,retry,status}:Props & {
  items:Case[]; day:string; close:()=>void; retry:()=>void; status:string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const main = useRef<HTMLDivElement>(null)
  const [draft,setDraft] = useState<Case|null>(null)
  const [tab,setTab] = useState<Tab>('Overview')
  const [dirty,setDirty] = useState(false)
  const [pending,setPending] = useState(false)
  const [error,setError] = useState('')
  const [chats,setChats] = useState<SavedChat[]>([])
  const [loading,setLoading] = useState('Loading saved chats…')
  const [search,setSearch] = useState('')
  const {files,status:fileStatus} = useContext(Documents)
  useEffect(()=>{ref.current?.showModal()},[])
  const needsRecords = tab==='Records' || tab==='Lawyer brief'
  useEffect(()=>{
    if (!needsRecords) return
    setLoading('Loading saved chats…')
    return onSnapshot(query(collection(getFirestore(),'users',user.uid,'chats'),orderBy('updated','desc')),rows=>{
      setChats(rows.docs.map(r=>({...r.data(),id:r.id} as SavedChat)))
      setLoading('')
    },()=>setLoading('Could not load saved chats. Reopen Records to retry.'))
  },[needsRecords,user])
  useEffect(()=>{main.current?.scrollTo(0,0)},[tab,draft?.id])
  function leave() {return !pending && (!dirty || confirm('Discard unsaved case changes?'))}
  function select(c:Case|null) {
    setDraft(c);setDirty(!!c && !c.id);setError('');setTab('Overview');setSearch('')
  }
  function patch(changes:Partial<Case>) {
    if (!draft) return
    setDraft({...draft,...changes});setDirty(true);setError('')
  }
  async function save(remove=false) {
    if (!draft || pending) return
    if (remove && !confirm('Delete this case, its timeline and tasks? Original chats and documents will remain.')) return
    if (!remove) {
      if (!draft.title.trim()) return setError('Give the case a title in Overview.')
      if (draft.events.some(e=>!e.date || !e.text.trim())) return setError('Enter a date and description for each timeline event.')
      if (draft.tasks.some(t=>!t.text.trim())) return setError('Enter a description for each task.')
    }
    setPending(true); setError('')
    try {
      const saved = await commit(user,{...draft,title:draft.title.trim()},remove)
      if (remove) select(null)
      else {setDraft(saved);setDirty(false)}
    } catch (e) {
      setError((e as Error).message==='conflict'
        ? 'This case changed elsewhere. Copy your edits, then reopen the latest version.'
        : 'Could not save. Check your connection and case permissions. Your edits are still here.')
    } finally {setPending(false)}
  }
  const records = draft && materials(draft,chats,files)
  const missing = draft && records ? draft.chatIds.length+draft.fileIds.length-records.linked.length-records.evidence.length : 0
  const ready = !loading && !fileStatus
  const preview = draft && tab==='Lawyer brief' && ready ? brief(draft,chats,files) : ''
  function toggle(key:'chatIds'|'fileIds',id:string) {
    if (!draft) return
    const ids=draft[key]
    if (!ids.includes(id) && ids.length>=100) return setError('Select up to 100 items of each type.')
    patch({[key]:ids.includes(id) ? ids.filter(value=>value!==id) : [...ids,id]})
  }
  const matches=(text:string)=>text.toLowerCase().includes(search.toLowerCase().trim())
  return <dialog ref={ref} className="case-dialog" aria-labelledby="cases-heading"
    onCancel={e=>{e.preventDefault();if(leave())close()}}>
    <div className="case-head">
      {draft && <button type="button" onClick={()=>{if(leave())select(null)}}>← All cases</button>}
      <h2 id="cases-heading">{draft ? draft.title.trim() || 'New case' : 'My cases'}</h2>
      <button type="button" aria-label="Close cases" onClick={()=>{if(leave())close()}}>×</button>
    </div>
    {draft && <div className="case-tabs">{tabs.map(t=><button type="button" key={t}
      aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</div>}
    <div className="case-body" ref={main}>
      {!draft ? <>
        <p>Organize saved chats, evidence and dates for a meeting with a lawyer. Case notes stay out of model requests.</p>
        {status ? <p>{status} {status.startsWith('Could') && <button onClick={retry}>Retry</button>}</p> : <>
          <button className="primary" onClick={()=>select(newCase(jurisdiction))}>+ New case</button>
          {items.map(c=><button className="case-card" key={c.id} onClick={()=>select(c)}>
            <strong>{c.title}</strong>
            <span>{locations[c.jurisdiction]} · {c.events.length} events · {c.tasks.filter(t=>!t.done).length} open tasks</span>
            {dueCount(c,day)>0 && <b>{dueCount(c,day)} due today or overdue</b>}
          </button>)}
        </>}
      </> : <fieldset disabled={pending}>
        {tab==='Overview' && <>
          <label>Case title<input maxLength={100} placeholder="Rental deposit dispute" value={draft.title} onChange={e=>patch({title:e.target.value})}/></label>
          <label>Jurisdiction<select value={draft.jurisdiction} onChange={e=>{
            if ((draft.chatIds.length || draft.fileIds.length) && !confirm('Changing jurisdiction will unlink the selected chats and files. Continue?')) return
            patch({jurisdiction:e.target.value,chatIds:[],fileIds:[]})
          }}>{Object.entries(locations).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
          <label>Background and goals<textarea rows={5} maxLength={8000} placeholder="What happened and what outcome do you want?" value={draft.notes} onChange={e=>patch({notes:e.target.value})}/></label>
          <label>Questions for counsel<textarea rows={3} maxLength={4000} value={draft.questions} onChange={e=>patch({questions:e.target.value})}/></label>
          <p>Use redacted details. Saving syncs this case to your account. Linked records remain separate.</p>
          {draft.id && <button className="case-delete" onClick={()=>save(true)}>Delete case</button>}
        </>}
        {needsRecords && !ready && <p>{loading || fileStatus}</p>}
        {needsRecords && ready && missing>0 && <p>{missing} unavailable records omitted. <button onClick={()=>patch({
          chatIds:records!.linked.map(c=>c.id),fileIds:records!.evidence.map(f=>f.id)
        })}>Remove broken links</button></p>}
        {tab==='Records' && ready && records && <>
          <p>Select saved records from {locations[draft.jurisdiction]}. Linking a chat does not automatically include its files.</p>
          <input type="search" aria-label="Find records" placeholder="Find a chat or document" value={search} onChange={e=>setSearch(e.target.value)}/>
          <h3>Chats · {records.linked.length} linked</h3>
          {!records.available.length && <p>No saved chats for this jurisdiction yet.</p>}
          {records.available.filter(chat=>matches(chat.turns[0].question)).map(chat=>
            <div className="case-row" key={chat.id}>
              <label><input type="checkbox" checked={draft.chatIds.includes(chat.id)} onChange={()=>toggle('chatIds',chat.id)}/>
                {chat.id===active ? 'Current · ' : ''}{chat.turns[0].question.slice(0,140)}</label>
              <button onClick={()=>{if(leave() && openChat(chat))close()}}>Open</button>
            </div>)}
          <h3>Evidence · {records.evidence.length} linked</h3>
          {!records.eligible.length && <p>Attach a document to a saved chat to link it here.</p>}
          {records.eligible.filter(f=>matches(f.name)).map(f=><div className="case-row" key={f.id}>
            <label><input type="checkbox" checked={draft.fileIds.includes(f.id)} onChange={()=>toggle('fileIds',f.id)}/>{f.name}</label>
            <ReviewButton label="Review" load={async()=>(await import('./files')).readFile(user,f)}/>
          </div>)}
        </>}
        {tab==='Timeline' && <Entries key="events" rows={draft.events} day={day} tasks={false} update={events=>patch({events})}/>}
        {tab==='Tasks' && <Entries key="tasks" rows={draft.tasks} day={day} tasks update={tasks=>patch({tasks})}/>}
        {preview && <>
          <p>Review before sharing. This includes the first question and references from selected chats, plus file names. Original files and replies are excluded.</p>
          <div className="case-actions"><button onClick={()=>downloadContent(preview,'lawyer-brief.txt')}>Download text</button>
            <button onClick={()=>printText(preview)}>Print or save PDF</button></div>
          <pre>{preview}</pre>
        </>}
      </fieldset>}
    </div>
    {draft && <div className="case-save">
      {error ? <span role="alert">{error}</span> : <span aria-live="polite">{pending?'Saving…':dirty?'Unsaved changes':'Saved'}</span>}
      <button className="primary" disabled={pending || !dirty} onClick={()=>save()}>Save case</button>
    </div>}
  </dialog>
}

function Entries({rows,day,tasks,update}:{rows:Entry[];day:string;tasks:boolean;update:(rows:Entry[])=>void}) {
  function change(id:string, values:Partial<Entry>) {
    update(rows.map(row=>row.id===id ? {...row,...values} : row))
  }
  return <>
    <p>{tasks ? 'Enter dates you have confirmed. My cases shows tasks due today or overdue. Import a calendar file to request a reminder one day earlier. Calendar copies do not update automatically.'
      : 'Record events in date order. Use dates from your records. The brief includes this timeline.'}</p>
    <button className="primary" disabled={rows.length>=100} onClick={()=>update([...rows,{id:crypto.randomUUID(),date:tasks?'':day,text:'',done:false}])}>
      {tasks?'+ Add task':'+ Add event'}
    </button>
    {ordered(rows).map(row=><section className="case-entry" key={row.id}>
      <div className="case-row">
        {tasks && <label><input type="checkbox" checked={row.done} onChange={e=>change(row.id,{done:e.target.checked})}/>{taskState(row,day)}</label>}
        <strong>{dateLabel(row.date)}</strong>
        <button onClick={()=>update(rows.filter(r=>r.id!==row.id))}>Remove</button>
      </div>
      <label>{tasks?'Task':'Event'}<textarea rows={2} maxLength={500} value={row.text} onChange={e=>change(row.id,{text:e.target.value})}/></label>
      <label>{tasks?'Due date (optional)':'Event date'}<input type="date" min="0001-01-01" max="9999-12-31" value={row.date} onChange={e=>change(row.id,{date:e.target.value})}/></label>
      {tasks && row.date && !row.done && <button onClick={()=>downloadContent(calendar(row),'case-task.ics','text/calendar')}>Add to calendar · private title</button>}
    </section>)}
  </>
}
