import { trackUsage } from './usageTracker'
import { prepareOcrFile } from '../utils/prepareOcrFile'

function endpoint() {
  return '/api/ocr'
}

async function runOcr(file, engine, timeoutMs = 15000) {
  const form = new FormData()
  form.append('file', file)
  form.append('language', 'eng')
  form.append('OCREngine', String(engine))
  form.append('scale', 'true')
  form.append('detectOrientation', 'true')
  form.append('isOverlayRequired', 'false')

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetch(endpoint(), { method: 'POST', body: form, signal: controller.signal })
    const data = await res.json().catch(() => null)
    if (!data) {
      const err = new Error(`OCR service returned ${res.status}`)
      err.status = res.status
      throw err
    }

    if (!res.ok || data.IsErroredOnProcessing === true || data.IsErroredOnProcessing === 'true') {
      const msg = Array.isArray(data.ErrorMessage) ? data.ErrorMessage.join(' ') : data.ErrorMessage
      const err = new Error(msg || data.error || `OCR service returned ${res.status}`)
      err.status = res.status
      throw err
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

async function runOcrSpaceDirectFallback(file, engine = 2) {
  const apiKey = import.meta.env.VITE_OCR_SPACE_API_KEY
  if (!apiKey) return ''

  const form = new FormData()
  form.append('file', file)
  form.append('apikey', apiKey)
  form.append('language', 'eng')
  form.append('OCREngine', String(engine))
  form.append('scale', 'true')
  form.append('detectOrientation', 'true')

  const res = await fetch('https://api.ocr.space/parse/image', { method: 'POST', body: form })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data || data.IsErroredOnProcessing) return ''

  return (data.ParsedResults || [])
    .map((r) => r.ParsedText || '')
    .join('\n')
    .replace(/\r\n/g, '\n')
    .trim()
}

async function runLocalTesseractFallback(file, onProgress) {
  const mod = await import('tesseract.js/dist/tesseract.esm.min.js')
  const Tesseract = mod.default || mod
  const createWorker = Tesseract.createWorker
  if (!createWorker) throw new Error('Browser Tesseract worker unavailable')

  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        onProgress?.(Math.min(95, Math.round(50 + m.progress * 45)))
      }
    },
  })

  try {
    const { data } = await worker.recognize(file)
    return (data?.text || '').trim()
  } finally {
    await worker.terminate()
  }
}

export async function extractTextFromImage(file, onProgress, { skipResize = false, allowBrowserFallback = true } = {}) {
  onProgress?.(10)
  const small = skipResize ? file : await prepareOcrFile(file)
  onProgress?.(35)

  let text = ''
  let lastError = null

  for (const engine of [2, 1]) {
    try {
      text = await runOcr(small, engine, 15000)
      if (text.length > 3) break
    } catch (err) {
      if (err.name === 'AbortError') {
        lastError = new Error('OCR server timed out.')
        break
      }
      lastError = err
      if (err.status && [401, 403, 500, 502, 503, 504].includes(err.status)) {
        break
      }
      if (engine === 2 && !/no readable text|no text/i.test(err.message)) break
    }
    onProgress?.(engine === 2 ? 60 : 75)
  }

  if (!text || text.length <= 3) {
    try {
      text = await runOcrSpaceDirectFallback(small, 2)
    } catch {
      // Proceed
    }
  }

  if ((!text || text.length <= 3) && allowBrowserFallback) {
    try {
      onProgress?.(50)
      text = await runLocalTesseractFallback(small, onProgress)
    } catch (tessErr) {
      console.warn('Local Tesseract OCR fallback failed:', tessErr.message)
    }
  }

  onProgress?.(100)
  if (text) trackUsage('ocrPages', 1)
  if (!text) {
    throw lastError || new Error('No readable text found. Try a clearer photo.')
  }
  return text
}
