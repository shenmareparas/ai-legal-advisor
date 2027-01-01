import {expect,test} from 'bun:test'
import {brief,calendar,dueCount,materials,newCase,ordered,taskState,today} from './case-data'
import type {SavedChat} from './history'
import type {Attachment} from './files'

const task = {id:'6fa1c2da-5b2b-48f5-b226-1ca75c452c1f',date:'2027-04-12',text:'Private task',done:false}
const record = {...newCase('US-CA'),title:'Sample',chatIds:['first','foreign','missing'],fileIds:['one','foreign']}
const chat:SavedChat = {id:'first',revision:1,mode:'renter',jurisdiction:'US-CA',turns:[
  {question:'Selected question',message:'Excluded answer',sources:[
    {title:'Example',topic:'deposit',jurisdiction:'US-CA',excerpt:'',url:'https://example.org'},
    {title:'Ignore',topic:'deposit',jurisdiction:'US-CA',excerpt:'',url:'javascript:example'}
  ]}
]}
const chats = [chat,{...chat,id:'second',turns:[{question:'Unlinked',message:'',sources:[]}]},
  {...chat,id:'foreign',jurisdiction:'IN-MH',turns:[{question:'Other region',message:'',sources:[]}]}]
const file:Attachment = {id:'one',chatId:'first',name:'Letter.pdf',turn:0,title:'',created:0,size:4}
const files = [file,{...file,id:'two',name:'Hidden.txt'},{...file,id:'foreign',chatId:'foreign',name:'Other file'}]

test('cases isolate selected records and filter by jurisdiction',()=>{
  const data = materials(record,chats,files)
  expect(data.linked).toEqual([chat])
  expect(data.evidence).toEqual([file])
  expect(materials(newCase('US-CA'),chats,files).linked).toEqual([])
})

test('brief uses linked records, dates and user questions without reply text',()=>{
  const text = brief({...record,questions:'Ask counsel',events:[task,{...task,date:'2025-01-01'}]},chats,files)
  for(const value of ['Letter.pdf','Review pending','Selected question','Ask counsel','https://example.org'])
    expect(text).toContain(value)
  for(const value of ['Other region','Unlinked','Excluded answer','Hidden.txt','javascript:','Other file'])
    expect(text).not.toContain(value)
  expect(text.indexOf('2025-01-01')).toBeLessThan(text.indexOf('2027-04-12'))
})

test('local dates, deadlines and undated or completed tasks stay distinct',()=>{
  const day = today(new Date(2027,3,12,0,1))
  const tasks = [{...task,done:true},{...task,date:''},task,{...task,date:'2027-03-01'},{...task,date:'2027-05-01'}]
  expect(day).toBe('2027-04-12')
  expect(dueCount({...record,tasks},day)).toBe(2)
  expect(ordered(tasks).map(t=>taskState(t,day))).toEqual(['Overdue','Due today','Upcoming','Open','Done'])
  expect(tasks[0].done).toBe(true)
})

test('calendar file omits private details and carries a one-day reminder',()=>{
  const data=calendar(task,new Date('2027-03-01T00:00:00Z'))
  expect(data).toContain('DTSTART;VALUE=DATE:20270412\r\n')
  expect(data).toContain('TRIGGER:-P1D')
  expect(data).not.toContain(task.text)
  expect(()=>calendar({...task,done:true})).toThrow()
  expect(()=>calendar({...task,date:''})).toThrow()
})
