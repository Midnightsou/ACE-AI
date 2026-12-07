export const config = { runtime: 'edge' }

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}

export default async function handler(req) {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const env = globalThis.process?.env || {}
  const apiKey = env.BACHS_API_KEY
  const baseUrl = (env.BACHS_API_URL || 'https://sandbox-api.bachs.io').replace(/\/$/, '')
  if (!apiKey) return json({ error: 'BACHS_API_KEY is not configured' }, 503)

  let body
  try { body = await req.json() } catch { return json({ error: 'Invalid JSON body' }, 400) }

  const customerId = body?.bachsCustomerId
  if (!customerId || !String(customerId).startsWith('cust_')) {
    return json({ error: 'Valid Bachs customer ID is required' }, 400)
  }

  try {
    const response = await fetch(
      `${baseUrl}/v1/customers/${encodeURIComponent(customerId)}/portal-sessions`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(25000),
      }
    )
    const data = await response.json()
    if (!response.ok || !data.url) {
      return json({ error: data.message || data.error || 'Could not create customer portal session' }, 502)
    }
    return json({ url: data.url })
  } catch {
    return json({ error: 'Customer portal timed out or failed' }, 504)
  }
}
