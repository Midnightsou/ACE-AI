import { trackUsage } from '../services/usageTracker'
import { cleanForSpeech, VOICE_PRESETS } from '../services/voice'

const DB_NAME = 'ace-voice-cache'
const STORE_NAME = 'clips'
const MAX_CACHE_BYTES = 30 * 1024 * 1024
const TTS_ENDPOINT = '/api/tts'

function openVoiceDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable'))
      return
    }

    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error('Could not open voice cache'))
    request.onblocked = () => reject(new Error('Voice cache is blocked'))
  })
}

async function hashCacheKey(text, options) {
  if (!globalThis.crypto?.subtle) return null
  const source = JSON.stringify([options.language, options.voice || '', text])
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function getCachedBlob(key) {
  if (!key) return null
  const db = await openVoiceDB()
  try {
    const record = await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly')
      const request = transaction.objectStore(STORE_NAME).get(key)
      request.onsuccess = () => resolve(request.result || null)
      request.onerror = () => reject(request.error || new Error('Could not read voice cache'))
    })
    return record?.blob || null
  } finally {
    db.close()
  }
}

async function setCachedBlob(key, blob) {
  if (!key) return
  const db = await openVoiceDB()
  try {
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite')
      const store = transaction.objectStore(STORE_NAME)
      store.put({ key, blob, size: blob.size, createdAt: Date.now() })

      const request = store.getAll()
      request.onsuccess = () => {
        const records = request.result
        let totalBytes = records.reduce((sum, record) => sum + record.size, 0)
        records.sort((a, b) => a.createdAt - b.createdAt)
        for (const record of records) {
          if (totalBytes <= MAX_CACHE_BYTES) break
          store.delete(record.key)
          totalBytes -= record.size
        }
      }

      transaction.oncomplete = resolve
      transaction.onerror = () => reject(transaction.error || new Error('Could not save voice cache'))
      transaction.onabort = () => reject(transaction.error || new Error('Voice cache write was cancelled'))
    })
  } finally {
    db.close()
  }
}

function normalizeLangCode(lang = 'en') {
  const raw = String(lang || 'en').toLowerCase()
  if (raw.startsWith('yo')) return 'yo'
  if (raw.startsWith('ha')) return 'ha'
  if (raw.startsWith('ig')) return 'ig'
  return 'en'
}

export async function fetchSpeechBlob(text, { language = 'en', voice } = {}) {
  const cleanText = typeof text === 'string' ? text.trim() : ''
  if (!cleanText) throw new Error('Speech text is required.')
  const boundedText = cleanText.slice(0, 950)
  const normLang = normalizeLangCode(language)

  const options = { language: normLang, voice }
  let cacheKey = null
  try {
    cacheKey = await hashCacheKey(boundedText, options)
    const cached = await getCachedBlob(cacheKey)
    if (cached) return cached
  } catch {
    // Audio caching is optional
  }

  const response = await fetch(TTS_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: boundedText,
      input: boundedText,
      model: 'naija-tts',
      response_format: 'mp3',
      ...options,
    }),
  })
  if (!response.ok) {
    const err = new Error(`Cloud speech request failed (${response.status}).`)
    err.status = response.status
    throw err
  }

  const blob = await response.blob()
  if (!blob.size || !blob.type.includes('audio')) throw new Error('Cloud speech returned invalid audio.')
  trackUsage('ttsChars', boundedText.length)

  try {
    await setCachedBlob(cacheKey, blob)
  } catch {
    // Ignore quota errors
  }
  return blob
}

// Group sentences into chunks <= 900 chars so we make 1 API request per turn instead of 1 per sentence
function chunkForNaijaTts(text, maxChars = 900) {
  const cleaned = cleanForSpeech(text)
  if (!cleaned) return []
  if (cleaned.length <= maxChars) return [cleaned]

  const sentences = cleaned.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean)
  const chunks = []
  let current = ''

  for (const sentence of sentences) {
    if ((current + ' ' + sentence).trim().length <= maxChars) {
      current = (current ? current + ' ' : '') + sentence
    } else {
      if (current) chunks.push(current)
      current = sentence.slice(0, maxChars)
    }
  }
  if (current) chunks.push(current)
  return chunks
}

