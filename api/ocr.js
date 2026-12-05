export const config = { runtime: 'edge' }

const MAX_BYTES = 5 * 1024 * 1024 // 5 MB

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

async function tryLiteParse(file) {
  const url = process.env.LITEPARSE_URL
  if (!url || !file) return null
  try {
    const form = new FormData()
    form.append('file', file)
    const res = await fetch(`${url.replace(/\/$/, '')}/parse`, {
      method: 'POST',
      headers: { 'x-secret': process.env.LITEPARSE_SECRET || '' },
      body: form,
      signal: AbortSignal.timeout(20000),
    })
    if (!res.ok) return null
    const data = await res.json()
    return data.text?.trim().length > 3 ? data.text.trim() : null
  } catch {
    return null
  }
}

export default async function handler(req) {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const incoming = await req.formData()
  const file = incoming.get('file')

  if (!file || typeof file === 'string') {
    return json({ IsErroredOnProcessing: true, ErrorMessage: ['No file uploaded'] }, 400)
  }

  if (file.size > MAX_BYTES) {
    return json(
      { IsErroredOnProcessing: true, ErrorMessage: ['File exceeds 5 MB limit. Use Dojo for large textbooks.'] },
      413
    )
  }

  // 1. Primary: LiteParse + OCRia-nano-1
  const fastText = await tryLiteParse(file)
  if (fastText) {
    return json({
      IsErroredOnProcessing: false,
      ParsedResults: [{ ParsedText: fastText }],
      Provider: 'liteparse-nano',
    })
  }

  // 2. Fallback: ocr.space
  const key = process.env.OCR_SPACE_API_KEY
  if (!key) {
    return json({ IsErroredOnProcessing: true, ErrorMessage: ['No OCR provider available'] }, 500)
  }

  const out = new FormData()
  for (const [k, v] of incoming.entries()) out.append(k, v)
  out.set('apikey', key)

  const res = await fetch('https://api.ocr.space/parse/image', { method: 'POST', body: out })
  return new Response(await res.text(), {
    status: res.status,
    headers: { 'Content-Type': 'application/json' },
  })
}
