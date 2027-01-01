import {expect,test} from 'bun:test'
import {analyze,compare,textOf,type DocumentText} from './review'
import {documentText,readDocument,validate} from './extract'

const input:DocumentText = {name:'sample.pdf',limited:false,paged:true,pages:[
  {page:1,text:'Agreement between A and B. Rent is ₹20,000 each month.'},
  {page:2,text:'The lease renews automatically. Give 30 days of notice. Late fees apply.'}
]}
const file = (name:string, content:string)=>new File([content], name)
test('extractive summary keeps the original passage and page',()=>{
  const report = analyze(input)
  expect(report.summary.find(p=>p.title==='Amounts')).toEqual({title:'Amounts',value:'Rent is ₹20,000 each month.',page:1})
  for(const p of report.summary) expect(textOf(input)).toContain(p.value)
  expect(report.groups.map(g=>g.title)).toEqual(['Automatic renewal','Fees and penalties'])
  expect(report.groups[0].passages[0].page).toBe(2)
})
test('no matches do not create extra clauses',()=>{
  expect(analyze({...input,pages:[{page:1,text:'This is a test.'}]}).groups).toEqual([])
})
test('comparison keeps both versions reconstructible and preserves numbers',()=>{
  const before='Pay $50 in 30 days.', after='Pay $500 in 15 days.'
  const {parts}=compare(before,after)
  expect(parts.filter(p=>!p.added).map(p=>p.value).join('')).toBe(before)
  expect(parts.filter(p=>!p.removed).map(p=>p.value).join('')).toBe(after)
  const reversed = compare(after,before).parts
  expect(reversed.filter(p=>!p.removed).map(p=>p.value).join('')).toBe(before)
  expect(compare('test\n  text','test text').parts.some(p=>p.added||p.removed)).toBe(false)
})
test('chat and review enforce separate limits and cancellation',async()=>{
  const controller=new AbortController()
  const doc=file('sample.txt','a'.repeat(16000))
  const review=await readDocument(doc,controller.signal,()=>{},15000)
  expect(review.limited).toBe(true)
  expect(textOf(review).length).toBe(15000)
  const chat=await documentText([doc,doc],controller.signal,()=>{})
  expect(chat.length).toBe(12000)
  controller.abort()
  await expect(readDocument(doc,controller.signal,()=>{})).rejects.toThrow()
})
test('rejects files that cannot be safely read',async()=>{
  for (const doc of [file('empty.txt',''),file('unknown.bin','binary'),file('big.txt','x'.repeat(4194305))])
    expect(()=>validate(doc)).toThrow()
  await expect(readDocument(file('sample.txt','a\0b'),new AbortController().signal,()=>{})).rejects.toThrow()
})
