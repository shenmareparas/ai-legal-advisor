import type {SavedChat} from './history'
import type {Attachment} from './files'

export type Entry = {id:string; text:string; date:string; done:boolean}
export type Case = {
  id:string; revision:number; title:string; jurisdiction:string; notes:string; questions:string
  chatIds:string[]; fileIds:string[]; events:Entry[]; tasks:Entry[]
}

export function newCase(jurisdiction:string):Case {
  return {id:'',revision:0,title:'',jurisdiction,notes:'',questions:'',chatIds:[],fileIds:[],events:[],tasks:[]}
}

export function today(now = new Date()) {
  return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')
}

export function dateLabel(date:string) {
  return date ? new Date(date+'T12:00:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}) : 'No due date'
}

export function taskState(task:Entry, day:string) {
  if (task.done) return 'Done'
  if (!task.date) return 'Open'
  if (task.date === day) return 'Due today'
  return task.date < day ? 'Overdue' : 'Upcoming'
}

export function dueCount(c:Case, day:string) {
  return c.tasks.filter(t=>!t.done && t.date && t.date <= day).length
}

export function ordered(entries:Entry[]) {
  return [...entries].sort((a,b)=>Number(a.done)-Number(b.done) ||
    (a.date || '9999-12-31').localeCompare(b.date || '9999-12-31'))
}

export function materials(c:Case, chats:SavedChat[], files:Attachment[]) {
  const available = chats.filter(chat=>chat.jurisdiction === c.jurisdiction)
  const ids = new Set(available.map(chat=>chat.id))
  const eligible = files.filter(file=>ids.has(file.chatId))
  return {
    available, eligible,
    linked:available.filter(chat=>c.chatIds.includes(chat.id)),
    evidence:eligible.filter(file=>c.fileIds.includes(file.id))
  }
}

export function brief(c:Case, chats:SavedChat[], files:Attachment[]) {
  const {linked,evidence} = materials(c,chats,files)
  const refs = new Set<string>()
  for (const chat of linked) for (const turn of chat.turns) for (const source of turn.sources) {
    if (source.jurisdiction === c.jurisdiction && /^https:\/\//i.test(source.url))
      refs.add(source.title+' · '+(source.reviewedOn ? 'Reviewed '+source.reviewedOn : 'Review pending')+'\n'+source.url)
  }
  const section = (heading:string, rows:string[]) => heading+'\n'+(rows.filter(Boolean).join('\n') || 'None recorded')
  return [
    'Lawyer brief · '+c.title,
    c.jurisdiction === 'IN-MH' ? 'Maharashtra, India' : 'California, USA',
    'Prepared from personal notes and selected records. Confirm facts and dates with counsel.',
    section('Background and goals',[c.notes]),
    section('Timeline',ordered(c.events).map(e=>e.date+' · '+e.text)),
    section('Evidence inventory',evidence.map(f=>'• '+f.name)),
    section('Questions for counsel',[c.questions]),
    section('Tasks',ordered(c.tasks).map(t=>(t.done ? '[Done] ' : '[Open] ')+(t.date ? t.date+' · ' : '')+t.text)),
    section('Linked chats · first question',linked.map(chat=>'• '+chat.turns[0].question)),
    section('References to check',[...refs])
  ].join('\n\n')
}

// Keep case details out of calendar entries, which may sync to shared calendars.
export function calendar(task:Entry, now = new Date()) {
  if (task.done || !/^\d{4}-\d{2}-\d{2}$/.test(task.date) || !/^[\da-f-]{36}$/i.test(task.id))
    throw Error('A dated, open task is required.')
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//AI Legal Advisor//Case tasks//EN',
    'BEGIN:VEVENT','UID:'+task.id+'@legal.shenmareparas.tech',
    'DTSTAMP:'+now.toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z'),
    'DTSTART;VALUE=DATE:'+task.date.replaceAll('-',''),'SUMMARY:Review case task','CLASS:PRIVATE',
    'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-P1D','DESCRIPTION:Review case task',
    'END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n')
}
