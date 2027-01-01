import type { Turn } from './src'

export function canSave(signedIn: boolean, temporary: boolean, provider: string) {
  return signedIn && !temporary && provider !== 'ollama'
}

export function contextFor(turns: Turn[], editing: number | null) {
  return editing === null ? turns : turns.slice(0, editing)
}

export function answerText(turn: Turn) {
  const sources = turn.sources.map((source, index) => [
    '[' + (index + 1) + '] ' + source.title,
    source.jurisdiction + ' · ' + (source.reviewedOn ? 'Reviewed ' + source.reviewedOn : 'Review pending'),
    source.excerpt,
    /^https:\/\//i.test(source.url) ? source.url : ''
  ].filter(Boolean).join('\n'))
  return [turn.message, ...sources].join('\n\n')
}

export function transcript(turns: Turn[], topic: string, jurisdiction: string) {
  return ['AI Legal Advisor', topic + ' · ' + jurisdiction,
    'For information only. Check the original sources and consult a qualified lawyer.',
    ...turns.map((turn, index) => 'Question ' + (index + 1) + '\n' + turn.question +
      '\n\nAnswer\n' + answerText(turn))].join('\n\n')
}

export function downloadText(text: string) {
  downloadContent(text, 'legal-advisor-' + new Date().toISOString().slice(0, 10) + '.txt')
}

export function downloadContent(text:string, filename:string, mime='text/plain') {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], {type: mime+';charset=utf-8'}))
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

export function printText(text: string) {
  document.getElementById('chat-print')?.remove()
  const page = document.createElement('section')
  page.id = 'chat-print'
  page.textContent = text
  document.body.append(page)
  const cleanup = () => page.remove()
  window.addEventListener('afterprint', cleanup, {once:true})
  try { window.print() } catch (error) { cleanup(); throw error }
}
