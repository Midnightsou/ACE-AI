import { useState, useCallback, useRef, useEffect } from 'react'
import { ToastContext, registerToastHandler, useToast } from '../../store/toastStore'

const ICONS = {
  success: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2.5" strokeLinecap="round">
      <polyline points="20 6 9 17 4 12"/>
    </svg>
  ),
  error: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#dc2626" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="10"/>
      <line x1="15" y1="9" x2="9" y2="15"/>
      <line x1="9" y1="9" x2="15" y2="15"/>
    </svg>
  ),
  info: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="10"/>
      <line x1="12" y1="16" x2="12" y2="12"/>
      <line x1="12" y1="8" x2="12.01" y2="8"/>
    </svg>
  ),
  loading: (
    <div className="w-4 h-4 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
  ),
}

const BG = {
  success: 'bg-green-50 border-green-200',
  error: 'bg-red-50 border-red-200',
  info: 'bg-blue-50 border-blue-200',
  loading: 'bg-violet-50 border-violet-200',
}

const TEXT = {
  success: 'text-green-800',
  error: 'text-red-800',
  info: 'text-blue-800',
  loading: 'text-violet-800',
}

export { useToast }

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const timerRef = useRef({})

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
    clearTimeout(timerRef.current[id])
    delete timerRef.current[id]
  }, [])

  const showToast = useCallback(({ message, type = 'info', duration = 3500 }) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    setToasts((prev) => [...prev.slice(-4), { id, message, type }])
    if (duration > 0) {
      timerRef.current[id] = setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id))
        delete timerRef.current[id]
      }, duration)
    }
    return id
  }, [])

  useEffect(() => {
    const unregister = registerToastHandler(showToast)
    return () => {
      unregister()
      Object.values(timerRef.current).forEach(clearTimeout)
      timerRef.current = {}
    }
  }, [showToast])

  const toastApi = {
    show: showToast,
    success: (message, opts) => showToast({ message, type: 'success', ...opts }),
    error: (message, opts) => showToast({ message, type: 'error', duration: 5000, ...opts }),
    info: (message, opts) => showToast({ message, type: 'info', ...opts }),
    loading: (message) => showToast({ message, type: 'loading', duration: 0 }),
  }

  return (
    <ToastContext.Provider value={{ toast: toastApi, dismiss, toasts }}>
      {children}
    </ToastContext.Provider>
  )
}