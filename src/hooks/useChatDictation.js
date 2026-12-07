import { useCallback, useEffect, useRef, useState } from 'react'

export function useChatDictation({ onTranscript }) {
  const [isRecording, setIsRecording] = useState(false)
  const [isTranscribing, setIsTranscribing] = useState(false)
  const [micError, setMicError] = useState('')

  const mediaRecRef = useRef(null)
  const streamRef = useRef(null)
  const mountedRef = useRef(true)

  const cleanup = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    mediaRecRef.current = null
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (mediaRecRef.current?.state !== 'inactive') {
        try { mediaRecRef.current.stop() } catch { /* recorder may already be stopped */ }
      }
      cleanup()
    }
  }, [cleanup])

  const stopRecording = useCallback(() => {
    if (mediaRecRef.current?.state && mediaRecRef.current.state !== 'inactive') {
      try { mediaRecRef.current.stop() } catch { /* recorder may already be stopped */ }
    }
    if (mountedRef.current) setIsRecording(false)
  }, [])

  const toggleRecording = useCallback(async () => {
    setMicError('')

    if (isRecording) {
      stopRecording()
      return
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicError('Audio recording is not supported in this browser.')
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }

      streamRef.current = stream
      const chunks = []
      const recorder = new MediaRecorder(stream)
      mediaRecRef.current = recorder

      recorder.ondataavailable = (event) => {
        if (event.data?.size > 0) chunks.push(event.data)
      }

      recorder.onstop = async () => {
        cleanup()
        if (!mountedRef.current) return

        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
        if (blob.size < 1200) {
          setIsRecording(false)
          return
        }

        setIsRecording(false)
        setIsTranscribing(true)
        try {
          const form = new FormData()
          form.append('audio', blob, 'dictation.webm')
          const response = await fetch('/api/stt', { method: 'POST', body: form })
          if (response.status === 404) {
            throw new Error('Dictation requires the deployed app or npx vercel dev locally.')
          }

          const raw = await response.text()
          let data = {}
          try { data = raw ? JSON.parse(raw) : {} } catch { data = {} }
          if (!response.ok) throw new Error(data.error || `Dictation failed (${response.status})`)
          if (data.text) onTranscript?.(data.text)
        } catch (err) {
          if (mountedRef.current) {
            setMicError(err.message || 'Could not transcribe voice note.')
          }
        } finally {
          if (mountedRef.current) setIsTranscribing(false)
        }
      }

      recorder.start()
      setIsRecording(true)
    } catch (err) {
      cleanup()
      setMicError(
        err.name === 'NotAllowedError'
          ? 'Mic blocked - click the lock icon in your address bar to allow microphone access.'
          : err.name === 'NotFoundError'
            ? 'No microphone was found.'
            : 'Could not access microphone.'
      )
    }
  }, [cleanup, isRecording, onTranscript, stopRecording])

  return { isRecording, isTranscribing, micError, toggleRecording, stopRecording }
}
