import { complete, MODELS } from './deepseekClient'

export function parsePodcastScript(script) {
  const lines = script.split('\n').filter((l) => l.trim())
  const segments = []

  for (const line of lines) {
    if (line.startsWith('ALEX:')) {
      segments.push({
        speaker: 'ALEX',
        text: line.replace('ALEX:', '').trim(),
      })
    } else if (line.startsWith('SAM:')) {
      segments.push({
        speaker: 'SAM',
        text: line.replace('SAM:', '').trim(),
      })
    }
  }

  return segments
}

export function getAvailableVoices() {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      resolve([])
      return
    }

    const voices = window.speechSynthesis.getVoices()

    if (voices.length) {
      resolve(voices)
    } else {
      window.speechSynthesis.onvoiceschanged = () => {
        resolve(window.speechSynthesis.getVoices())
      }
    }
  })
}

export function pickVoices(voices) {
  // Try to pick two distinct voices — one for Alex, one for Sam
  const english = voices.filter(
    (v) => v.lang.startsWith('en') && !v.name.includes('Zira')
  )

  const female =
    english.find((v) =>
      /female|woman|girl|zira|samantha|victoria|karen|moira|fiona|tessa/i.test(
        v.name
      )
    ) || english[0]

  const male =
    english.find(
      (v) =>
        v !== female &&
        (/male|man|guy|daniel|alex|david|mark|fred|ralph|bruce|lee/i.test(
          v.name
        ) ||
          true)
    ) ||
    english[1] ||
    english[0]

  return { alex: female, sam: male }
}

// ─────────────────────────────────────────────
// AI helper (replaces any prior callAI / streaming usage)
// ─────────────────────────────────────────────

export async function callAI(prompt) {
  return complete({
    model: MODELS.chat,
    messages: [
      {
        role: 'user',
        content: prompt,
      },
    ],
    temperature: 0.7,
    maxTokens: 1024,
  })
}