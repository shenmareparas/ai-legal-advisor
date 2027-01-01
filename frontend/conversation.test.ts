import {expect, test} from 'bun:test'
import {answerText, canSave, contextFor, transcript} from './conversation'

const source = {title: 'Sample reference', jurisdiction: 'US-CA', topic:'deposit',
  url:'https://example.org/sample', excerpt:'Sample excerpt.'}
const turns = ['First', 'Original', 'Later'].map(question => ({
  question, message: 'Example answer [1]', sources: [source]
}))

test('only signed-in, non-temporary, non-local chats can save', () => {
  for (const provider of ['catalog','gemini','ollama']) {
    expect(canSave(false,false,provider)).toBe(false)
    expect(canSave(true,true,provider)).toBe(false)
    expect(canSave(true,false,provider)).toBe(provider !== 'ollama')
  }
})

test('editing excludes the old question and all subsequent context without mutating the original', () => {
  expect(contextFor(turns, 0)).toEqual([])
  expect(contextFor(turns, 1)).toEqual([turns[0]])
  expect(contextFor(turns, null)).toEqual(turns)
  expect(turns.map(t => t.question)).toEqual(['First','Original','Later'])
})

test('copy and export include citations, review status and safe URLs', () => {
  const text = transcript(turns, 'Renter help', 'US-CA')
  expect(text).toContain('Renter help · US-CA')
  expect(text).toContain('Question 3\nLater')
  expect(text).toContain(answerText(turns[0]))
  expect(text).toContain('[1] Sample reference')
  expect(text).toContain('Review pending')
  expect(text).toContain(source.url)
  const reviewed = {...source, reviewedOn:'2026-01-01', url:'javascript:bad'}
  const answer = answerText({...turns[0], sources:[reviewed]})
  expect(answer).toContain('Reviewed 2026-01-01')
  expect(answer).not.toContain('javascript:')
})
