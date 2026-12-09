import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { fetchURLContent } from './urlFetcher.js'

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
})

test('uses the social endpoint for a supported URL and returns its content', async () => {
  let requestUrl
  globalThis.fetch = async (url) => {
    requestUrl = url
    return Response.json({ content: 'Extracted post text' })
  }

  assert.equal(
    await fetchURLContent('https://www.instagram.com/p/example/'),
    'Extracted post text',
  )
  assert.equal(requestUrl, '/api/social')
})

test('falls back to existing HTML extraction if social extraction is unavailable', async () => {
  let calls = 0
  globalThis.fetch = async (url) => {
    calls += 1
    if (url === '/api/social') throw new Error('endpoint unavailable')
    return Response.json({
      contents: `<html><body>${'A useful article paragraph. '.repeat(5)}</body></html>`,
    })
  }

  const content = await fetchURLContent('https://youtube.com/watch?v=example')
  assert.match(content, /A useful article paragraph/)
  assert.equal(calls, 2)
})
