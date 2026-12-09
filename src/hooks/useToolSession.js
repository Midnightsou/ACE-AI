import { useState, useCallback, useRef } from 'react'
import LZString from 'lz-string'
import { useUserStore } from '../store/userStore'
import { useConversationStore } from '../store/conversationStore'
import { useToast } from '../components/ui/Toast'
import {
  createFormToolSession,
  updateFormToolSession,
  loadFormToolSession,
  loadConversations,
} from '../services/memory'

const LARGE_TEXT_FIELDS = ['output', 'essay', 'analysisOutput', 'liveCV', 'outline', 'liveOutput']
const DOC_FIELDS = ['cvText', 'jobDescription', 'fileContent', 'pdfText', 'extractedText']

function compress(state) {
  const result = { ...state }

  LARGE_TEXT_FIELDS.forEach((field) => {
    if (typeof result[field] === 'string' && result[field].length > 500) {
      result[field] = '__lz__' + LZString.compressToBase64(result[field])
    }
  })

  if (result.form) {
    result.form = { ...result.form }
    DOC_FIELDS.forEach((f) => {
      if (typeof result.form[f] === 'string' && result.form[f].length > 400) {
        result.form[f] = ''
      }
    })
  }

  return result
}

function decompress(state) {
  if (!state) return state
  const result = { ...state }

  LARGE_TEXT_FIELDS.forEach((field) => {
    if (typeof result[field] === 'string' && result[field].startsWith('__lz__')) {
      try {
        result[field] = LZString.decompressFromBase64(result[field].slice(6))
      } catch {
        result[field] = null
      }
    }
  })

  return result
}

export function useToolSession(toolId, toolName, icon) {
  const user = useUserStore((s) => s.user)
  const setConversations = useConversationStore((s) => s.setConversations)
  const { toast } = useToast()
  const [sessionId, setSessionId] = useState(null)
  const sessionIdRef = useRef(null)
  const creatingRef = useRef(null)
  const [restoring, setRestoring] = useState(false)

  const saveSession = useCallback(async (state, title) => {
    if (!user?.uid || user.uid.startsWith('local_dev')) return null
    try {
      const compressed = compress(state)
      let activeId = sessionIdRef.current

      if (!activeId) {
        if (!creatingRef.current) {
          creatingRef.current = createFormToolSession(user.uid, toolId, toolName, icon, title)
            .then((newId) => {
              sessionIdRef.current = newId
              setSessionId(newId)
              return newId
            })
            .finally(() => {
              creatingRef.current = null
            })
        }
        activeId = await creatingRef.current
      }

      await updateFormToolSession(user.uid, activeId, title, compressed)
      loadConversations(user.uid).then(setConversations).catch(() => {})
      return activeId
    } catch (err) {
      console.error('saveSession error:', err)
      return null
    }
  }, [user?.uid, toolId, toolName, icon, setConversations])

  const loadSession = useCallback(async (sid) => {
    if (!user?.uid || !sid) return null
    setRestoring(true)
    try {
      const raw = await loadFormToolSession(user.uid, sid)
      const state = decompress(raw)
      if (state) {
        sessionIdRef.current = sid
        setSessionId(sid)
      }
      return state
    } catch (err) {
      console.error('loadSession error:', err)
      toast.error('Failed to load session')
      return null
    } finally {
      setRestoring(false)
    }
  }, [user?.uid, toast])

  const resetSession = useCallback(() => {
    sessionIdRef.current = null
    creatingRef.current = null
    setSessionId(null)
  }, [])

  return { sessionId, restoring, saveSession, loadSession, resetSession }
}
