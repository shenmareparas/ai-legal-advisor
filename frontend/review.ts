import {diffWordsWithSpace} from 'diff'

export type PageText = {page: number; text: string; ocr?: boolean}
export type DocumentText = {name: string; pages: PageText[]; limited: boolean; paged: boolean}

const checks: [string, RegExp, string][] = [
  ['Automatic renewal', /\b(auto(?:matic(?:ally)?)?[- ]renew\w*|renew\w* automatically|rolls? over)\b/i, 'How much notice is required to prevent renewal?'],
  ['Cancellation', /\b(terminat\w*|cancel\w*|early exit|notice period)\b/i, 'Who can end the agreement, when, and at what cost?'],
  ['Fees and penalties', /\b(late fees?|penalt\w*|non[- ]?refundable|liquidated damages|surcharges?|late payment)\b/i, 'What triggers the charge and is there a maximum?'],
  ['Liability', /\b(indemn\w*|hold harmless|liabilit\w*|liable|waiv\w*)\b/i, 'Which losses does each party cover? Are there limits or exclusions?'],
  ['Changes by one party', /\b(sole discretion|without (?:prior )?notice|unilateral\w*|reserves? the right to (?:change|modify|amend))\b/i, 'Can terms or prices change without your agreement?'],
  ['Disputes', /\b(arbitrat\w*|class action|governing law|exclusive jurisdiction|venue)\b/i, 'Where and how would a dispute be resolved?'],
  ['Restrictions', /\b(non[- ]?(?:compete|solicit\w*|disclosure)|confidential\w*|exclusivity)\b/i, 'What is restricted, and how long does the restriction last?'],
  ['Ownership', /\b(intellectual property|assigns? all rights|work (?:made )?for hire|perpetual licen[cs]e)\b/i, 'Who owns the work and who may reuse it?']
]

export function textOf(doc: DocumentText) {
  return doc.pages.map(p => p.text).join('\n')
}

export function analyze(doc: DocumentText) {
  const passages = doc.pages.flatMap(({page,text}) =>
    text.split(/(?:\n\s*\n|(?<=[.!?;])\s+|\n(?=\s*(?:\d+[.)]|[-•])\s))/)
      .map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean)
      .map(value => ({page, value})))
  const dates = /\b(?:\d{1,4}[-/]\d{1,2}[-/]\d{1,4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b|\d+\s+(?:business |calendar )?(?:days?|months?|years?))\b/i
  const money = /(?:[$₹£€]|\b(?:USD|INR|Rs\.?))\s*\d|\d\s*(?:%|dollars?|rupees?)/i
  const groups = checks.map(([title, pattern, question]) => ({
    title, question, passages: passages.filter(p => pattern.test(p.value))
  })).filter(g => g.passages.length)
  const topics: [string, RegExp][] = [
    ['Parties', /\b(between|entered into|parties to|landlord and tenant)\b/i],
    ['Dates and notice', dates],
    ['Amounts', money],
    ['Obligations', /\b(shall|must|agrees? to|required to|responsible for)\b/i],
    ['Duration', /\b(effective|expires?|commenc\w*|term of|renew\w*)\b/i]
  ]
  const selected = new Set<number>()
  const summary: {title:string; page:number; value:string}[] = []
  for (const [title, pattern] of topics) {
    const index = passages.findIndex((p,i) => !selected.has(i) && pattern.test(p.value))
    if (index >= 0) {
      selected.add(index)
      summary.push({title, ...passages[index]})
    }
  }
  for (const [i, passage] of passages.entries()) {
    if (summary.length >= 3) break
    if (!selected.has(i)) summary.push({title:'Excerpt', ...passage})
  }
  return {summary, groups}
}

export function compare(before: string, after: string) {
  const normalize = (s:string) => s.replace(/\s+/g,' ').trim()
  const a = normalize(before), b = normalize(after)
  const changes = diffWordsWithSpace(a, b, {timeout: 650, maxEditLength: 1600})
  if (!changes) return {coarse:true, parts:[
    {value:a, removed:true, added:false}, {value:b, added:true, removed:false}
  ]}
  return {coarse:false, parts:changes}
}
