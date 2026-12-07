export const config = { runtime: 'edge' }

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

  let form
  try {
    form = await req.formData()
  } catch {
    return json({ error: 'Invalid multipart body' }, 400)
  }

  const audio = form.get('audio')
  if (!audio || typeof audio === 'string') {
    return json({ error: 'No audio uploaded' }, 400)
  }

  const groqKey = getEnv('GROQ_API_KEY')
  if (groqKey) {
    try {
      const out = new FormData()
      out.append('file', audio, 'speech.webm')
      out.append('model', 'whisper-large-v3-turbo')
      const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${groqKey}` },
        body: out,
        signal: AbortSignal.timeout(25000),
      })
      if (response.ok) {
        const data = await response.json()
        return json({ text: (data.text || '').trim() })
      }
    } catch {
      // Try the Hugging Face fallback below.
    }
  }

  const hfKey = getEnv('HF_API_KEY') || getEnv('VITE_HF_API_KEY')
  if (!hfKey) {
    return json({ error: 'No STT API key configured (set GROQ_API_KEY or HF_API_KEY)' }, 503)
  }

  try {
    const bytes = await audio.arrayBuffer()
    const response = await fetch(
      'https://router.huggingface.co/hf-inference/models/openai/whisper-large-v3-turbo',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${hfKey}`,
          'Content-Type': audio.type || 'audio/webm',
        },
        body: bytes,
        signal: AbortSignal.timeout(25000),
      }
    )
    if (!response.ok) {
      const errorText = await response.text()
      return json({ error: `Whisper error (${response.status}): ${errorText.slice(0, 140)}` }, 502)
    }
    const data = await response.json()
    return json({ text: (data.text || '').trim() })
  } catch {
    return json({ error: 'Whisper transcription timed out or failed' }, 504)
  }
}
