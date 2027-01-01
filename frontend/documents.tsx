import React, {useContext, useEffect, useRef, useState} from 'react'
import type { User } from 'firebase/auth'
import type { Attachment } from './files'
import {createPortal} from 'react-dom'

const ReviewDialog = React.lazy(() => import('./review-dialog'))

export function ReviewButton({initial=[], load, disabled, label='Review files'}:{
  initial?: File[]; load?:()=>Promise<File>; disabled?:boolean; label?:string
}) {
  const [open,setOpen] = useState(false)
  return <>
    <button type="button" className="review-trigger" disabled={disabled} aria-haspopup="dialog"
      onClick={()=>setOpen(true)}>{label}</button>
    {open && createPortal(<React.Suspense fallback={<p className="loading">Opening review…</p>}>
      <ReviewDialog initial={initial} load={load} close={()=>setOpen(false)}/>
    </React.Suspense>, document.body)}
  </>
}

export function useDocuments(user: User | null) {
  const [files, setFiles] = useState<Attachment[]>([])
  const [status, setStatus] = useState('Loading documents…')
  useEffect(() => {
    if (!user) return
    let unsubscribe: (() => void) | undefined
    let cancelled = false
    const failed = () => setStatus('Could not load documents. Refresh to try again.')
    import('./files').then(({watchFiles}) => {
      if (!cancelled) unsubscribe = watchFiles(user, rows => {setFiles(rows); setStatus('')}, failed)
    }).catch(failed)
    return () => { cancelled = true; unsubscribe?.() }
  }, [user])
  return {user,files,status}
}

export const Documents = React.createContext<ReturnType<typeof useDocuments>>({user:null,files:[],status:''})

export function Paperclip() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <path d="m20 11-9 9a6 6 0 0 1-8-9l9-9a4.5 4.5 0 0 1 6.5 6.3L9 18a2.5 2.5 0 0 1-3.5-3.5L14 6"/>
  </svg>
}

export const sizeLabel = (bytes:number) => bytes >= 1048576 ? (bytes/1048576).toFixed(1)+' MB' : Math.ceil(bytes/1024)+' KB'

export function FileList({chatId, turn, busy}: {chatId?: string; turn?: number; busy: boolean}) {
  const {files, user, status} = useContext(Documents)
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  const rows = files.filter(file => (chatId === undefined || chatId === file.chatId) && (turn === undefined || turn === file.turn))
  if (!user || (turn !== undefined && !rows.length)) return null
  async function act(file: Attachment, remove: boolean) {
    if (!user || (remove && !confirm('Delete “'+file.name+'” from this chat and your profile? Messages and replies will stay.'))) return
    setWorking(true)
    setError('')
    try {
      const store = await import('./files')
      if (remove) await store.deleteFile(user,file)
      else await store.downloadFile(user,file)
    } catch { setError('Could not '+(remove ? 'delete' : 'download')+' the file. Try again.') }
    finally { setWorking(false) }
  }
  return <div className={turn === undefined ? 'file-list' : 'file-list inline-files'}>
    {turn === undefined && <h3>{chatId === undefined ? 'All documents' : 'Chat documents'} ({rows.length})</h3>}
    {turn === undefined && (status || !rows.length) && <p>{status || 'No documents uploaded yet.'}</p>}
    {rows.map(file => <div key={file.id} className="file-row">
      <button type="button" disabled={working} onClick={() => act(file,false)} title={'Download '+file.name} aria-label={'Download '+file.name}>
        <Paperclip/><span><b>{file.name}</b><small>{sizeLabel(file.size)} · {chatId === undefined ? file.title : 'Download'}</small></span>
      </button>
      <ReviewButton label="Review" disabled={busy || working} load={async ()=>(await import('./files')).readFile(user,file)}/>
      {turn === undefined && <button type="button" disabled={busy || working} aria-label={'Delete '+file.name} onClick={() => act(file,true)}>Delete</button>}
    </div>)}
    {error && <p role="alert">{error}</p>}
  </div>
}

export function ChatDocuments({chatId,busy}:{chatId:string;busy:boolean}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const {files} = useContext(Documents)
  const count = files.filter(file => file.chatId === chatId).length
  return <>
    <button className="file-trigger" aria-label={'Chat documents ('+count+')'} title="Chat documents" onClick={() => dialog.current?.showModal()}>
      <Paperclip/><span>Files</span>{count}
    </button>
    <dialog className="account documents-dialog" ref={dialog} aria-label="Chat documents">
      <button className="close" aria-label="Close documents" onClick={() => dialog.current?.close()}>×</button>
      <FileList chatId={chatId} busy={busy}/>
    </dialog>
  </>
}
