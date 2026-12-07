const PAID_STATUSES = new Set(['complete', 'completed', 'paid', 'succeeded'])

function getBaseUrl(apiKey) {
  if (apiKey.startsWith('sk_live_')) return 'https://api.bachs.io'
  if (apiKey.startsWith('sk_sandbox_')) return 'https://sandbox-api.bachs.io'
  return null
}

function normalizePlan(plan) {
  if (plan === 'premium' || plan === 'premium_ngn' || plan === 'proPlus') return 'proPlus'
  if (plan === 'pro_monthly_ngn' || plan === 'pro_monthly_usd') return 'pro'
  return plan === 'pro' ? 'pro' : null
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const env = globalThis.process?.env || {}
  const apiKey = (env.BACHS_API_KEY || '').trim()
  if (!apiKey) {
    return res.status(503).json({ error: 'BACHS_API_KEY is not configured' })
  }

  const baseUrl = getBaseUrl(apiKey)
  if (!baseUrl) {
    return res.status(503).json({ error: 'BACHS_API_KEY must start with sk_live_ or sk_sandbox_' })
  }

  const { checkoutId, uid } = req.body || {}
  if (typeof checkoutId !== 'string' || !checkoutId.trim() || checkoutId.length > 256) {
    return res.status(400).json({ error: 'Valid checkoutId is required' })
  }
  if (typeof uid !== 'string' || !uid.trim()) {
    return res.status(400).json({ error: 'User ID is required' })
  }

  try {
    const upstream = await fetch(
      `${baseUrl}/v1/checkout-sessions/${encodeURIComponent(checkoutId)}`,
      {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(15000),
      }
    )
    const raw = await upstream.text()
    let responseData
    try {
      responseData = raw ? JSON.parse(raw) : {}
    } catch {
      responseData = { message: raw.slice(0, 200) }
    }

    if (!upstream.ok) {
      return res.status(upstream.status).json({
        error: responseData.message || responseData.error_code || 'Could not verify checkout session',
        code: responseData.error_code || null,
      })
    }

    const data = responseData.data || responseData
    if (data.metadata?.uid !== uid) {
      return res.status(403).json({ error: 'Checkout session does not belong to this user' })
    }

    const plan = normalizePlan(data.metadata?.plan)
    if (!plan) {
      return res.status(422).json({ error: 'Checkout session has an unsupported plan' })
    }

    const status = String(data.status || '').toLowerCase()
    return res.status(200).json({
      paid: PAID_STATUSES.has(status),
      status: data.status || '',
      plan,
      bachsCustomerId: data.customer?.customer_id || data.customer_id || '',
    })
  } catch (err) {
    const timedOut = err?.name === 'TimeoutError' || err?.name === 'AbortError'
    return res.status(timedOut ? 504 : 502).json({
      error: timedOut
        ? 'Timed out verifying Bachs checkout'
        : err.message || 'Bachs verification failed',
    })
  }
}
