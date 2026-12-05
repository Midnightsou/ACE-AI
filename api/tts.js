export const config = { runtime: 'edge' }

const MAX_TTS_CHARACTERS = 5000
const RATE_PATTERN = /^[+-]\d{1,2}%$/

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}

function getEnv(name) {
  return globalThis.process?.env?.[name] || ''
}

export default async function handler(req) {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const baseUrl = getEnv('YARNGPT_URL') || getEnv('LITEPARSE_URL')
  const secret = getEnv('LITEPARSE_SECRET')
  if (!baseUrl || !secret) {
    return json({ error: 'Cloud speech is not configured' }, 503)
  }

  let body
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }

  const text = typeof body?.text === 'string' ? body.text.trim() : ''
  const language = typeof body?.language === 'string' ? body.language : 'en'
  const voice = typeof body?.voice === 'string' ? body.voice : undefined
  const rate = typeof body?.rate === 'string' ? body.rate : '+0%'
  const rateValue = RATE_PATTERN.test(rate) ? Number.parseInt(rate, 10) : Number.NaN

  if (!text || text.length > MAX_TTS_CHARACTERS) {
    return json({ error: `Text must contain 1-${MAX_TTS_CHARACTERS} characters` }, 400)
  }
  if (language.length > 32 || (voice && voice.length > 64)) {
    return json({ error: 'Invalid speech options' }, 400)
  }
  if (!Number.isInteger(rateValue) || Math.abs(rateValue) > 30) {
    return json({ error: 'Speech rate must be between -30% and +30%' }, 400)
  }

  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, '')}/tts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-secret': secret,
      },
      body: JSON.stringify({ text, language, voice, rate }),
      signal: AbortSignal.timeout(25000),
    })

    if (!response.ok || !response.headers.get('content-type')?.includes('audio/mpeg')) {
      return json({ error: 'Cloud speech is unavailable' }, 502)
    }

    return new Response(response.body, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch {
    return json({ error: 'Cloud speech timed out or is unavailable' }, 504)
  }
}
