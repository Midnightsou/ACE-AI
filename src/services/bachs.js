export async function startBachsCheckout({ email, name, uid, bachsCustomerId, plan = 'pro_monthly_ngn', amountNgn }) {
  const response = await fetch('/api/bachs/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, name, uid, bachsCustomerId, plan, amountNgn }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || !data.checkoutUrl) {
    throw new Error(data.error || 'Could not start Bachs checkout')
  }
  window.location.assign(data.checkoutUrl)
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
