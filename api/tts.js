export const config = { runtime: 'edge' }

const NAIJA_TTS_URL = 'https://asr.naijallm.com/v1/audio/speech'

function mapVoiceAndLang(voice = '', language = 'en') {
  const v = String(voice || '').toLowerCase()
  const l = String(language || 'en').toLowerCase()

  // Direct Naija Speech API voice IDs
  const validNaijaVoices = new Set([
    'hausa_male2', 'hausa_female1', 'hausa_female2', 'hausa_male1', 'hausa_clear',
    'igbo_female2', 'igbo_male2', 'igbo_female1',
    'yoruba_male2', 'yoruba_female2', 'yoruba_female1', 'yoruba_clear',
    'idera', 'emma', 'jude', 'osagie', 'tayo', 'zainab', 'joke', 'regina', 'remi', 'umar', 'chinenye', 'onye',
  ])
  if (validNaijaVoices.has(v)) {
    const langCode = v.startsWith('yoruba') ? 'yo' : v.startsWith('hausa') ? 'ha' : v.startsWith('igbo') ? 'ig' : 'en'
    return { voice: v, language: langCode }
  }

  // Map legacy Edge voice names or language codes to Naija Speech API voices
  if (l.startsWith('yo') || v.includes('yo-ng')) {
    return { voice: v.includes('abeo') || v.includes('male') ? 'yoruba_male2' : 'yoruba_female2', language: 'yo' }
  }
  if (l.startsWith('ha') || v.includes('ha-ng')) {
    return { voice: v.includes('abeo') || v.includes('male') ? 'hausa_male2' : 'hausa_female2', language: 'ha' }
  }
  if (l.startsWith('ig') || v.includes('ig-ng')) {
    return { voice: v.includes('male') ? 'igbo_male2' : 'igbo_female2', language: 'ig' }
  }

  const isMale = v.includes('abeo') || v.includes('male')
  return { voice: isMale ? 'jude' : 'idera', language: 'en' }
}

export default async function handler(req) {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const body = await req.json().catch(() => null)
  const rawText = typeof body?.text === 'string' ? body.text.trim() : ''
  if (!rawText) {
    return new Response(JSON.stringify({ error: 'Text is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const naijaKey = (process.env.NAIJA_ASR_KEY || '').trim()
  const { voice, language } = mapVoiceAndLang(body?.voice, body?.language)

  // 1. Primary: Naija Speech API (asr.naijallm.com/v1/audio/speech)
  if (naijaKey) {
    try {
      const res = await fetch(NAIJA_TTS_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${naijaKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'naija-tts',
          input: rawText.slice(0, 950),
          language,
          voice,
          response_format: 'mp3',
        }),
      })

      if (res.ok) {
        const audioBuffer = await res.arrayBuffer()
        return new Response(audioBuffer, {
          status: 200,
          headers: {
            'Content-Type': 'audio/mpeg',
            'X-Voice': voice,
            'X-Language': language,
          },
        })
      }
    } catch {
      // Fall through to backup TTS server if configured
    }
  }

  // 2. Backup: LITEPARSE_URL /tts
  const fallbackUrl = process.env.LITEPARSE_URL
  if (fallbackUrl) {
    const res = await fetch(`${fallbackUrl.replace(/\/$/, '')}/tts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-secret': process.env.LITEPARSE_SECRET || '',
      },
      body: JSON.stringify(body),
    })
    if (res.ok) {
      return new Response(await res.arrayBuffer(), {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg' },
      })
    }
  }

  return new Response(JSON.stringify({ error: 'TTS service unavailable' }), {
    status: 502,
    headers: { 'Content-Type': 'application/json' },
  })
}
