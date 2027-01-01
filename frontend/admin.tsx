import React, {useEffect, useState} from 'react'
import type {User} from 'firebase/auth'
import {api, categories, estimate, type Dashboard, type Entry, type Source, type Settings} from './admin-data'
import './admin.css'
import config from './firebase-config.json'

const sections = ['Overview','AI & billing','Sources','Feedback','Features'] as const
const money = (n:number|null) => n==null ? 'Not set' : new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:4}).format(n)
const blank:Source = {id:'',title:'',jurisdiction:'US-CA',topic:'contract',url:'',excerpt:'',keywords:'',reviewedOn:null}
type Save = (path:string,method:string,body:unknown)=>Promise<boolean>

function Metrics({items}:{items:[string,string|number][]}) {
  return <dl>{items.map(([title,value])=><div key={title}><dt>{title}</dt><dd>{value.toLocaleString()}</dd></div>)}</dl>
}

function SourceEditor({entries,save}:{entries:Record<string,Entry>;save:Save}) {
  const [current,setCurrent] = useState('')
  const [form,setForm] = useState(blank)
  const entry = current ? entries[current] : undefined
  const [approved,confirmReview] = useState(false)
  function pick(id:string) {
    setCurrent(id)
    setForm(id ? entries[id].draft || entries[id].published || blank : blank)
    confirmReview(false)
  }
  function update(changes:Partial<Source>) {setForm({...form,...changes});confirmReview(false)}
  const unchanged = entry?.draft && Object.keys(form).every(key=>form[key as keyof Source]===entry.draft![key as keyof Source])
  async function act(action:string) {
    if (action==='retire' && !confirm('Remove this source from public search?')) return
    if(await save('admin/sources','POST',{source:form,revision:entry?.revision || 0,action}))pick('')
  }
  return <div className="desk">
    <div className="records">
      <button onClick={()=>pick('')}>+ New source</button>
      {Object.entries(entries).map(([id,row])=><button key={id} aria-pressed={current===id} onClick={()=>pick(id)}>
        {(row.draft || row.published)?.title}
        <small>{row.retired?'Retired · ':''}{row.draft?'Pending approval':row.published?.reviewedOn?'Reviewed '+row.published.reviewedOn:'Review pending'}</small>
      </button>)}
    </div>
    <section>
      <h2>{current?'Review source':'New source'}</h2>
      <p>Save a draft first. It stays separate from the current search results until approved.</p>
      <label>Source ID<input disabled={!!current} value={form.id} maxLength={80} onChange={e=>update({id:e.target.value})}/></label>
      <label>Title<input value={form.title} maxLength={200} onChange={e=>update({title:e.target.value})}/></label>
      <label>Jurisdiction<select value={form.jurisdiction} onChange={e=>update({jurisdiction:e.target.value,topic:'contract'})}>
        <option value="US-CA">California</option><option value="IN-MH">Maharashtra</option>
      </select></label>
      <label>Topic<select value={form.topic} onChange={e=>update({topic:e.target.value})}>
        <option value="contract">Contract</option>
        {form.jurisdiction==='US-CA' && <><option value="deposit">Deposit</option><option value="repair">Repair</option></>}
      </select></label>
      <label>Official HTTPS link<input type="url" value={form.url} maxLength={1500} onChange={e=>update({url:e.target.value})}/></label>
      <small>{form.jurisdiction==='US-CA'?'leginfo.legislature.ca.gov or selfhelp.courts.ca.gov':'www.indiacode.nic.in'}</small>
      <label>Excerpt<textarea rows={6} maxLength={4000} value={form.excerpt} onChange={e=>update({excerpt:e.target.value})}/></label>
      <label>Keywords<input maxLength={500} value={form.keywords} onChange={e=>update({keywords:e.target.value})}/></label>
      {unchanged && <>
        <a href={entry!.draft!.url} target="_blank" rel="noreferrer">Open official source ↗</a>
        <label className="toggle"><input type="checkbox" checked={approved} onChange={e=>confirmReview(e.target.checked)}/>I confirm legal review of this exact excerpt and its jurisdiction.</label>
      </>}
      <div className="buttons">
        <button disabled={!form.title.trim() || !form.excerpt.trim() || !form.url || !form.id || !!unchanged} onClick={()=>act('stage')}>Save draft</button>
        {unchanged && <button disabled={!approved} onClick={()=>act('approve')}>Approve and publish</button>}
        {entry?.published && !entry.retired && <button onClick={()=>act('retire')}>Retire</button>}
      </div>
    </section>
  </div>
}

