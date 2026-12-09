import { createContext, useContext } from 'react'

export const ToastContext = createContext(null)

let globalShowToast = null

export function registerToastHandler(showToast) {
  globalShowToast = showToast
  return () => {
    if (globalShowToast === showToast) globalShowToast = null
  }
}

export const toast = {
  show: (options) => globalShowToast?.(options),
  success: (message, options) => globalShowToast?.({ message, type: 'success', ...options }),
  error: (message, options) =>
    globalShowToast?.({ message, type: 'error', duration: 5000, ...options }),
  info: (message, options) => globalShowToast?.({ message, type: 'info', ...options }),
  loading: (message) => globalShowToast?.({ message, type: 'loading', duration: 0 }),
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside ToastProvider')
  return context
}
