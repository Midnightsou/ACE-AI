export async function startBachsCheckout({ email, name, uid, bachsCustomerId, plan = 'pro_monthly_ngn', amountNgn }) {
  const response = await fetch('/api/bachs/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, name, uid, bachsCustomerId, plan, amountNgn }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || !data.checkoutUrl || !data.checkoutId) {
    throw new Error(data.error || 'Could not start Bachs checkout')
  }

  try {
    sessionStorage.setItem('pending_bachs_checkout', JSON.stringify({
      checkoutId: data.checkoutId,
      plan,
      uid,
    }))
  } catch {
    throw new Error('Could not save checkout confirmation in this browser. Enable session storage and try again.')
  }

  window.location.assign(data.checkoutUrl)
}

export async function verifyPendingBachsCheckout(uid) {
  let raw
  try {
    raw = sessionStorage.getItem('pending_bachs_checkout')
  } catch {
    throw new Error('Could not access the pending checkout in this browser.')
  }
  if (!raw) return null

  let pending
  try {
    pending = JSON.parse(raw)
  } catch {
    sessionStorage.removeItem('pending_bachs_checkout')
    return null
  }
  if (!pending?.checkoutId || pending.uid !== uid) return null

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await fetch('/api/bachs/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checkoutId: pending.checkoutId, uid }),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      throw new Error(data.error || 'Could not verify Bachs checkout')
    }
    if (data.paid) {
      return {
        checkoutId: pending.checkoutId,
        plan: data.plan || pending.plan,
        bachsCustomerId: data.bachsCustomerId || '',
      }
    }
    if (attempt < 3) {
      await new Promise((resolve) => setTimeout(resolve, 1500))
    }
  }

  return null
}

export function clearPendingBachsCheckout(checkoutId) {
  try {
    const raw = sessionStorage.getItem('pending_bachs_checkout')
    if (!raw) return
    const pending = JSON.parse(raw)
    if (pending.checkoutId === checkoutId) {
      sessionStorage.removeItem('pending_bachs_checkout')
    }
  } catch {
    throw new Error('Could not clear the confirmed checkout from this browser.')
  }
}

export async function openBachsCustomerPortal(bachsCustomerId) {
  const response = await fetch('/api/bachs/portal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bachsCustomerId }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || !data.url) {
    throw new Error(data.error || 'Could not open billing portal')
  }
  window.location.assign(data.url)
}
