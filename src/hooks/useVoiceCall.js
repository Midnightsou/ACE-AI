import { useRef, useState, useCallback, useEffect } from 'react'
import { useUserStore } from '../store/userStore'
import { useChatStore } from '../store/chatStore'
import { useConversationStore } from '../store/conversationStore'
import { streamCompletion, MODELS } from '../services/deepseekClient'
import { buildSystemPrompt } from '../prompts/systemPrompt'
import { reserveMessageSlot, createConversation, saveMessage } from '../services/memory'
import {
  createRecognizer, takeSpeakable, loadVoices,
  loadVoiceSettings, saveVoiceSettings, defaultSttLang, sttSupported,
} from '../services/voice'
import { createAceSpeaker } from '../utils/aceVoice'

const VOICE_RULES = `

ACE LIVE MODE: You are speaking aloud. Reply in 1 to 3 short, natural spoken sentences unless the user asks for detail. No lists, no markdown, no symbols, no URLs. If the user speaks Pidgin, Yoruba or Hausa, answer in the same language.`

export function useVoiceCall() {
  const user = useUserStore((s) => s.user)
  const [status, setStatus] = useState('idle')
  const [interim, setInterim] = useState('')
  const [transcript, setTranscript] = useState('')
  const [reply, setReply] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [voices, setVoices] = useState([])
  const [settings, setSettingsState] = useState(loadVoiceSettings)
  const [usingRecorder, setUsingRecorder] = useState(false)

  const settingsRef = useRef(settings)
  const activeRef = useRef(false)
  const recRef = useRef(null)
  const mediaRecRef = useRef(null)
  const mediaStreamRef = useRef(null)
  const vadFrameRef = useRef(null)
  const audioCtxRef = useRef(null)
  const abortRef = useRef(null)
  const streamDoneRef = useRef(true)
  const speakerRef = useRef(null)
  const listenRef = useRef(() => {})
  const listenRestartTimerRef = useRef(null)
  const suppressRestartRef = useRef(false)
  const fallbackNoticeShownRef = useRef(false)
  const useRecorderFallbackRef = useRef(false)

  const stopRecorder = useCallback(() => {
    if (vadFrameRef.current) {
      cancelAnimationFrame(vadFrameRef.current)
      vadFrameRef.current = null
    }
    if (mediaRecRef.current && mediaRecRef.current.state !== 'inactive') {
      try { mediaRecRef.current.stop() } catch { /* recorder may already be stopped */ }
    }
    mediaRecRef.current = null
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop())
      mediaStreamRef.current = null
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
  }, [])

  const clearRecognitionTimers = useCallback(() => {
    window.clearTimeout(listenRestartTimerRef.current)
    listenRestartTimerRef.current = null
  }, [])

  const scheduleListen = useCallback((delay = 450) => {
    window.clearTimeout(listenRestartTimerRef.current)
    listenRestartTimerRef.current = window.setTimeout(() => {
      listenRestartTimerRef.current = null
      if (activeRef.current) listenRef.current()
    }, delay)
  }, [])

  useEffect(() => { loadVoices().then(setVoices) }, [])

  const sttLang = settings.sttLang || defaultSttLang(user?.profile?.language)

  useEffect(() => {
    speakerRef.current = createAceSpeaker({
      getSettings: () => settingsRef.current,
      getLanguage: () => settingsRef.current.sttLang
        || defaultSttLang(useUserStore.getState().user?.profile?.language),
      onStart: () => setStatus('speaking'),
      onFallbackNotice: (message) => {
        if (fallbackNoticeShownRef.current) return
        fallbackNoticeShownRef.current = true
        setNotice(message)
      },
      onIdle: () => {
        if (activeRef.current && streamDoneRef.current) scheduleListen(350)
      },
    })
    return () => speakerRef.current?.stop()
  }, [scheduleListen])

  function updateSettings(patch) {
    const merged = { ...settingsRef.current, ...patch }
    settingsRef.current = merged
    setSettingsState(merged)
    saveVoiceSettings(merged)
  }

  const persist = useCallback(async (userText, aiText) => {
    try {
      const uid = user?.uid
      if (!uid) return
      const conv = useConversationStore.getState()
      let convId = conv.activeConversationId
      if (!convId) {
        convId = await createConversation(uid, userText.slice(0, 50))
        conv.setActiveConversationId(convId)
      }
      await saveMessage(uid, convId, { role: 'user', content: userText })
      await saveMessage(uid, convId, { role: 'assistant', content: aiText })
    } catch (err) {
      console.warn('Voice transcript not saved:', err.message)
    }
  }, [user])

  const handleUserText = useCallback(async (text) => {
    const clean = (text || '').trim()
    if (!clean) {
      if (activeRef.current) scheduleListen(400)
      return
    }
    setStatus('thinking')
    setInterim('')
    setTranscript(clean)
    setReply('')
    setError('')
    const uid = user?.uid
    const speaker = speakerRef.current

    try {
      if (uid) {
        const slot = await reserveMessageSlot(uid)
        if (!slot.allowed) {
          speaker.speak('You have used your free messages for now. Open the app to upgrade or wait for the countdown.')
          activeRef.current = false
          return
        }
      }

      const chat = useChatStore.getState()
      const history = chat.messages.slice(-8).map((m) => ({ role: m.role, content: m.content }))
      abortRef.current = new AbortController()
      streamDoneRef.current = false
      let spokenLen = 0

      const full = await streamCompletion({
        model: MODELS.chat,
        messages: [
          { role: 'system', content: buildSystemPrompt(user?.profile, chat.messages) + VOICE_RULES },
          ...history,
          { role: 'user', content: clean },
        ],
        temperature: 0.6,
        maxTokens: 400,
        signal: abortRef.current.signal,
        onChunk: (content) => {
          setReply(content)
          const { sentences, consumed } = takeSpeakable(content.slice(spokenLen))
          sentences.forEach((sentence) => speaker.speak(sentence))
          spokenLen += consumed
        },
      })

      const rest = full.slice(spokenLen)
      if (rest.trim()) speaker.speak(rest)

      chat.addMessage({ role: 'user', content: clean })
      chat.addMessage({ role: 'assistant', content: full })
      persist(clean, full)

      streamDoneRef.current = true
      if (!speaker.isBusy() && activeRef.current) scheduleListen(350)
    } catch (err) {
      streamDoneRef.current = true
      if (err.name === 'AbortError') return
      setError('Could not reach Ace. Check your connection.')
      if (activeRef.current) scheduleListen(1200)
    }
  }, [user, persist, scheduleListen])

  const listenWithRecorder = useCallback(async () => {
    if (!activeRef.current) return
    stopRecorder()

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setUsingRecorder(false)
      setStatus('idle')
      setError('Mic recording is not supported here. Type a message below instead.')
      return
    }

    setUsingRecorder(true)
    setError('')
    setInterim('')

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      if (!activeRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      mediaStreamRef.current = stream
      setStatus('listening')

      const chunks = []
      const recorder = new MediaRecorder(stream)
      mediaRecRef.current = recorder
      let spokeEnough = false

      recorder.ondataavailable = (event) => {
        if (event.data?.size > 0) chunks.push(event.data)
      }

      recorder.onstop = async () => {
        const wasSuppressed = suppressRestartRef.current
        suppressRestartRef.current = false
        stopRecorder()
        if (wasSuppressed || !activeRef.current) return

        if (!spokeEnough) {
          setInterim('')
          scheduleListen(250)
          return
        }

        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
        if (blob.size < 2500) {
          setInterim('')
          scheduleListen(300)
          return
        }

        setStatus('thinking')
        setInterim('Transcribing…')
        try {
          const form = new FormData()
          form.append('audio', blob, 'speech.webm')
          const response = await fetch('/api/stt', { method: 'POST', body: form })

          if (response.status === 404) {
            setInterim('')
            setUsingRecorder(false)
            setStatus('idle')
            setError('Local Vite server does not run /api/stt. Run "npx vercel dev" locally or test on the deployed app.')
            return
          }

          const rawText = await response.text()
          let data = {}
          try { data = rawText ? JSON.parse(rawText) : {} } catch { data = {} }

          if (!response.ok) throw new Error(data.error || `Transcription failed (${response.status})`)
          if (data.text) await handleUserText(data.text)
          else {
            setInterim('')
            scheduleListen(350)
          }
        } catch (err) {
          setInterim('')
          setError(err.message || 'Could not transcribe audio.')
          scheduleListen(1500)
        }
      }

      recorder.start()

      const AudioContextClass = window.AudioContext || window.webkitAudioContext
      if (!AudioContextClass) return
      const context = new AudioContextClass()
      audioCtxRef.current = context
      const source = context.createMediaStreamSource(stream)
      const analyser = context.createAnalyser()
      analyser.fftSize = 512
      source.connect(analyser)
      const volumeData = new Uint8Array(analyser.frequencyBinCount)

      let loudFrames = 0
      let silenceStart = null
      const startedAt = Date.now()

      const checkVolume = () => {
        if (!mediaRecRef.current || mediaRecRef.current.state !== 'recording') return
        analyser.getByteFrequencyData(volumeData)
        let sum = 0
        for (let i = 4; i < 48; i += 1) sum += volumeData[i]
        const voiceEnergy = sum / 44

        if (voiceEnergy > 28) {
          loudFrames += 1
          silenceStart = null
          if (loudFrames >= 18) {
            spokeEnough = true
            setInterim('Hearing you…')
          }
        } else if (spokeEnough) {
          if (!silenceStart) silenceStart = Date.now()
          if (Date.now() - silenceStart > 1400) {
            recorder.stop()
            return
          }
        } else {
          loudFrames = Math.max(0, loudFrames - 1)
          if (Date.now() - startedAt > 15000) {
            recorder.stop()
            return
          }
        }
        vadFrameRef.current = requestAnimationFrame(checkVolume)
      }
      vadFrameRef.current = requestAnimationFrame(checkVolume)
    } catch (err) {
      setUsingRecorder(false)
      setStatus('idle')
      setError(
        err.name === 'NotAllowedError'
          ? 'Microphone blocked. Click the lock/mic icon in your browser bar to allow mic access.'
          : 'Could not access microphone. Use text instead.'
      )
    }
  }, [handleUserText, scheduleListen, stopRecorder])

  const listen = useCallback(() => {
    if (!activeRef.current) return
    clearRecognitionTimers()

    if (!sttSupported || useRecorderFallbackRef.current) {
      listenWithRecorder()
      return
    }

    setError('')
    setInterim('')

    const rec = createRecognizer({
      lang: settingsRef.current.sttLang || defaultSttLang(user?.profile?.language),
      onStart: () => {
        if (activeRef.current) setStatus('listening')
      },
      onInterim: (value) => {
        setInterim(value)
        if (value) setStatus('listening')
      },
      onError: (code) => {
        if (!activeRef.current || (code === 'aborted' && suppressRestartRef.current)) return
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          clearRecognitionTimers()
          setError('Microphone blocked. Allow mic access in your browser settings, or type below.')
          activeRef.current = false
          setStatus('idle')
        } else if (code === 'network' || code === 'language-not-supported') {
          useRecorderFallbackRef.current = true
          suppressRestartRef.current = true
          try { rec.abort() } catch { /* recognition may already be stopped */ }
          setNotice('Browser speech is unavailable. Mic recording is using Whisper instead.')
          listenWithRecorder()
        }
      },
      onEnd: (finalText) => {
        if (recRef.current === rec) recRef.current = null
        if (suppressRestartRef.current) {
          suppressRestartRef.current = false
          return
        }
        if (!activeRef.current) return
        if (finalText) handleUserText(finalText)
        else scheduleListen(450)
      },
    })
    recRef.current = rec
    try {
      rec.start()
    } catch {
      useRecorderFallbackRef.current = true
      listenWithRecorder()
    }
  }, [clearRecognitionTimers, handleUserText, listenWithRecorder, scheduleListen, user?.profile?.language])

  useEffect(() => {
    listenRef.current = listen
  }, [listen])

  const start = useCallback(() => {
    clearRecognitionTimers()
    suppressRestartRef.current = false
    fallbackNoticeShownRef.current = false
    setNotice('')
    setError('')
    activeRef.current = true
    listen()
  }, [clearRecognitionTimers, listen])

  const interrupt = useCallback(() => {
    if (mediaRecRef.current && mediaRecRef.current.state === 'recording') {
      mediaRecRef.current.stop()
      return
    }
    clearRecognitionTimers()
    abortRef.current?.abort()
    speakerRef.current?.stop()
    streamDoneRef.current = true
    if (recRef.current) {
      suppressRestartRef.current = true
      recRef.current.abort()
    }
    activeRef.current = true
    scheduleListen(300)
  }, [clearRecognitionTimers, scheduleListen])

  const end = useCallback(() => {
    clearRecognitionTimers()
    activeRef.current = false
    abortRef.current?.abort()
    speakerRef.current?.stop()
    suppressRestartRef.current = true
    stopRecorder()
    setUsingRecorder(false)
    recRef.current?.abort()
    recRef.current = null
    setStatus('idle')
  }, [clearRecognitionTimers, stopRecorder])

  const previewVoice = useCallback((text) => {
    speakerRef.current?.stop()
    speakerRef.current?.speak(text)
  }, [])

  useEffect(() => end, [end])

  return {
    status, interim, transcript, reply, error, notice, voices, settings, sttLang, usingRecorder,
    start, end, interrupt, updateSettings, previewVoice, submitText: handleUserText,
  }
}
