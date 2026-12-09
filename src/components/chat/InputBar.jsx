import { useState, useRef, useEffect, useId } from 'react'
import { useNavigate } from 'react-router-dom'
import FileUpload from '../ui/FileUpload'
import MonoIcon from '../ui/MonoIcon'
import ChatInputActions from './ChatInputActions'
import { useAutoResize } from '../../hooks/useAutoResize'
import { useChatStore } from '../../store/chatStore'
import { useUserStore } from '../../store/userStore'
import { AI_MODELS, canUseModel, getModelById } from '../../config/models.js'

export default function InputBar({ onSend, onFileExtracted, onVoiceClick, disabled }) {
  const [text, setText] = useState('')
  const [modelMenuOpen, setModelMenuOpen] = useState(false)
  const textareaRef = useRef(null)
  const menuRef = useRef(null)
  const menuId = useId()
  const navigate = useNavigate()
  useAutoResize(textareaRef, text)

  const selectedModelId = useChatStore((state) => state.selectedModelId)
  const setSelectedModelId = useChatStore((state) => state.setSelectedModelId)
  const user = useUserStore((state) => state.user)
  const activeModel = getModelById(selectedModelId)
  const isTouchDevice =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(pointer: coarse)').matches

  useEffect(() => {
    if (!modelMenuOpen) return undefined

    function handleOutsideClick(event) {
      if (!menuRef.current?.contains(event.target)) setModelMenuOpen(false)
    }

    window.addEventListener('mousedown', handleOutsideClick)
    window.addEventListener('touchstart', handleOutsideClick)
    return () => {
      window.removeEventListener('mousedown', handleOutsideClick)
      window.removeEventListener('touchstart', handleOutsideClick)
    }
  }, [modelMenuOpen])

  function handleSend() {
    if (!text.trim() || disabled) return
    onSend(text.trim())
    setText('')
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      setModelMenuOpen(false)
      return
    }
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    if (isTouchDevice || event.shiftKey) return

    event.preventDefault()
    handleSend()
  }

  function handleModelSelect(model) {
    setModelMenuOpen(false)
    if (!canUseModel(model, user?.profile)) {
      navigate('/pricing')
      return
    }
    setSelectedModelId(model.id)
  }

  return (
    <div className="border-t border-zinc-100 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900 md:p-4">
      <div className="relative rounded-2xl border border-zinc-200 bg-zinc-50 px-3 py-2 transition-colors focus-within:border-violet-400 dark:border-zinc-700 dark:bg-zinc-800/80">
        <div className="flex items-end gap-2">
          <FileUpload onExtracted={onFileExtracted} disabled={disabled} />
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask Ace anything..."
            disabled={disabled}
            rows={1}
            className="max-h-48 flex-1 resize-none bg-transparent py-2 text-base text-zinc-800 outline-none placeholder:text-zinc-400 disabled:opacity-50 dark:text-zinc-100 md:text-sm"
            style={{ scrollbarWidth: 'none', overflowY: 'hidden' }}
          />
        </div>

        <div className="mt-1 flex items-center justify-between border-t border-zinc-200/60 pt-1 dark:border-zinc-700/60">
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setModelMenuOpen((open) => !open)}
              disabled={disabled}
              aria-haspopup="true"
              aria-expanded={modelMenuOpen}
              aria-controls={menuId}
              className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-200/70 disabled:cursor-not-allowed disabled:opacity-60 dark:text-zinc-200 dark:hover:bg-zinc-700/70"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-violet-500" aria-hidden="true" />
              <span>{activeModel.label}</span>
              <span className="text-[11px] text-zinc-400">{activeModel.subtitle}</span>
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                aria-hidden="true"
                className={`text-zinc-400 transition-transform ${modelMenuOpen ? 'rotate-180' : ''}`}
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>

            {modelMenuOpen && (
              <div
                id={menuId}
                className="absolute bottom-full left-0 z-50 mb-2 max-h-[min(70vh,28rem)] w-72 overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
              >
                <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Choose model
                </p>
                {AI_MODELS.map((model) => {
                  const unlocked = canUseModel(model, user?.profile)
                  const selected = model.id === activeModel.id

                  return (
                    <button
                      key={model.id}
                      type="button"
                      onClick={() => handleModelSelect(model)}
                      disabled={disabled}
                      aria-pressed={selected}
                      className={`flex w-full items-start justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed ${
                        selected
                          ? 'bg-violet-500/10 text-violet-600 dark:text-violet-300'
                          : 'text-zinc-800 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold">{model.label}</span>
                          <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                            {model.subtitle}
                          </span>
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-zinc-400">
                          {model.description}
                        </span>
                      </span>
                      <span className="mt-0.5 shrink-0 text-xs">
                        {selected ? '✓' : !unlocked ? <span className="inline-flex items-center gap-1">{model.badge} <MonoIcon name="lock" size={11} /></span> : ''}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <ChatInputActions
              value={text}
              onChange={setText}
              disabled={disabled}
              onVoiceClick={onVoiceClick}
            />
            <button
              type="button"
              onClick={handleSend}
              disabled={disabled || !text.trim()}
              aria-label="Send message"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-600 transition-colors hover:bg-violet-700 disabled:opacity-40"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="white"
                strokeWidth="2.5"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M22 2L11 13" />
                <path d="M22 2L15 22 11 13 2 9l20-7z" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      <p className="mt-1.5 hidden text-center text-xs text-zinc-400 md:block">
        Enter to send · Shift+Enter for new line
      </p>
    </div>
  )
}
