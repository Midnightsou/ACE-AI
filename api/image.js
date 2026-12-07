export const config = { runtime: 'edge' }

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}

export default async function handler(req) {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const apiKey = globalThis.process?.env?.HF_API_KEY
  if (!apiKey) return json({ error: 'HF_API_KEY is not configured' }, 503)

  let body
  try { body = await req.json() } catch { return json({ error: 'Invalid JSON body' }, 400) }

  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim().slice(0, 1000) : ''
  if (!prompt) return json({ error: 'Prompt is required' }, 400)

  try {
    const response = await fetch(
      'https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell/v1/images/generations',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          prompt,
          width: Math.max(256, Math.min(1536, Number(body.width) || 1024)),
          height: Math.max(256, Math.min(1536, Number(body.height) || 1024)),
          num_inference_steps: 4,
          guidance_scale: 0,
        }),
        signal: AbortSignal.timeout(60000),
      }
    )
    if (!response.ok) {
      const errorText = await response.text()
      return json({ error: `Image generation failed (${response.status})`, detail: errorText.slice(0, 140) }, 502)
    }
    return new Response(response.body, {
      status: 200,
      headers: { 'Content-Type': response.headers.get('Content-Type') || 'image/png' },
    })
  } catch {
    return json({ error: 'Image generation timed out or failed' }, 504)
  }
}
