const PLANS = {
  pro: { mode: 'one_time', amount: '3000.00' },
  pro_monthly_ngn: { mode: 'one_time', amount: '3000.00' },
  premium: { mode: 'one_time', amount: '20000.00' },
  premium_ngn: { mode: 'one_time', amount: '20000.00' },
  proPlus: { mode: 'one_time', amount: '20000.00' },
  pro_monthly_usd: { mode: 'subscription', productEnvKey: 'BACHS_PRO_MONTHLY_USD' },
}

const REQUEST_TIMEOUT_MS = 15000

function normalizePlan(plan) {
  if (plan === 'premium' || plan === 'premium_ngn' || plan === 'proPlus') return 'proPlus'
  if (plan === 'pro_monthly_ngn' || plan === 'pro_monthly_usd') return 'pro'
  return plan
}

function getBaseUrl(apiKey) {
  if (apiKey.startsWith('sk_live_')) return 'https://api.bachs.io'
  if (apiKey.startsWith('sk_sandbox_')) return 'https://sandbox-api.bachs.io'
  return null
}

function parseUpstreamBody(rawText) {
  try {
    return JSON.parse(rawText)
  } catch {
    return { message: rawText.slice(0, 200) }
  }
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

  const body = req.body || {}
  const { email, name, uid, bachsCustomerId, amountNgn } = body
  const requestedPlan = body.planId || body.plan || 'pro'
  const plan = normalizePlan(requestedPlan)

  if (!email || !uid) {
    return res.status(400).json({ error: 'Email and user ID are required' })
  }

  const selected = PLANS[requestedPlan]
  if (!selected) {
    return res.status(400).json({ error: 'Unknown plan' })
  }

  const appOrigin = env.BACHS_APP_ORIGIN || 'https://www.ace-ai.cv'
  const customer = bachsCustomerId
    ? { customer_id: bachsCustomerId }
    : { email, ...(typeof name === 'string' && name.trim() ? { name: name.trim() } : {}) }

  const payload = {
    customer,
    customer_creation: 'always',
    metadata: { uid, plan },
    success_url: `${appOrigin}/chat?billing=activating`,
    cancel_url: `${appOrigin}/pricing?billing=cancelled`,
  }

  if (selected.mode === 'subscription') {
    const productId = env[selected.productEnvKey]
    if (!productId) {
      return res.status(503).json({ error: 'USD recurring product is not configured' })
    }
    payload.product_cart = [{ product_id: productId, quantity: 1 }]
    payload.billing_currency = 'USD'
  } else {
    // The catalog price is authoritative; never accept a client-supplied amount
    // that could lower a Pro or Premium checkout.
    const amount = Number(amountNgn)
    if (amountNgn !== undefined && (!Number.isFinite(amount) || amount <= 0)) {
      return res.status(400).json({ error: 'Invalid NGN amount' })
    }
    payload.pricing = {
      currency: 'NGN',
      amount: selected.amount,
    }
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    const upstream = await fetch(`${baseUrl}/v1/checkout-sessions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })

    const rawText = await upstream.text()
    const data = parseUpstreamBody(rawText)

    if (!upstream.ok) {
      return res.status(upstream.status).json({
        error: data.message || data.error_code || data.error || `Bachs returned ${upstream.status}`,
        code: data.error_code || null,
      })
    }

    if (!data.checkout_url || !data.checkout_id) {
      return res.status(502).json({
        error: data.message || 'Bachs checkout response did not include a checkout ID and URL',
        code: data.error_code || null,
      })
    }

    return res.status(200).json({
      checkoutId: data.checkout_id,
      checkoutUrl: data.checkout_url,
    })
  } catch (err) {
    const timedOut = err?.name === 'AbortError'
    return res.status(timedOut ? 504 : 502).json({
      error: timedOut
        ? `Timed out connecting to ${baseUrl}`
        : err.message || 'Bachs checkout failed',
    })
  } finally {
    clearTimeout(timeout)
  }
}
