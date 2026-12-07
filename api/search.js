export const config = { runtime: 'edge' }

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}

export default async function handler(req) {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const apiKey = globalThis.process?.env?.SERPER_API_KEY
  if (!apiKey) return json({ error: 'SERPER_API_KEY is not configured' }, 503)

  let body
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }

  const q = typeof body?.q === 'string' ? body.q.trim() : ''
  const num = Number.isInteger(body?.num) ? Math.max(1, Math.min(10, body.num)) : 5
  if (!q) return json({ error: 'Search query is required' }, 400)

  try {
    const response = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: {
        'X-API-KEY': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ q, num }),
      signal: AbortSignal.timeout(8000),
    })
    const text = await response.text()
    return new Response(text, {
      status: response.status,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    })
  } catch {
    return json({ error: 'Search timed out or failed' }, 504)
  }
}
