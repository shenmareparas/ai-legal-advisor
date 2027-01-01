import React, {useRef, useState} from 'react'
import type {User} from 'firebase/auth'
import type {Turn} from './src'
import {api, categories} from './admin-data'

export function Feedback({user,mode,jurisdiction,turn}:{user:User;mode:string;jurisdiction:string;turn:Turn}) {
  const dialog=useRef<HTMLDialogElement>(null)
  const [reason,choose]=useState('incorrect')
  const [sourceId,select]=useState('')
  const [status,setStatus]=useState('')
  const options=turn.sources.filter(s=>s.id && s.id!=='help')
  async function send(){
    setStatus('Sending…')
    try {
      await api(user,'feedback','POST',{reason,sourceId,topic:mode,jurisdiction})
      setStatus('Reported')
      dialog.current?.close()
    } catch {setStatus('Could not send. Check your connection and try again.')}
  }
  return <>
    <button type="button" disabled={status==='Reported'} onClick={()=>dialog.current?.showModal()}>{status==='Reported' ? status : 'Report answer'}</button>
    <dialog className="model-dialog" ref={dialog} aria-label="Report answer">
      <div><strong>Report answer</strong><button type="button" aria-label="Close report" onClick={()=>dialog.current?.close()}>×</button></div>
      <p>Share only the issue, topic, jurisdiction and optional source. Your messages and files stay out of this report.</p>
      <select aria-label="Issue" value={reason} onChange={e=>choose(e.target.value)}>
        {Object.entries(categories).map(([id,label])=><option key={id} value={id}>{label}</option>)}
      </select>
      {!!options.length && <select aria-label="Related source" value={sourceId} onChange={e=>select(e.target.value)}>
        <option value="">No specific source</option>
        {options.map((s,i)=><option key={i} value={s.id}>{s.title}</option>)}
      </select>}
      <p aria-live="polite">{status}</p>
      <button type="button" disabled={status==='Sending…'} onClick={send}>Submit report</button>
    </dialog>
  </>
}
