import {expect, test} from 'bun:test'
import {readReply} from './stream'

function packets(data: string) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of new TextEncoder().encode(data)) controller.enqueue(Uint8Array.of(byte))
      controller.close()
    }
  })
}

test('split UTF-8 and JSON frames yield progress before the complete result', async () => {
  const messages: string[] = []
  const result = await readReply(packets('{"progress":"Searching…"}\r\n{"result":{"message":"OK","sources":[]}}\n'),
    message => messages.push(message))
  expect(messages).toEqual(['Searching…'])
  expect(result.message).toBe('OK')
})

test('never commits a truncated response', async () => {
  await expect(readReply(packets('{"progress":"partial"}\n'), () => {})).rejects.toThrow('Incomplete')
})
