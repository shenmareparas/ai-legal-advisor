import type {Turn} from './src'
import type {Connection} from './connection'

export async function ask(input: object, connection: Connection, signal: AbortSignal,
                          update: (message: string) => void): Promise<Omit<Turn, 'question'>> {
  if (connection.provider === 'catalog') {
    const response = await fetch('/api/v1/questions', {
      method: 'POST', signal, headers: {'Content-Type': 'application/json'}, body: JSON.stringify(input)
    })
    if (!response.ok) throw Error('Search failed')
    return response.json()
  }
  const params = new URLSearchParams({provider: connection.provider, model: connection.model})
  const response = await fetch('/api/v1/questions/stream?' + params, {
    method: 'POST', signal, headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(input)
  })
  if (!response.ok || !response.body) throw Error('Request failed')
  return readReply(response.body, update)
}

export async function readReply(body: ReadableStream<Uint8Array>, update: (message: string) => void) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  try {
    while (true) {
      const {done, value} = await reader.read()
      if (done) throw Error('Incomplete reply')
      pending += value
      const lines = pending.split('\n')
      pending = lines.pop()!
      for (const line of lines) {
        if (!line.trim()) continue
        const packet = JSON.parse(line)
        if (typeof packet.progress === 'string') update(packet.progress)
        if (typeof packet.result?.message === 'string' && Array.isArray(packet.result.sources))
          return packet.result
      }
    }
  } finally { await reader.cancel().catch(() => {}) }
}
