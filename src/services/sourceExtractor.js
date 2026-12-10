import { extractTextFromImage } from './ocr'
import { fetchURLContent } from './urlFetcher'

const MAX_DOJO_PDF_BYTES = 50 * 1024 * 1024
const MAX_DIGITAL_PAGES = 250
const MAX_SCANNED_OCR_PAGES = 30
const OCR_CONCURRENCY = 6

function cleanExtractedText(text) {
  return text
    .replace(/\\([a-z])\s+([a-z])\s+([a-z])\s+([a-z])/gi, '\\$1$2$3$4')
    .replace(/\\([a-z])\s+([a-z])\s+([a-z])/gi, '\\$1$2$3')
    .replace(/\\([a-z])\s+([a-z])/gi, '\\$1$2')
    .replace(/\\f\s*r\s*a\s*c/g, '\\frac')
    .replace(/\\o\s*m\s*e\s*g\s*a/g, '\\omega')
    .replace(/\\a\s*l\s*p\s*h\s*a/g, '\\alpha')
    .replace(/\\b\s*e\s*t\s*a/g, '\\beta')
    .replace(/\\g\s*a\s*m\s*m\s*a/g, '\\gamma')
    .replace(/\\p\s*s\s*i/g, '\\psi')
    .replace(/\\h\s*b\s*a\s*r/g, '\\hbar')
    .replace(/\\n\s*a\s*b\s*l\s*a/g, '\\nabla')
    .replace(/\\p\s*a\s*r\s*t\s*i\s*a\s*l/g, '\\partial')
    .replace(/\\i\s*n\s*f\s*t\s*y/g, '\\infty')
    .replace(/\\s\s*q\s*r\s*t/g, '\\sqrt')
    .replace(/\\s\s*u\s*m/g, '\\sum')
    .replace(/\\i\s*n\s*t/g, '\\int')
    .replace(/\\l\s*a\s*m\s*b\s*d\s*a/g, '\\lambda')
    .replace(/\\s\s*i\s*g\s*m\s*a/g, '\\sigma')
    .replace(/\\p\s*i/g, '\\pi')
    .replace(/\\t\s*h\s*e\s*t\s*a/g, '\\theta')
    .replace(/\\m\s*u/g, '\\mu')
    .replace(/¶si/g, 'ψ')
    .replace(/¶/g, 'ψ')
}

async function renderPdfPageToFastJpeg(page, pageNum) {
  // scale 1.25 + JPEG 0.72 produces ~90 KB crisp images (3.5x faster upload than 1.5x/0.82)
  const viewport = page.getViewport({ scale: 1.25 })
  const canvas = document.createElement('canvas')
  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)
  const ctx = canvas.getContext('2d', { alpha: false })

  await page.render({ canvasContext: ctx, viewport }).promise

  const blob = await new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.72)
  )

  canvas.width = 0
  canvas.height = 0

  if (!blob) throw new Error(`Failed to render page ${pageNum}`)
  return new File([blob], `p_${pageNum}.jpg`, { type: 'image/jpeg' })
}

async function extractMultiLayerPDF(file, onStatus) {
  if (file.size > MAX_DOJO_PDF_BYTES) {
    throw new Error('PDF exceeds 50 MB limit. Split it into smaller chapters.')
  }

  onStatus?.('Reading PDF pages...')
  const pdfjsLib = await import('pdfjs-dist')
  if (pdfjsLib.GlobalWorkerOptions && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url,
    ).toString()
  }

  const arrayBuffer = await file.arrayBuffer()
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise
  const totalPages = Math.min(pdf.numPages, MAX_DIGITAL_PAGES)

  const pageResults = new Array(totalPages).fill('')
  const scannedPageNums = []

  // Layer 1: Instant digital text extraction across all pages
  for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
    const page = await pdf.getPage(pageNum)
    const content = await page.getTextContent()
    const rawText = content.items.map((item) => item.str || '').join(' ').trim()

    if (rawText.length >= 30) {
      pageResults[pageNum - 1] = `[Page ${pageNum}]\n${cleanExtractedText(rawText)}`
    } else {
      scannedPageNums.push(pageNum)
    }
  }

  // Layer 2 & 3: Parallel 6-page fast OCR for scanned pages (skips double-resize & heavy browser Tesseract per page)
  if (scannedPageNums.length > 0) {
    const pagesToOcr = scannedPageNums.slice(0, MAX_SCANNED_OCR_PAGES)
    let completed = 0
    onStatus?.(`Fast OCR: 0/${pagesToOcr.length} scanned pages...`)

    for (let i = 0; i < pagesToOcr.length; i += OCR_CONCURRENCY) {
      const batch = pagesToOcr.slice(i, i + OCR_CONCURRENCY)
      await Promise.all(
        batch.map(async (pageNum) => {
          try {
            const page = await pdf.getPage(pageNum)
            const jpegFile = await renderPdfPageToFastJpeg(page, pageNum)
            const ocrText = await extractTextFromImage(jpegFile, () => {}, {
              skipResize: true,
              allowBrowserFallback: pagesToOcr.length <= 3,
            })
            if (ocrText?.trim()) {
              pageResults[pageNum - 1] = `[Page ${pageNum}]\n${cleanExtractedText(ocrText.trim())}`
            }
          } catch (err) {
            console.warn(`Page ${pageNum} OCR skipped:`, err.message)
          } finally {
            completed += 1
            onStatus?.(`Fast OCR: ${completed}/${pagesToOcr.length} pages...`)
          }
        })
      )
    }
  }

  const combined = pageResults.filter(Boolean).join('\n\n').trim()
  if (!combined) {
    throw new Error('No readable text could be extracted from this PDF.')
  }

  return combined
}

export async function extractFromFile(file, onStatus) {
  const isPDF = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
  const isImage = file.type.startsWith('image/')
  const isDocx = file.name.toLowerCase().endsWith('.docx')
  const isText = file.type === 'text/plain' || file.name.toLowerCase().endsWith('.txt')

  if (isPDF) {
    const text = await extractMultiLayerPDF(file, onStatus)
    return { text, type: 'pdf' }
  }

  if (isImage) {
    onStatus?.('Reading image...')
    const text = await extractTextFromImage(file, () => {})
    return { text: cleanExtractedText(text), type: 'image' }
  }

  if (isDocx) {
    onStatus?.('Reading Word document...')
    const mammoth = await import('mammoth')
    const arrayBuffer = await file.arrayBuffer()
    const result = await mammoth.extractRawText({ arrayBuffer })
    return { text: cleanExtractedText(result.value), type: 'docx' }
  }

  if (isText) {
    onStatus?.('Reading text file...')
    const text = await file.text()
    return { text: cleanExtractedText(text), type: 'text' }
  }

  throw new Error(`Unsupported file type: ${file.type || file.name}`)
}

export async function extractFromURL(url) {
  const text = await fetchURLContent(url)
  return { text, type: 'url' }
}

export function generateSourceId() {
  return `src_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

export function getSourceIcon(type) {
  const icons = {
    pdf: 'PDF',
    image: 'IMG',
    docx: 'DOC',
    text: 'TXT',
    url: 'URL',
    paste: 'TXT',
    web: 'WEB',
  }
  return icons[type] || 'DOC'
}

export function truncateText(text, maxLength = 60000) {
  if (text.length <= maxLength) return text
  return text.slice(0, maxLength) + '\n\n[Content truncated for processing...]'
}