export function createAceSpeaker({
  getSettings = () => ({}),
  getLanguage = () => 'en',
  onStart,
  onProgressText,
  onIdle,
  onFallbackNotice,
  onCloudSuccess,
} = {}) {
  let queue = []
  let processing = false
  let processingGeneration = null
  let generation = 0
  let activeAudio = null
  let cancelAudio = null
  let cancelDeviceSpeech = null

  function speakOnDevice(text, settings) {
    return new Promise((resolve) => {
      onStart?.()
      onProgressText?.(text, text)

      if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
        onFallbackNotice?.('Device speech is unavailable')
        resolve()
        return
      }

      onFallbackNotice?.('Using offline device voice')
      const utterance = new SpeechSynthesisUtterance(text)
      const preset = VOICE_PRESETS.find((item) => item.id === settings.presetId) || VOICE_PRESETS[0]
      const availableVoices = window.speechSynthesis.getVoices()
      const selectedVoice = availableVoices.find((item) => item.voiceURI === settings.voiceURI)
      if (selectedVoice) {
        utterance.voice = selectedVoice
        utterance.lang = selectedVoice.lang
      }
      utterance.rate = preset.rate * (settings.rate || 1)
      utterance.pitch = preset.pitch

      let settled = false
      const finish = () => {
        if (settled) return
        settled = true
        window.clearTimeout(safetyTimer)
        if (cancelDeviceSpeech === cancel) cancelDeviceSpeech = null
        resolve()
      }
      const cancel = () => {
        window.speechSynthesis.cancel()
        finish()
      }
      utterance.onend = finish
      utterance.onerror = finish
      cancelDeviceSpeech = cancel

      const safetyTimer = window.setTimeout(finish, Math.max(3000, text.length * 75))

      try {
        window.speechSynthesis.speak(utterance)
      } catch {
        finish()
      }
    })
  }

  function playAudioBlob(blob, fullChunkText,playbackRate = 1) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob)
      const audio = new Audio(url)
      audio.playbackRate = Math.max(0.7, Math.min(1.5, playbackRate))
      let settled = false
      let syncTimer = null

      const words = fullChunkText.split(/\s+/).filter(Boolean)

      const finish = (played) => {
        if (settled) return
        settled = true
        if (syncTimer) window.clearInterval(syncTimer)
        if (played) onProgressText?.(fullChunkText, fullChunkText)
        audio.onended = null
        audio.onerror = null
        URL.revokeObjectURL(url)
        if (activeAudio === audio) activeAudio = null
        if (cancelAudio === cancel) cancelAudio = null
        resolve(played)
      }
      const cancel = () => {
        audio.pause()
        finish(false)
      }

      activeAudio = audio
      cancelAudio = cancel

      audio.onplay = () => {
        onStart?.()
        // Reveal words smoothly in lockstep with audio playback progress
        syncTimer = window.setInterval(() => {
          if (!audio.duration || !Number.isFinite(audio.duration)) return
          const ratio = Math.min(1, Math.max(0.08, audio.currentTime / audio.duration))
          const count = Math.max(1, Math.ceil(words.length * ratio))
          onProgressText?.(words.slice(0, count).join(' '), fullChunkText)
        }, 90)
      }

      audio.onended = () => finish(true)
      audio.onerror = () => finish(false)
      audio.play().catch(() => finish(false))
    })
  }

  function fetchItem(item) {
    if (!item.audioPromise) {
      item.audioPromise = fetchSpeechBlob(item.text, item.options).catch(() => null)
    }
    return item.audioPromise
  }

  async function pump() {
    if (processing) return
    processing = true
    const ownGeneration = generation
    processingGeneration = ownGeneration

    while (queue.length && ownGeneration === generation) {
      const item = queue.shift()
      const blob = await fetchItem(item)
      if (queue.length) fetchItem(queue[0])
      if (ownGeneration !== generation) {
        item.resolve()
        break
      }

      let played = false
      if (blob) {
        const settings = getSettings() || {}
        const preset = VOICE_PRESETS.find((v) => v.id === settings.presetId) || VOICE_PRESETS[0]
        const rate = preset.rate * (settings.rate || 1)
        try {
          played = await playAudioBlob(blob, item.rawText, rate)
        } catch {
          played = false
        }
      }
      if (ownGeneration !== generation) {
        item.resolve()
        break
      }

      if (played) {
        onCloudSuccess?.()
      } else {
        try {
          const settings = getSettings() || {}
          await speakOnDevice(item.rawText, {
            ...settings,
            voiceURI: item.deviceVoiceURI || settings.voiceURI,
          })
        } catch {
          onFallbackNotice?.('Device speech is unavailable')
        }
      }
      item.resolve()
    }

    if (processingGeneration === ownGeneration) {
      processing = false
      processingGeneration = null
      if (ownGeneration === generation) onIdle?.()
    }
  }

  function speak(text, overrides = {}) {
    const chunks = chunkForNaijaTts(text, 900)
    if (!chunks.length) return Promise.resolve()

    const lang = normalizeLangCode(overrides.language || getLanguage() || 'en')
    const defaultVoice =
      lang === 'yo' ? 'yoruba_female2' :
      lang === 'ha' ? 'hausa_female2' :
      lang === 'ig' ? 'igbo_female2' : 'idera'

    const promises = chunks.map((chunk) => new Promise((resolve) => {
      const options = {
        language: lang,
        voice: overrides.voice || defaultVoice,
      }
      const item = {
        text: chunk,
        rawText: overrides.displayText || chunk,
        options,
        deviceVoiceURI: overrides.deviceVoiceURI,
        audioPromise: null,
        resolve,
      }
      queue.push(item)
    }))
    if (queue.length) fetchItem(queue[0])
    pump()
    return Promise.all(promises)
  }

  function stop() {
    generation += 1
    queue.forEach((item) => item.resolve())
    queue = []
    if (activeAudio) {
      cancelAudio?.()
    }
    cancelDeviceSpeech?.()
    processing = false
    processingGeneration = null
  }

  return { speak, stop, isBusy: () => processing || queue.length > 0 }
}