function Controls({data,billing,save}:{data:Dashboard;billing:boolean;save:Save}) {
  const [form,setForm] = useState<Settings>({...data.settings,spendMonth:data.month,
    cloudSpend:data.settings.spendMonth===data.month?data.settings.cloudSpend:null})
  const usage=data.usage
  const rates = [['budget','Monthly cloud budget (₹)'],['cloudSpend','Cloud spend to date (₹, manual)'],
    ['inputRate','Gemini input (₹ per million tokens)'],['outputRate','Gemini output (₹ per million tokens)'],
    ['monthlyCalls','Monthly Gemini request limit (0 = unlimited)']] as const
  return <>
    {billing && <>
      <Metrics items={[
        ['Gemini requests reserved',usage.geminiCalls||0],['Gemini input tokens',usage.geminiInput||0],
        ['Gemini output incl. thinking',usage.geminiOutput||0],['Ollama calls',usage.ollamaCalls||0],
        ['Ollama tokens',(usage.ollamaInput||0)+(usage.ollamaOutput||0)],['Estimated Gemini cost',money(estimate(form,usage))]
      ]}/>
      <p>Estimates use reported tokens and the rates below. Failed or incomplete streams may lack token counts. Enter the actual monthly total from Google Cloud separately.</p>
      <a href={`https://console.cloud.google.com/billing?project=${config.projectId}`} target="_blank" rel="noreferrer">Open Cloud Billing ↗</a>
    </>}
    <section>
      <h2>{billing?'Budget and limits':'Feature availability'}</h2>
      {billing ? <>
        {form.budget!=null && form.budget>0 && form.cloudSpend!=null && <p>{Math.round(form.cloudSpend/form.budget*100)}% of budget used · {money(form.cloudSpend)} of {money(form.budget)}</p>}
        <p>These entries do not change Google Cloud billing. The request limit applies to this app in the UTC month, including failed attempts after reservation.</p>
        {rates.map(([key,title])=><label key={key}>{title}
          <input type="number" min="0" step={key==='monthlyCalls'?1:'any'} value={form[key]??''} onChange={e=>setForm({...form,[key]:e.target.value==='' && key!=='monthlyCalls'?null:Number(e.target.value)})}/>
        </label>)}
      </> : <>
        <p>Changes apply to new requests within 20 seconds. Enabling a connector still requires server configuration. Ollama is local only.</p>
        {(['gemini','ollama','feedback'] as const).map(key=><label className="toggle" key={key}>
          <input type="checkbox" checked={form[key]} onChange={e=>setForm({...form,[key]:e.target.checked})}/>
          {{gemini:'Gemini requests',ollama:'Local Ollama requests',feedback:'Answer reports'}[key]}
        </label>)}
      </>}
      <button disabled={!Number.isInteger(form.monthlyCalls) || form.monthlyCalls<0} onClick={()=>save('admin/settings','PUT',form)}>Save settings</button>
    </section>
  </>
}

