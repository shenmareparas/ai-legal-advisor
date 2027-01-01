import React, {useEffect, useMemo, useRef, useState} from 'react'
import {analyze, compare, textOf, type DocumentText} from './review'
import {formats, readDocument, validate} from './extract'
import {downloadText} from './conversation'

type Tab = 'Summary' | 'Clause flags' | 'Compare' | 'Text'
type Load = () => Promise<File>

function Report({docs}: {docs:DocumentText[]}) {
  const [index, select] = useState(0)
  const [tab, show] = useState<Tab>(docs.length === 2 ? 'Compare' : 'Summary')
  const doc = docs[index]
  const {summary, groups} = useMemo(() => analyze(doc), [doc])
  const diff = useMemo(() => docs.length === 2 ? compare(textOf(docs[0]),textOf(docs[1])) : null,[docs])
  const location = (page:number) => doc.paged ? ' · Page '+page : ''
  const tabs:Tab[] = ['Summary','Clause flags','Text']
  if (diff) tabs.push('Compare')
  return <>
    <div className="review-tabs">{tabs.map(label =>
      <button key={label} type="button" aria-pressed={tab===label} onClick={() => show(label)}>
        {label}{label==='Clause flags' ? ' ('+groups.length+')' : ''}
      </button>)}</div>
    {docs.some(d => d.limited) && <p className="review-warning">Partial review. Only the first 50 PDF pages or 80,000 characters per file are included.</p>}
    {docs.some(d => d.pages.some(p => p.ocr)) && <p className="review-warning">English OCR used. Check names, amounts and dates against the originals. Blank or illegible pages may be missing.</p>}
    {tab !== 'Compare' && <>
      {docs.length > 1 && <select aria-label="Version to review" value={index} onChange={e=>select(Number(e.target.value))}>
        {docs.map((d,i)=><option key={i} value={i}>{i ? 'Revised' : 'Original'} · {d.name}</option>)}
      </select>}
      <p className="review-file">{doc.name} · {textOf(doc).length.toLocaleString()} characters</p>
    </>}
    {tab === 'Summary' && <>
      <p>Selected passages from the document. Check the full text for exceptions.</p>
      {summary.map(({title,value,page},i)=><section key={i}>
        <strong>{title}{location(page)}</strong>
        {value.length > 600 ? <details><summary>{value.slice(0,280)}…</summary><blockquote>{value}</blockquote></details>
          : <blockquote>{value}</blockquote>}
      </section>)}
    </>}
    {tab === 'Clause flags' && <>
      <p>Keyword matches identify questions to ask. They can miss risks or flag harmless wording.</p>
      {!groups.length && <p>No matching phrases found. This does not establish that the agreement is safe.</p>}
      {groups.map(group=><details key={group.title}>
        <summary>{group.title} ({group.passages.length})</summary>
        <p>{group.question}</p>
        {group.passages.map(({page,value},i)=><blockquote key={i}>
          {doc.paged && <b>Page {page} · </b>}{value}
        </blockquote>)}
      </details>)}
    </>}
    {tab === 'Text' && <>
      <button type="button" className="review-action" onClick={()=>downloadText(textOf(doc))}>Download extracted text</button>
      {doc.pages.map(p=><section key={p.page}>
        {doc.paged && <strong>Page {p.page}{p.ocr ? ' · OCR' : ''}</strong>}
        <p className="review-text">{p.text || 'No readable text'}</p>
      </section>)}
    </>}
    {tab === 'Compare' && diff && <>
      <p><del>Removed</del> from {docs[0].name}</p>
      <p><ins>Added</ins> in {docs[1].name}</p>
      <p>Comparison ignores spacing and formatting. Check the originals for OCR errors.</p>
      {diff.coarse && <p>These versions differ substantially. Showing both texts in full.</p>}
      {!diff.parts.some(p=>p.added || p.removed) && <strong>No differences in the extracted text.</strong>}
      <section className="redline">{diff.parts.map((p,i)=>p.added ? <ins key={i}>{p.value}</ins>
        : p.removed ? <del key={i}>{p.value}</del> : p.value)}</section>
    </>}
  </>
}

