export const config = { runtime: 'edge' }

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}

function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false
  let result = 0
  for (let i = 0; i < a.length; i += 1) result |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return result === 0
}

async function verifySignature(header, rawBody, secret, toleranceSeconds = 300) {
  if (!header || !secret) return false
  const parts = Object.fromEntries(
    header.split(',').map((part) => part.trim().split('=', 2))
  )
  const timestamp = Number(parts.t)
  if (!timestamp || Math.abs(Date.now() / 1000 - timestamp) > toleranceSeconds) return false

  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(`${timestamp}.${rawBody}`)
  )
  const expected = Array.from(new Uint8Array(signature), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('')

  return header.split(',').some((part) => {
    const [keyName, value] = part.trim().split('=', 2)
    return keyName === 'v1' && value && constantTimeEqual(value, expected)
  })
}

async function writeBillingRecord(env, event, data, status, plan, expiresAt) {
  const metadata = data.metadata || event.metadata || event.data?.metadata || {}
  const uid = metadata.uid
  if (!uid) return { ok: true, skipped: true }

  const token = env.FIREBASE_ADMIN_ACCESS_TOKEN
  if (!token) return { ok: false, error: 'FIREBASE_ADMIN_ACCESS_TOKEN is not configured' }

  const projectId = env.VITE_FIREBASE_PROJECT_ID || 'my-grim-tutor'
  const base = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`
  const eventId = event.id
  if (!eventId) return { ok: false, error: 'Webhook event ID is missing' }

  const eventResponse = await fetch(`${base}/bachs_events/${encodeURIComponent(eventId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (eventResponse.ok) return { ok: true, duplicate: true }

  const customerId = data.customer?.customer_id || data.customer_id || ''
  const subscriptionId = data.id || data.subscription_id || ''
  const updatedAt = event.created_at || new Date().toISOString()
  const fields = {
    uid: { stringValue: uid },
    plan: { stringValue: plan },
    status: { stringValue: status },
    bachsCustomerId: { stringValue: customerId },
    subscriptionId: { stringValue: subscriptionId },
    proExpiresAt: { stringValue: expiresAt || '' },
    updatedAt: { stringValue: updatedAt },
  }

  const billingResponse = await fetch(`${base}/billing_records/${encodeURIComponent(uid)}?updateMask.fieldPaths=uid&updateMask.fieldPaths=plan&updateMask.fieldPaths=status&updateMask.fieldPaths=bachsCustomerId&updateMask.fieldPaths=subscriptionId&updateMask.fieldPaths=proExpiresAt&updateMask.fieldPaths=updatedAt`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields }),
  })
  if (!billingResponse.ok) {
    return { ok: false, error: `Billing record update failed (${billingResponse.status})` }
  }

  await fetch(`${base}/bachs_events/${encodeURIComponent(eventId)}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      fields: {
        processedAt: { stringValue: new Date().toISOString() },
        uid: { stringValue: uid },
      },
    }),
  })
  return { ok: true }
}

export default async function handler(req) {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const env = globalThis.process?.env || {}
  const rawBody = await req.text()
  const signature = req.headers.get('x-bachs-signature-v2')
  if (!await verifySignature(signature, rawBody, env.BACHS_WEBHOOK_SECRET)) {
    return json({ error: 'Invalid signature' }, 400)
  }

  let event
  try { event = JSON.parse(rawBody) } catch { return json({ error: 'Invalid JSON' }, 400) }

  const data = event.data || {}
  const metadata = data.metadata || event.metadata || {}
  let result = { ok: true }

  if (event.type === 'collection.succeeded' || event.type === 'checkout.completed') {
    const plan = metadata.plan || 'pro_monthly_ngn'
    const days = 30
    const expiresAt = new Date(Date.now() + days * 86400000).toISOString()
    result = await writeBillingRecord(env, event, data, 'active', plan, expiresAt)
  } else if (
    event.type === 'customer.subscription.created' ||
    event.type === 'customer.subscription.updated' ||
    event.type === 'customer.subscription.deleted' ||
    event.type === 'invoice.paid'
  ) {
    const plan = metadata.plan || 'pro_monthly_usd'
    const deleted = event.type === 'customer.subscription.deleted'
    const status = deleted ? 'canceled' : (data.status || 'active')
    result = await writeBillingRecord(env, event, data, status, plan, data.current_period_end || '')
  } else if (event.type === 'invoice.payment_failed') {
    const plan = metadata.plan || 'pro_monthly_usd'
    result = await writeBillingRecord(env, event, data, 'past_due', plan, data.current_period_end || '')
  }

  if (!result.ok) return json({ error: result.error }, 503)
  return json({ received: true, duplicate: Boolean(result.duplicate) })
}
