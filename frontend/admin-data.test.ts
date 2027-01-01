import {expect,test} from 'bun:test'
import {estimate, type Settings} from './admin-data'

const settings:Settings={gemini:true,ollama:false,feedback:true,monthlyCalls:10,
  inputRate:10,outputRate:30,budget:null,cloudSpend:null,spendMonth:'',revision:0}

test('estimates separate paid tokens from local usage',()=>{
  expect(estimate(settings,{geminiInput:1000000,geminiOutput:500000,ollamaInput:2000000})).toBe(25)
  expect(estimate(settings,{ollamaCalls:2})).toBe(0)
})

test('missing pricing or unreported usage never appears as a zero bill',()=>{
  expect(estimate({...settings,inputRate:null},{})).toBeNull()
  expect(estimate(settings,{geminiCalls:2})).toBeNull()
})
