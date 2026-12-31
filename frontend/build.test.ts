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

test('API routing takes precedence over SPA fallback', () => {
  expect(config.hosting.rewrites[0]).toMatchObject({
    source: '/api/**', run: { serviceId: 'legal-advisor', region: 'asia-south1' }
  })
  expect(config.hosting.rewrites.at(-1)).toEqual({ source: '**', destination: '/index.html' })
})
