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
  const [status, setStatus] = useState('idle') // idle | listening | thinking | speaking
  const [interim, setInterim] = useState('')
  const [transcript, setTranscript] = useState('')
  const [reply, setReply] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [voices, setVoices] = useState([])
  const [settings, setSettingsState] = useState(loadVoiceSettings)

  const settingsRef = useRef(settings)
  const activeRef = useRef(false)
  const recRef = useRef(null)
  const abortRef = useRef(null)
  const streamDoneRef = useRef(true)
  const speakerRef = useRef(null)
  const listenRef = useRef(() => {})
  const listenRestartTimerRef = useRef(null)
  const listeningUiTimerRef = useRef(null)
  const suppressRestartRef = useRef(false)
  const fallbackNoticeShownRef = useRef(false)
  const retryCountRef = useRef(0)
  const networkRetryCountRef = useRef(0)

  const clearRecognitionTimers = useCallback(() => {
    window.clearTimeout(listenRestartTimerRef.current)
    window.clearTimeout(listeningUiTimerRef.current)
    listenRestartTimerRef.current = null
    listeningUiTimerRef.current = null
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
        if (activeRef.current && streamDoneRef.current) listenRef.current()
      },
    })
    return () => speakerRef.current?.stop()
  }, [])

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
    setStatus('thinking')
    setInterim('')
    setTranscript(text)
    setReply('')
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
          { role: 'user', content: text },
        ],
        temperature: 0.6,
        maxTokens: 400,
        signal: abortRef.current.signal,
        onChunk: (content) => {
          setReply(content)
          const { sentences, consumed } = takeSpeakable(content.slice(spokenLen))
          sentences.forEach((s) => speaker.speak(s))
          spokenLen += consumed
        },
      })

      const rest = full.slice(spokenLen)
      if (rest.trim()) speaker.speak(rest)

      chat.addMessage({ role: 'user', content: text })
      chat.addMessage({ role: 'assistant', content: full })
      persist(text, full)

      streamDoneRef.current = true
      if (!speaker.isBusy() && activeRef.current) listenRef.current()
    } catch (err) {
      streamDoneRef.current = true
      if (err.name === 'AbortError') return
      setError('Could not reach Ace. Check your connection.')
      if (activeRef.current) scheduleListen(1200)
    }
  }, [user, persist, scheduleListen])

  const listen = useCallback(() => {
    if (!activeRef.current || !sttSupported) return
    window.clearTimeout(listenRestartTimerRef.current)
    listenRestartTimerRef.current = null
    setError('')
    setInterim('')

    let rec
    rec = createRecognizer({
      lang: settingsRef.current.sttLang || defaultSttLang(user?.profile?.language),
      onStart: () => {
        window.clearTimeout(listeningUiTimerRef.current)
        listeningUiTimerRef.current = window.setTimeout(() => {
          listeningUiTimerRef.current = null
          if (activeRef.current) setStatus('listening')
        }, 220)
      },
      onInterim: (value) => {
        setInterim(value)
        if (value) {
          retryCountRef.current = 0
          networkRetryCountRef.current = 0
          window.clearTimeout(listeningUiTimerRef.current)
          listeningUiTimerRef.current = null
          setStatus('listening')
        }
      },
      onError: (code) => {
        window.clearTimeout(listeningUiTimerRef.current)
        listeningUiTimerRef.current = null
        if (!activeRef.current || (code === 'aborted' && suppressRestartRef.current)) return

        if (code === 'not-allowed' || code === 'service-not-allowed') {
          clearRecognitionTimers()
          setError('Microphone blocked. Allow mic access in your browser settings.')
          activeRef.current = false
          setStatus('idle')
        } else if (code === 'language-not-supported') {
          setError('That language is not supported by your browser. Try English (Nigeria).')
          activeRef.current = false
          setStatus('idle')
        } else if (code === 'network') {
          networkRetryCountRef.current += 1
          if (networkRetryCountRef.current >= 2) {
            clearRecognitionTimers()
            setError('Browser speech recognition is blocked in Brave. Switch to Chrome or use text/mic recording.')
            activeRef.current = false
            setStatus('idle')
          } else {
            setError('Voice connection interrupted. Reconnecting…')
          }
        }
      },
      onEnd: (finalText) => {
        window.clearTimeout(listeningUiTimerRef.current)
        listeningUiTimerRef.current = null
        if (recRef.current === rec) recRef.current = null
        if (suppressRestartRef.current) {
          suppressRestartRef.current = false
          return
        }
        if (!activeRef.current) return
        if (finalText) handleUserText(finalText)
        else {
          const delay = Math.min(600 * (2 ** retryCountRef.current), 4800)
          retryCountRef.current += 1
          scheduleListen(delay)
        }
      },
    })
    recRef.current = rec
    try {
      rec.start()
    } catch {
      scheduleListen(450)
    }
  }, [clearRecognitionTimers, handleUserText, scheduleListen, user?.profile?.language])

  useEffect(() => {
    listenRef.current = listen
  }, [listen])

  const start = useCallback(() => {
    if (!sttSupported) {
      setError('Voice input is not supported in this browser. Use Chrome, Edge or Safari.')
      return
    }
    clearRecognitionTimers()
    suppressRestartRef.current = false
    fallbackNoticeShownRef.current = false
    retryCountRef.current = 0
    networkRetryCountRef.current = 0
    setNotice('')
    activeRef.current = true
    listen()
  }, [clearRecognitionTimers, listen])

  // Tap the orb: cut Ace off and talk
  const interrupt = useCallback(() => {
    clearRecognitionTimers()
    abortRef.current?.abort()
    speakerRef.current?.stop()
    streamDoneRef.current = true
    if (recRef.current) {
      suppressRestartRef.current = true
      recRef.current.abort()
    }
    activeRef.current = true
    scheduleListen(450)
  }, [clearRecognitionTimers, scheduleListen])

  const end = useCallback(() => {
    clearRecognitionTimers()
    activeRef.current = false
    abortRef.current?.abort()
    speakerRef.current?.stop()
    suppressRestartRef.current = true
    recRef.current?.abort()
    recRef.current = null
    setStatus('idle')
  }, [clearRecognitionTimers])

  const previewVoice = useCallback((text) => {
    speakerRef.current?.stop()
    speakerRef.current?.speak(text)
  }, [])

  useEffect(() => end, [end])

  return {
    status, interim, transcript, reply, error, notice, voices, settings, sttLang,
    start, end, interrupt, updateSettings, previewVoice,
  }
}