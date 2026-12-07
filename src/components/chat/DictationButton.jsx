import { useChatDictation } from '../../hooks/useChatDictation'

export default function DictationButton({ value, onChange, disabled }) {
  const { isRecording, isTranscribing, micError, toggleRecording } = useChatDictation({
    onTranscript: (spokenText) => {
      onChange(value.trim() ? `${value.trim()} ${spokenText}` : spokenText)
    },
  })

  return (
    <div className="relative flex-shrink-0">
      <button
        type="button"
        onClick={toggleRecording}
        disabled={disabled || isTranscribing}
        title={isRecording ? 'Tap to stop and transcribe' : 'Dictate in English, Pidgin, Yoruba or Hausa'}
        aria-label={isRecording ? 'Stop dictation' : 'Start dictation'}
        className={`w-8 h-8 flex items-center justify-center rounded-xl transition-colors mb-1
          ${isRecording
            ? 'bg-red-600 text-white animate-pulse'
            : 'text-zinc-400 hover:text-violet-600 hover:bg-zinc-100'}`}
      >
        {isTranscribing ? (
          <span className="text-xs" aria-hidden="true">…</span>
        ) : (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <rect x="9" y="2" width="6" height="12" rx="3" />
            <path d="M5 11a7 7 0 0014 0M12 18v4" />
          </svg>
        )}
      </button>
      {micError && (
        <p className="absolute bottom-full right-0 z-20 mb-2 w-56 rounded-lg border border-red-200 bg-white p-2 text-xs text-red-600 shadow-lg">
          {micError}
        </p>
      )}
    </div>
  )
}