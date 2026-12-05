import { prepareOcrFile } from '../utils/prepareOcrFile'

function endpoint() {
  return '/api/ocr'
}

async function runOcr(file, engine) {
  const form = new FormData()
  form.append('file', file)
  form.append('language', 'eng')
  form.append('OCREngine', String(engine))
  form.append('scale', 'true')
  form.append('detectOrientation', 'true')
  form.append('isOverlayRequired', 'false')

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 30000)

  try {
    const res = await fetch(endpoint(), { method: 'POST', body: form, signal: controller.signal })
    const data = await res.json().catch(() => null)
    if (!data) throw new Error(`OCR service returned ${res.status}`)

    if (!res.ok || data.IsErroredOnProcessing === true || data.IsErroredOnProcessing === 'true') {
      const msg = Array.isArray(data.ErrorMessage) ? data.ErrorMessage.join(' ') : data.ErrorMessage
      throw new Error(msg || data.error || `OCR service returned ${res.status}`)
    }

    if (typeof data.text === 'string') return data.text.trim()

    return (data.ParsedResults || [])
      .map((r) => r.ParsedText || '')
      .join('\n')
      .replace(/\r\n/g, '\n')
      .trim()
  } finally {
    clearTimeout(timer)
  }
}

export async function extractTextFromImage(file, onProgress) {
  onProgress?.(10)
  const small = await prepareOcrFile(file)
  onProgress?.(35)

  let text = ''
  let lastError = null

  for (const engine of [2, 1]) {
    try {
      text = await runOcr(small, engine)
      if (text.length > 3) break
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error('OCR took too long. Try a smaller or clearer image.')
      }
      lastError = err
      if (engine === 2 && !/no readable text|no text/i.test(err.message)) throw err
    }
    onProgress?.(engine === 2 ? 65 : 90)
  }

  onProgress?.(100)
  if (!text) {
    throw lastError || new Error('No readable text found. Try a clearer, well-lit photo.')
  }
  return text
}