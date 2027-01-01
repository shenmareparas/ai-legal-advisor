import { expect, test } from 'bun:test'
import config from '../firebase.json'

test('production entry point references bundled assets', async () => {
  const html = await Bun.file('dist/index.html').text()
  expect(html).toContain('id="root"')
  expect(html).toMatch(/src="\/assets\/[^"]+\.js"/)
  for (const [, path] of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) {
    expect(await Bun.file('dist' + path).exists()).toBe(true)
  }
})

test('English OCR language data is bundled for same-origin recognition', async () => {
  const data = Bun.file('dist/ocr/eng.traineddata.gz')
  expect(data.size).toBeGreaterThan(1000000)
  expect(Array.from(await data.slice(0,2).bytes())).toEqual([31,139])
})

test('API routing takes precedence over SPA fallback', () => {
  expect(config.hosting.rewrites[0]).toMatchObject({
    source: '/api/**', run: { serviceId: 'legal-advisor', region: 'asia-south1' }
  })
  expect(config.hosting.rewrites.at(-1)).toEqual({ source: '**', destination: '/index.html' })
})
