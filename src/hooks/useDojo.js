import { useState, useRef, useEffect, useCallback } from 'react'
import {
  collection,
  addDoc,
  doc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore'

import { db } from '../services/firebase'
import { useDojoStore } from '../store/dojoStore'
import { useUserStore } from '../store/userStore'
import { useConversationStore } from '../store/conversationStore'

import { buildDojoChatPrompt } from '../prompts/tools/dojoPrompt'
import { buildPreferredLanguageInstruction } from '../prompts/language'
import {
  loadToolMessages,
  loadFormToolSession,
  saveDojoSession,
  loadConversations,
  invalidateConversationCache,
} from '../services/memory'

import {
  streamCompletion,
  MODELS,
} from '../services/deepseekClient'

async function saveDojoChatToFirebase({
  uid,
  sessionIdRef,
  previewTitle,
  userMessage,
  assistantMessage,
}) {
  let currentSessionId = sessionIdRef.current

  if (!currentSessionId) {
    const ref = await addDoc(
      collection(db, 'students', uid, 'conversations'),
      {
        type: 'tool',
        toolId: 'dojo',
        toolName: 'Omnis',
        icon: 'DOC',
        title: previewTitle,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    )
    currentSessionId = ref.id
    sessionIdRef.current = currentSessionId
  }

  await addDoc(
    collection(db, 'students', uid, 'conversations', currentSessionId, 'messages'),
    {
      role: 'user',
      content: userMessage.content,
      createdAt: serverTimestamp(),
    }
  )

  await addDoc(
    collection(db, 'students', uid, 'conversations', currentSessionId, 'messages'),
    {
      role: 'assistant',
      content: assistantMessage.content,
      createdAt: serverTimestamp(),
    }
  )

  await updateDoc(
    doc(db, 'students', uid, 'conversations', currentSessionId),
    {
      updatedAt: serverTimestamp(),
      title: previewTitle,
    }
  )

  invalidateConversationCache(uid)
  return currentSessionId
}

export function useDojo() {
  const {
    sources,
    messages,
    sessionId,
    addMessage,
    setMessages,
    setSessionId,
    setGeneratedContent,
    setPodcastScript,
    generatedContent,
    clearSession,
  } = useDojoStore()

  const user = useUserStore((s) => s.user)
  const setConversations = useConversationStore((s) => s.setConversations)

  const [streamingContent, setStreamingContent] = useState('')
  const [loading, setLoading] = useState(false)
  const [generatingTab, setGeneratingTab] = useState(null)

  const sessionIdRef = useRef(sessionId || null)

  useEffect(() => {
    sessionIdRef.current = sessionId
  }, [sessionId])

  const readySources = sources.filter(
    (s) => !s.loading && !s.error && s.content
  )

  async function streamFromAI(systemPrompt, userPrompt, onChunk) {
    return streamCompletion({
      model: MODELS.chat,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.5,
      maxTokens: 4096,
      onChunk: (content) => onChunk?.(content),
    })
  }

  const loadSession = useCallback(async (sid) => {
    if (!user?.uid || !sid) return

    clearSession()
    setSessionId(sid)
    sessionIdRef.current = sid

    try {
      const [msgs, savedState] = await Promise.all([
        loadToolMessages(user.uid, sid),
        loadFormToolSession(user.uid, sid),
      ])

      if (msgs?.length) setMessages(msgs)

      if (savedState?.generatedContent) {
        Object.entries(savedState.generatedContent).forEach(([key, val]) => {
          if (val) setGeneratedContent(key, val)
        })
        if (savedState.generatedContent.podcast) {
          setPodcastScript(savedState.generatedContent.podcast)
        }
      }
    } catch (err) {
      console.error('Failed to load Omnis session:', err)
    }
  }, [user?.uid, clearSession, setSessionId, setMessages, setGeneratedContent, setPodcastScript])

  async function sendMessage(text) {
    if (!text.trim() || loading || readySources.length === 0) return

    const userMessage = { role: 'user', content: text }
    addMessage(userMessage)
    setLoading(true)
    setStreamingContent('')

    const firstSource = readySources[0]?.name?.slice(0, 24) || 'Session'
    const previewTitle = `Omnis — ${firstSource}`

    try {
      const systemPrompt = `${buildDojoChatPrompt(readySources)}\n\n${buildPreferredLanguageInstruction(user?.profile?.language)}`

      const cleanHistory = [...messages].slice(-10).map((m) => ({
        role: m.role === 'user' ? 'user' : 'assistant',
        content: typeof m.content === 'string' ? m.content : String(m.content || ''),
      }))

      const fullContent = await streamCompletion({
        model: MODELS.chat,
        messages: [
          { role: 'system', content: systemPrompt },
          ...cleanHistory,
          { role: 'user', content: text },
        ],
        temperature: 0.5,
        maxTokens: 4096,
        onChunk: (chunk) => setStreamingContent(chunk),
      })

      const assistantMessage = { role: 'assistant', content: fullContent }
      addMessage(assistantMessage)
      setStreamingContent('')

      const uid = user?.uid
      if (uid) {
        saveDojoChatToFirebase({
          uid,
          sessionIdRef,
          previewTitle,
          userMessage,
          assistantMessage,
        })
          .then((savedSessionId) => {
            if (savedSessionId) {
              sessionIdRef.current = savedSessionId
              setSessionId(savedSessionId)
              loadConversations(uid).then(setConversations).catch(() => {})
            }
          })
          .catch((err) => console.error('Failed to save Omnis chat:', err))
      }
    } catch (err) {
      setStreamingContent('')
      addMessage({
        role: 'assistant',
        content: 'Something went wrong. Check your connection and try again.',
      })
      console.error('Omnis chat error:', err)
    } finally {
      setLoading(false)
      setStreamingContent('')
    }
  }

  async function generateContent(tab, promptBuilder) {
    if (readySources.length === 0) return

    setGeneratingTab(tab)
    setGeneratedContent(tab, '')

    try {
      const { system, user: userPrompt } = promptBuilder(readySources)

      const fullContent = await streamFromAI(
        system,
        userPrompt,
        (chunk) => setGeneratedContent(tab, chunk)
      )

      setGeneratedContent(tab, fullContent)

      const uid = user?.uid
      if (uid) {
        const store = useDojoStore.getState()
        const firstSource = readySources[0]?.name?.slice(0, 24) || 'Study Deck'
        saveDojoSession(
          uid,
          sessionIdRef.current,
          {
            title: `Omnis — ${firstSource}`,
            toolName: 'Omnis',
            generatedContent: store.generatedContent,
            sourceMetadata: store.getSourceMetadata(),
          }
        )
          .then((savedSessionId) => {
            if (savedSessionId) {
              sessionIdRef.current = savedSessionId
              setSessionId(savedSessionId)
              loadConversations(uid).then(setConversations).catch(() => {})
            }
          })
          .catch((err) => console.error('Failed to save Omnis content:', err))
      }
    } catch (err) {
      setGeneratedContent(tab, 'Failed to generate. Try again.')
      console.error(`Omnis generate ${tab} error:`, err)
    } finally {
      setGeneratingTab(null)
    }
  }

  function startNewSession() {
    clearSession()
    setSessionId(null)
    sessionIdRef.current = null
  }

  return {
    messages,
    streamingContent,
    loading,
    generatingTab,
    generatedContent,
    readySources,
    sendMessage,
    generateContent,
    streamFromAI,
    loadSession,
    startNewSession,
  }
}
