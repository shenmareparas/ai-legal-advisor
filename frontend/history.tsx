import React, { useEffect, useState } from 'react'
import type { User } from 'firebase/auth'
import type { Turn } from './src'
import type { Props } from './account'
import { collection, writeBatch, doc, onSnapshot, getFirestore, limit, orderBy, query, serverTimestamp, type QueryDocumentSnapshot } from 'firebase/firestore'

import { addFiles, deleteChat } from './files'

const db = getFirestore()
const chats = (user: User) => collection(db, 'users', user.uid, 'chats')

export type SavedChat = {
  id: string
  revision: number
  mode: string
  jurisdiction: string
  turns: Turn[]
}

export async function saveChat(user: User, chat: SavedChat, uploads: File[]) {
  const { id, ...data } = chat
  const ref = id ? doc(chats(user), id) : doc(chats(user))
  const revision = chat.revision + 1
  const batch = writeBatch(db)
  await addFiles(batch, user, ref.id, data.turns[0].question, data.turns.length-1, uploads)
  batch.set(ref, { ...data, revision, updated: serverTimestamp() })
  await batch.commit()
  return { id: ref.id, revision }
}

function dateGroup(date: Date) {
  const today = new Date()
  today.setHours(0,0,0,0)
  if (date >= today) return 'Today'
  today.setDate(today.getDate()-1)
  if (date >= today) return 'Yesterday'
  today.setDate(today.getDate()-6)
  return date >= today ? 'Previous 7 days' : date.toLocaleDateString(undefined,{month:'long',year:'numeric'})
}

export default function History({user, busy, active, openChat, reset}: Props & {user: User}) {
  const [rows, setRows] = useState<QueryDocumentSnapshot[]>([])
  const [search, setSearch] = useState('')
  const [count, setCount] = useState(25)
  const [waiting, setWaiting] = useState(true)
  const [notice, setNotice] = useState('')
  const [retry, setRetry] = useState(0)
  const term = search.trim().toLowerCase()
  const searching = !!term
  useEffect(() => {
    setWaiting(true)
    setNotice('')
    const recent = query(chats(user), orderBy('updated','desc'))
    return onSnapshot(searching ? recent : query(recent, limit(count+1)), snapshot => {
      setRows(snapshot.docs)
      setWaiting(false)
    }, () => {
      setWaiting(false)
      setNotice('Could not load chats.')
    })
  }, [user, count, searching, retry])

  async function remove(row: QueryDocumentSnapshot) {
    if (!confirm('Permanently delete this chat and its documents?')) return
    try {
      await deleteChat(user, row.id)
      if (row.id === active) reset()
    } catch { setNotice('Could not delete this chat.') }
  }
  const visible = searching ? rows.filter(row => row.data().turns.some((turn: Turn) =>
    [turn.question,turn.message].some(text => text?.toLowerCase().includes(term)))) : rows.slice(0,count)
  let group = ''
  return <>
    <div className="chat-search">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
      <input type="search" aria-label="Search chats" placeholder="Search chats" value={search} onChange={event => setSearch(event.target.value)}/>
    </div>
    <div className="history-list">
      {visible.map(row => {
        const data = row.data({serverTimestamps:'estimate'})
        const title = data.turns[0]?.question || 'Untitled chat'
        const date = dateGroup(data.updated.toDate())
        const heading = group !== date
        group = date
        return <React.Fragment key={row.id}>
          {heading && <h3>{date}</h3>}
          <div className="chat-row" data-active={row.id === active}>
            <button disabled={busy} aria-current={row.id === active ? 'page' : undefined} title={title}
              onClick={() => openChat({...data, id: row.id} as SavedChat)}>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
                <path d="M20.5 13a5 5 0 0 1-5 5H10l-6 3v-5.4A5 5 0 0 1 3 13V9a5 5 0 0 1 5-5h7.5a5 5 0 0 1 5 5Z"/>
              </svg>
              <span>{title}</span>
            </button>
            <button className="delete-chat" disabled={busy} aria-label={'Delete chat: '+title} title="Delete chat" onClick={() => remove(row)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>
              </svg>
            </button>
          </div>
        </React.Fragment>
      })}
      {notice ? <p role="alert">{notice} <button onClick={() => setRetry(retry+1)}>Retry</button></p> :
        waiting ? <small>Loading chats…</small> : !visible.length ? <small>{searching ? 'No matching chats.' : 'Your first chat will appear here.'}</small> :
        !searching && rows.length > count && <button className="older" onClick={() => setCount(count+25)}>Show older chats</button>}
    </div>
  </>
}
