import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import handler from './social.js'

const originalFetch = globalThis.fetch
const originalEnv = {
  MONID_API_KEY: globalThis.process.env.MONID_API_KEY,
  MONID_API_URL: globalThis.process.env.MONID_API_URL,
}

afterEach(() => {
  globalThis.fetch = originalFetch
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete globalThis.process.env[key]
    else globalThis.process.env[key] = value
  }
})

function configure() {
  globalThis.process.env.MONID_API_KEY = 'test-secret'
  globalThis.process.env.MONID_API_URL = 'https://monid.example/extract'
}

function request(body) {
  return new Request('https://app.example/api/social', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

test('rejects unsupported, credentialed, and non-HTTP social targets without calling upstream', async () => {
  configure()
  let fetchCalled = false
  globalThis.fetch = async () => {
    fetchCalled = true
    throw new Error('should not fetch')
  }

  for (const url of [
    'http://127.0.0.1/admin',
    'https://youtube.com@127.0.0.1/video',
    'https://youtube.com:8443/watch?v=abc',
    'file://youtube.com/video',
    'https://not-youtube.com/video',
  ]) {
    const response = await handler(request({ url }))
    assert.equal(response.status, 400, url)
  }
  assert.equal(fetchCalled, false)
})

test('sends an allowlisted social URL to Monid and redacts the API key from content', async () => {
  configure()
  let upstreamRequest
  globalThis.fetch = async (url, options) => {
    upstreamRequest = { url, options }
    return new Response(JSON.stringify({ data: { transcript: 'Caption test-secret' } }))
  }

  const response = await handler(request({ url: 'https://www.youtube.com/watch?v=abc' }))
  assert.equal(response.status, 200)
  const responseBody = await response.text()
  assert.deepEqual(JSON.parse(responseBody), { content: 'Transcript:\nCaption [redacted]' })
  assert.equal(upstreamRequest.url, 'https://monid.example/extract')
  assert.equal(upstreamRequest.options.headers.Authorization, 'Bearer test-secret')
  assert.equal(upstreamRequest.options.headers['x-api-key'], 'test-secret')
  assert.equal(upstreamRequest.options.redirect, 'error')
  assert.equal(responseBody.includes('test-secret'), false)
})

test('uses the default Monid endpoint when only the API key is configured', async () => {
  globalThis.process.env.MONID_API_KEY = 'test-secret'
  delete globalThis.process.env.MONID_API_URL
  let upstreamUrl
  globalThis.fetch = async (url) => {
    upstreamUrl = url
    return Response.json({ caption: 'A social post caption' })
  }

  const response = await handler(request({ url: 'https://www.instagram.com/p/example/' }))
  assert.equal(response.status, 200)
  assert.equal(upstreamUrl, 'https://api.monid.ai/v1/extract')
  assert.match((await response.json()).content, /A social post caption/)
})

test('returns a credential-free error when Monid fails', async () => {
  configure()
  globalThis.fetch = async () => new Response('private upstream details', { status: 401 })

  const response = await handler(request({ url: 'https://x.com/user/status/123' }))
  assert.equal(response.status, 502)
  assert.deepEqual(await response.json(), { error: 'Social content service returned HTTP 401' })
})

test('rejects upstream responses above the configured size limit', async () => {
  configure()
  globalThis.fetch = async () => new Response('x'.repeat(256 * 1024 + 1))

  const response = await handler(request({ url: 'https://youtu.be/example' }))
  assert.equal(response.status, 502)
  assert.deepEqual(await response.json(), {
    error: 'Social content service returned an oversized response',
  })
})

test('returns a timeout error without exposing upstream details', async () => {
  configure()
  globalThis.fetch = async () => {
    throw new DOMException('request aborted', 'TimeoutError')
  }

  const response = await handler(request({ url: 'https://facebook.com/post/123' }))
  assert.equal(response.status, 504)
  assert.deepEqual(await response.json(), { error: 'Social content service timed out' })
})
