import type { User } from 'firebase/auth'
import { Bytes, collection, doc, getDoc, getDocs, getFirestore, onSnapshot, query, serverTimestamp, where, writeBatch, type WriteBatch } from 'firebase/firestore'

export type Attachment = {
  id: string
  name: string
  size: number
  chatId: string
  title: string
  turn: number
  created: number
}

const db = getFirestore()
const files = (user: User) => collection(db, 'users', user.uid, 'files')
const chunkSize = 768 * 1024
const chunks = (size: number) => Array.from({length: Math.ceil(size / chunkSize)}, (_,i) => String(i))

export function watchFiles(user: User, update: (files: Attachment[]) => void, failed: () => void) {
  return onSnapshot(files(user), snapshot => {
    const result = snapshot.docs.map(row => {
      const data = row.data({serverTimestamps:'estimate'})
      return {...data, id: row.id, created: data.created.toMillis()} as Attachment
    })
    update(result.sort((a,b) => b.created - a.created))
  }, failed)
}

// Keep binary data out of history queries. Commit every part and the chat in one write.
export async function addFiles(batch: WriteBatch, user: User, chatId: string, title: string, turn: number, uploads: File[]) {
  for (const file of uploads) {
    const ref = doc(files(user))
    batch.set(ref, {chatId, title: title.slice(0,100), turn, name:file.name, size:file.size, created:serverTimestamp()})
    const data = new Uint8Array(await file.arrayBuffer())
    for (const index of chunks(file.size)) {
      const offset = Number(index)*chunkSize
      batch.set(doc(ref,'parts',index), {data:Bytes.fromUint8Array(data.subarray(offset, offset+chunkSize))})
    }
  }
}

export async function readFile(user: User, file: Attachment) {
  const ref = doc(files(user),file.id)
  const parts = await Promise.all(chunks(file.size).map(async index => {
    const part = await getDoc(doc(ref,'parts',index))
    if (!part.exists()) throw new Error()
    return part.data().data.toUint8Array()
  }))
  return new File(parts, file.name, {type:'application/octet-stream'})
}

export async function downloadFile(user: User, file: Attachment) {
  const url = URL.createObjectURL(await readFile(user,file))
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

function removeParts(batch: WriteBatch, user: User, file: Attachment) {
  const ref = doc(files(user), file.id)
  for (const index of chunks(file.size)) batch.delete(doc(ref,'parts',index))
  batch.delete(ref)
}

export async function deleteFile(user: User, file: Attachment) {
  const batch = writeBatch(db)
  removeParts(batch,user,file)
  await batch.commit()
}

export async function deleteChat(user: User, id: string) {
  const rows = await getDocs(query(files(user), where('chatId','==',id)))
  const batch = writeBatch(db)
  for (const row of rows.docs) removeParts(batch,user,{...row.data(),id:row.id} as Attachment)
  batch.delete(doc(db,'users',user.uid,'chats',id))
  await batch.commit()
}