export function getNeuralVoiceForSegment(segment, language = 'en') {
  const spk = String(segment.speaker || '').toUpperCase()
  const lang = normalizeLangCode(language)

  if (spk === 'ALEX') return 'idera'
  if (spk === 'SAM') return 'jude'
  if (spk === 'MICHAEL') return 'tayo'
  if (spk === 'SARAH') return 'chinenye'
  if (spk === 'FEMI') return 'yoruba_male2'
  if (spk === 'TEMITOPE') return 'yoruba_female2'
  if (spk === 'GARUBA') return 'hausa_male2'
  if (spk === 'AMINA') return 'hausa_female2'

  const isMale = segment.gender === 'male' || spk === 'HOST2'
  if (lang === 'yo') return isMale ? 'yoruba_male2' : 'yoruba_female2'
  if (lang === 'ha') return isMale ? 'hausa_male2' : 'hausa_female2'
  if (lang === 'ig') return isMale ? 'igbo_male2' : 'igbo_female2'
  return isMale ? 'jude' : 'idera'
}

export async function buildDojoPodcastMp3(segments, { language = 'en', onProgress } = {}) {
  if (!Array.isArray(segments) || segments.length === 0) {
    throw new Error('The podcast has no speech segments.')
  }

  const normLang = normalizeLangCode(language)
  const blobs = []
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index]
    const voice = getNeuralVoiceForSegment(segment, normLang)
    blobs.push(await fetchSpeechBlob(segment.text, { language: normLang, voice }))
    onProgress?.(index + 1, segments.length)
  }
  return new Blob(blobs, { type: 'audio/mpeg' })
}