export default function Admin({user}:{user:User|null}) {
  const [tab,select] = useState<typeof sections[number]>('Overview')
  const [data,setData] = useState<Dashboard>()
  const [notice,setNotice] = useState('')
  const [pending,setPending] = useState(false)
  const [health,setHealth] = useState('Checking')
  async function refresh(message='') {
    if (!user) return
    setPending(true);setNotice('')
    try {
      const token=await user.getIdTokenResult(true)
      if (token.claims.admin!==true) throw Error('This account does not have administrator access.')
      const response=await api(user,'admin')
      setData(response)
      setNotice(message)
      try {
        const check=await fetch('/api/v1/health',{cache:'no-store',signal:AbortSignal.timeout(5000)})
        setHealth(check.ok && await check.text()==='UP'?'Healthy':'Unavailable')
      } catch {setHealth('Unavailable')}
    } catch(e) {setData(undefined);setNotice((e as Error).message)}
    finally {setPending(false)}
  }
  useEffect(()=>{void refresh()},[user])
  const save:Save=async(path,method,body)=>{
    setPending(true);setNotice('')
    try {
      await api(user!,path,method,body)
      await refresh('Changes saved.')
      return true
    } catch(e) {setNotice((e as Error).message);return false}
    finally {setPending(false)}
  }
  const u=data?.usage || {}
  const open=data?.reports.filter(r=>!r.resolved).length||0
  return <main className="admin">
    <div className="admin-top"><a href="/chat">← Back to chat</a>
      {user && <button disabled={pending} onClick={()=>refresh()}>Refresh</button>}
    </div>
    <h1>Administration</h1>
    {!user && <p>Sign in with an administrator account to continue. <a href="/login?admin">Sign in →</a></p>}
    {(pending || notice) && <p aria-live="polite">{pending?'Updating…':notice}</p>}
    {data && <fieldset disabled={pending}>
      <p>{data.month} · UTC reporting month</p>
      <nav aria-label="Administration">{sections.map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{select(t);setNotice('')}}>{t}{t==='Feedback' && open?' ('+open+')':''}</button>)}</nav>
      {tab==='Overview' && <>
        <Metrics items={[
          ['Active chat owners · 30 days',data.active],['Owners of saved chats',data.owners],['Saved conversations',data.chats],
          ['Cases',data.cases],['Stored documents',data.files],['Original file sizes',(data.bytes/1048576).toFixed(2)+' MiB'],
          ['Questions this month',u.questions||0],['AI explanations',u.answered||0],['Service errors',u.errors||0],
          ['Mean processing time',u.questions?Math.round((u.elapsedMs||0)/u.questions)+' ms':'No data'],
          ['API health',health],['Open in latest 100 reports',open]
        ]}/>
        <p>Active owners have a saved conversation updated in the past 30 days. File sizes exclude database overhead. Health is a point-in-time check. Usage begins when reporting is enabled.</p>
        <a href={`https://console.cloud.google.com/monitoring/uptime?project=${config.projectId}`} target="_blank" rel="noreferrer">View uptime history in Cloud Monitoring ↗</a>
        {!!data.missed && <p>{data.missed} metric writes failed on this server instance.</p>}
      </>}
      {(tab==='Features' || tab==='AI & billing') && <Controls key={tab+data.settings.revision} data={data} billing={tab==='AI & billing'} save={save}/>}
      {tab==='Sources' && (data.external ? <p>Manage the external PostgreSQL catalog through its review and import process.</p> : <SourceEditor entries={data.sources} save={save}/>)}
      {tab==='Feedback' && <>
        <p>Latest 100 reports. Reports exclude messages, user identities and attachments.</p>
        {!data.reports.length && <p>No reports received.</p>}
        {data.reports.map(r=><section key={r.id}><strong>{categories[r.reason]} · {r.resolved?'Resolved':'Open'}</strong>
          <p>{new Date(r.created).toLocaleString()} · {r.topic} · {r.jurisdiction} · {r.sourceId||'No source selected'}</p>
          <button onClick={()=>save('admin/reports/'+r.id,'PUT',{resolved:!r.resolved})}>{r.resolved?'Reopen':'Mark resolved'}</button>
        </section>)}
      </>}
    </fieldset>}
  </main>
}
