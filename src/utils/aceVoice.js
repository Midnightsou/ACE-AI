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
  const source = JSON.stringify([options.language, options.voice || '', options.rate, text])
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

export async function fetchSpeechBlob(text, { language = 'en', voice, rate = '+0%' } = {}) {
  const cleanText = typeof text === 'string' ? text.trim() : ''
  if (!cleanText) throw new Error('Speech text is required.')
  if (cleanText.length > 5000) throw new Error('Speech text is too long to synthesize at once.')

  const options = { language, voice, rate }
  let cacheKey = null
  try {
    cacheKey = await hashCacheKey(cleanText, options)
    const cached = await getCachedBlob(cacheKey)
    if (cached) return cached
  } catch {
    // Audio caching is optional; synthesis can proceed without IndexedDB.
  }

  const response = await fetch(TTS_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: cleanText, ...options }),
  })
  if (!response.ok) throw new Error(`Cloud speech request failed (${response.status}).`)

  const blob = await response.blob()
  if (!blob.size || !blob.type.includes('audio')) throw new Error('Cloud speech returned invalid audio.')

  try {
    await setCachedBlob(cacheKey, blob)
  } catch {
    // The browser may deny persistent storage or exceed its quota.
  }
  return blob
}

function sentenceList(text) {
  return cleanForSpeech(text)
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
}

function rateForSettings(settings = {}) {
  const preset = VOICE_PRESETS.find((item) => item.id === settings.presetId) || VOICE_PRESETS[0]
  const multiplier = preset.rate * (settings.rate || 1)
  const percent = Math.max(-30, Math.min(30, Math.round((multiplier - 1) * 100)))
  return `${percent >= 0 ? '+' : ''}${percent}%`
}

export function createAceSpeaker({
  getSettings = () => ({}),
  getLanguage = () => 'en',
  onStart,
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
      if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
        onFallbackNotice?.('Device speech is unavailable')
        resolve()
        return
      }

      onFallbackNotice?.('Using offline device voice')
      onStart?.()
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

      try {
        window.speechSynthesis.speak(utterance)
      } catch {
        finish()
      }
    })
  }

  function playAudioBlob(blob) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob)
      const audio = new Audio(url)
      let settled = false

      const finish = (played) => {
        if (settled) return
        settled = true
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
        onStart?.()
        try {
          played = await playAudioBlob(blob)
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
          await speakOnDevice(item.text, {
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
    const settings = getSettings() || {}
    const sentences = sentenceList(text)
    if (!sentences.length) return Promise.resolve()

    const promises = sentences.map((sentence) => new Promise((resolve) => {
      const options = {
        language: overrides.language || getLanguage() || 'en',
        voice: overrides.voice,
        rate: overrides.rate || rateForSettings(settings),
      }
      const item = { text: sentence, options, deviceVoiceURI: overrides.deviceVoiceURI, audioPromise: null, resolve }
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

export async function buildDojoPodcastMp3(segments, { language = 'en-NG', onProgress } = {}) {
  if (!Array.isArray(segments) || segments.length === 0) {
    throw new Error('The podcast has no speech segments.')
  }

  const blobs = []
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index]
    const voice = segment.speaker === 'SAM' || segment.speaker === 'host2'
      ? 'en-NG-AbeoNeural'
      : 'en-NG-EzinneNeural'
    blobs.push(await fetchSpeechBlob(segment.text, { language, voice }))
    onProgress?.(index + 1, segments.length)
  }
  return new Blob(blobs, { type: 'audio/mpeg' })
}
