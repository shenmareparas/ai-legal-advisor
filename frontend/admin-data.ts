import type {User} from 'firebase/auth'

export type Settings = {
  gemini:boolean; ollama:boolean; feedback:boolean; monthlyCalls:number
  inputRate:number|null; outputRate:number|null; budget:number|null; cloudSpend:number|null
  spendMonth:string; revision:number
}
export type Source = {id:string; title:string; jurisdiction:string; topic:string; url:string; keywords:string; excerpt:string; reviewedOn:string|null}
export type Entry = {draft:Source|null; published:Source|null; retired:boolean; revision:number}
export type Report = {id:string; created:number; topic:string; jurisdiction:string; sourceId:string; reason:string; resolved:boolean}
export type Dashboard = {
  settings:Settings; usage:Record<string,number>; month:string; missed:number
  active:number; owners:number; chats:number; files:number; bytes:number; cases:number
  reports:Report[]; sources:Record<string,Entry>; external:boolean
}

export function estimate(settings:Settings,usage:Record<string,number>) {
  if (settings.inputRate==null || settings.outputRate==null) return null
  if (usage.geminiCalls && !usage.geminiInput && !usage.geminiOutput) return null
  return ((usage.geminiInput || 0)*settings.inputRate + (usage.geminiOutput || 0)*settings.outputRate)/1000000
}

export const categories:Record<string,string> = {
  incorrect:'Possible factual error', citation:'Incorrect citation', irrelevant:'Unrelated result', unclear:'Unclear explanation'
}

export async function api(user:User, path:string, method='GET', body?:unknown) {
  const token = await user.getIdToken()
  const res = await fetch('/api/v1/'+path, {method, cache:'no-store',redirect:'error',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:body ? JSON.stringify(body) : undefined,signal:AbortSignal.timeout(30000)})
  if (!res.ok) throw Error(res.status===403 ? 'Access denied. Check your account permissions.' :
    res.status===401 ? 'Sign in again to continue.' :
    res.status===409 ? 'This record changed. Refresh before trying again.' :
    res.status===400 ? 'Check the fields and allowed source domains.' :
    res.status===503 ? 'Administration is not configured on this server.' : 'Request failed. Please try again.')
  if (method==='GET') return res.json()
}
