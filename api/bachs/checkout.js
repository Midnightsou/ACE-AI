export const config = { runtime: 'edge' }

const PLANS = {
  pro: { mode: 'one_time', pricing: { currency: 'NGN', amount: '3000.00' } },
  pro_monthly_ngn: { mode: 'one_time', pricing: { currency: 'NGN', amount: '3000.00' } },
  premium: { mode: 'one_time', pricing: { currency: 'NGN', amount: '20000.00' } },
  proPlus: { mode: 'one_time', pricing: { currency: 'NGN', amount: '20000.00' } },
  premium_ngn: { mode: 'one_time', pricing: { currency: 'NGN', amount: '20000.00' } },
  pro_monthly_usd: { mode: 'subscription', productEnvKey: 'BACHS_PRO_MONTHLY_USD' },
}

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

  const { email, name, uid, bachsCustomerId, plan = 'pro_monthly_ngn' } = body
  if (!email || !uid) return json({ error: 'Email and user ID are required' }, 400)
  const selected = PLANS[plan]
  if (!selected) return json({ error: 'Unknown plan' }, 400)

  const appOrigin = env.BACHS_APP_ORIGIN || 'https://www.ace-ai.cv'
  const customer = bachsCustomerId
    ? { customer_id: bachsCustomerId }
    : { email, ...(name?.trim() ? { name: name.trim() } : {}) }

  const payload = {
    customer,
    customer_creation: 'always',
    metadata: { uid, plan },
    success_url: `${appOrigin}/chat?billing=activating`,
    cancel_url: `${appOrigin}/pricing?billing=cancelled`,
  }

  if (selected.mode === 'subscription') {
    const productId = env[selected.productEnvKey]
    if (!productId) return json({ error: 'USD recurring product is not configured' }, 503)
    payload.product_cart = [{ product_id: productId, quantity: 1 }]
    payload.billing_currency = 'USD'
  } else {
    payload.pricing = selected.pricing
  }

  try {
    const response = await fetch(`${baseUrl}/v1/checkout-sessions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(25000),
    })
    const data = await response.json()
    if (!response.ok) {
      return json({ error: data.message || data.error || 'Could not start checkout' }, response.status)
    }
    if (!data.checkout_url) return json({ error: 'Checkout response did not include a URL' }, 502)
    return json({ checkoutId: data.checkout_id, checkoutUrl: data.checkout_url })
  } catch {
    return json({ error: 'Bachs checkout timed out or failed' }, 504)
  }
}
