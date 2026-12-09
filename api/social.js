export const config = { runtime: 'edge' }

const MAX_URL_LENGTH = 2048
const MAX_RESPONSE_BYTES = 256 * 1024
const MAX_CONTENT_LENGTH = 20_000
const UPSTREAM_TIMEOUT_MS = 10_000
const SUPPORTED_HOSTS = new Set([
  'tiktok.com',
  'www.tiktok.com',
  'vm.tiktok.com',
  'vt.tiktok.com',
  'instagram.com',
  'www.instagram.com',
  'instagr.am',
  'x.com',
  'www.x.com',
  'twitter.com',
  'www.twitter.com',
  'mobile.twitter.com',
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'fb.watch',
  'linkedin.com',
  'www.linkedin.com',
])

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

function getEnv(name) {
  return globalThis.process?.env?.[name]?.trim() || ''
}

function validateSocialUrl(value) {
  if (typeof value !== 'string' || value.length > MAX_URL_LENGTH) return null

  try {
    const url = new URL(value)
    if (
      !['http:', 'https:'].includes(url.protocol)
      || url.username
      || url.password
      || url.port
      || !SUPPORTED_HOSTS.has(url.hostname.toLowerCase())
    ) {
      return null
    }
    return url
  } catch {
    return null
  }
}

function getContent(payload) {
  if (typeof payload === 'string') return payload
  if (Array.isArray(payload)) {
    return payload.map(getContent).filter(Boolean).join('\n\n')
  }
  if (!payload || typeof payload !== 'object') return ''

  const author = typeof payload.author === 'string'
    ? payload.author
    : payload.author?.name || payload.author?.username || payload.author?.handle
  const body = [
    payload.description,
    payload.caption,
    payload.text,
    payload.content,
  ].find((value) => typeof value === 'string' && value.trim())
  const parts = [
    typeof payload.title === 'string' && payload.title && `Title: ${payload.title}`,
    author && `Author: ${author}`,
    typeof payload.platform === 'string' && payload.platform && `Platform: ${payload.platform}`,
    body && `Content:\n${body}`,
    typeof payload.transcript === 'string' &&
      payload.transcript !== body &&
      `Transcript:\n${payload.transcript}`,
  ].filter(Boolean)

  for (const key of ['data', 'result']) {
    const nestedContent = getContent(payload[key])
    if (nestedContent) parts.push(nestedContent)
  }

  return parts.join('\n\n')
}

async function readBoundedBody(response) {
  const declaredLength = Number(response.headers.get('content-length'))
  if (Number.isFinite(declaredLength) && declaredLength > MAX_RESPONSE_BYTES) {
    throw new Error('Response too large')
  }

  if (!response.body) return ''

  const reader = response.body.getReader()
  const chunks = []
  let totalBytes = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      totalBytes += value.byteLength
      if (totalBytes > MAX_RESPONSE_BYTES) {
        await reader.cancel()
        throw new Error('Response too large')
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }

  const bytes = new Uint8Array(totalBytes)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder().decode(bytes)
}

function validateMonidUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : ''
  } catch {
    return ''
  }
}

export default async function handler(req) {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const apiKey = getEnv('MONID_API_KEY')
  const apiUrl = validateMonidUrl(
    getEnv('MONID_API_URL') || 'https://api.monid.ai/v1/extract'
  )
  if (!apiKey || !apiUrl) {
    return json({ error: 'Social content service is not configured' }, 503)
  }

  const contentLength = Number(req.headers.get('content-length'))
  if (Number.isFinite(contentLength) && contentLength > MAX_URL_LENGTH + 100) {
    return json({ error: 'Request is too large' }, 413)
  }

  let body
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }

  const url = validateSocialUrl(body?.url)
  if (!url) {
    return json({ error: 'A supported public social-media URL is required' }, 400)
  }

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'x-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/plain',
      },
      body: JSON.stringify({ url: url.href }),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      redirect: 'error',
    })

    if (!response.ok) {
      return json({ error: `Social content service returned HTTP ${response.status}` }, 502)
    }

    let responseText
    try {
      responseText = await readBoundedBody(response)
    } catch (error) {
      if (error?.message === 'Response too large') {
        return json({ error: 'Social content service returned an oversized response' }, 502)
      }
      if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
        return json({ error: 'Social content service timed out' }, 504)
      }
      return json({ error: 'Could not read the social content response' }, 502)
    }

    let payload
    try {
      payload = JSON.parse(responseText)
    } catch {
      payload = responseText
    }

    const content = getContent(payload).trim()
    if (!content) return json({ error: 'Social content service returned no content' }, 502)

    return json({
      content: content.split(apiKey).join('[redacted]').slice(0, MAX_CONTENT_LENGTH),
    })
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      return json({ error: 'Social content service timed out' }, 504)
    }
    return json({ error: 'Social content service is unavailable' }, 502)
  }
}