export default function ReviewDialog({initial,load,close}:{initial:File[]; load?:Load; close:()=>void}) {
  const ref = useRef<HTMLDialogElement>(null)
  const active = useRef<AbortController | null>(null)
  const [files, setFiles] = useState(initial.length > 2 ? [] : initial)
  const [docs, setDocs] = useState<DocumentText[]>([])
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  useEffect(()=>{
    ref.current?.showModal()
    if (load) {
      let mounted = true
      setStatus('Opening saved document…')
      load().then(file=>{if(mounted) setFiles([file])})
        .catch(()=>{if(mounted) setError('Could not open this file. Try downloading it first.')})
        .finally(()=>{if(mounted) setStatus('')})
      return ()=>{mounted=false; active.current?.abort()}
    }
    return ()=>active.current?.abort()
  },[])
  function choose(index:number, file?:File) {
    if (!file) return
    try {
      validate(file)
      setFiles(index === 0 ? [file,...files.slice(1)] : [files[0],file])
      setError('')
    } catch(e){setError((e as Error).message)}
  }
  async function run() {
    const controller = new AbortController()
    active.current = controller
    setError('')
    try {
      const results = []
      for (const file of files) {
        setStatus('Reading '+file.name+'…')
        results.push(await readDocument(file,controller.signal,setStatus))
      }
      controller.signal.throwIfAborted()
      setDocs(results)
    } catch (e) {
      if (!controller.signal.aborted) setError((e as Error).message)
    } finally {
      setStatus('')
      active.current=null
    }
  }
  return <dialog ref={ref} className="review-dialog" aria-labelledby="review-title" onClose={close}
    onDragOver={e=>{e.preventDefault();e.stopPropagation()}} onDrop={e=>{
      e.preventDefault();e.stopPropagation()
      if (status || docs.length) return
      const next = Array.from(e.dataTransfer.files)
      try {
        if (!next.length || next.length > 2) throw Error('Drop one file or two versions together.')
        next.forEach(validate)
        setFiles(next);setError('')
      } catch(err){setError((err as Error).message)}
    }}>
    <div className="review-top">
      <h2 id="review-title">Document review</h2>
      <button type="button" aria-label="Close review" onClick={()=>ref.current?.close()}>×</button>
    </div>
    {docs.length ? <>
      <button className="review-action" type="button" onClick={()=>setDocs([])}>← Change files</button>
      <Report docs={docs}/>
    </> : <>
      <p>See key passages and clauses to check, or compare two versions. Review runs in this browser without sending text to a model or saving a new copy.</p>
      <p>PDF, DOCX, TXT, PNG or JPEG · 4 MB per file · English OCR for images and scanned PDF pages</p>
      {initial.length > 0 && <div className="review-staged">
        <strong>Choose from chat attachments</strong>
        {initial.map((file,i)=><button className="review-action" type="button" key={i}
          aria-pressed={files.includes(file)} disabled={!!status || (files.length===2 && !files.includes(file))}
          onClick={()=>{
            setFiles(files.includes(file) ? files.filter(f=>f!==file) : [...files,file])
            setError('')
          }}>{files.includes(file) ? '✓ ' : ''}{file.name}</button>)}
      </div>}
      {[0,1].map(i=><div className="review-slot" key={i}>
        <label>{i ? 'Revised version (optional)' : 'Original document'}
          <span>{files[i]?.name || (i ? 'Choose a second file to compare' : 'Choose a file or drop files here')}</span>
          <input type="file" accept={formats} disabled={!!status || (i===1 && !files[0])}
            onChange={e=>{choose(i,e.target.files?.[0]); e.target.value=''}}/>
        </label>
        {files[i] && <button type="button" disabled={!!status} onClick={()=>{setFiles(files.filter((_,j)=>j!==i));setError('')}}>Remove</button>}
      </div>)}
      {files.length===2 && <button type="button" className="review-action" disabled={!!status} onClick={()=>setFiles([files[1],files[0]])}>Swap versions</button>}
      {error && <p role="alert">{error}</p>}
      {status ? <div aria-live="polite"><p>{status}</p>{active.current &&
        <button type="button" className="review-action" onClick={()=>active.current?.abort()}>Cancel</button>}</div>
        : <button className="primary" type="button" disabled={!files.length} onClick={run}>{files.length===2 ? 'Compare documents' : 'Review document'}</button>}
    </>}
    <small>For information only. Verify the wording with the original and ask a lawyer about your situation.</small>
  </dialog>
}
