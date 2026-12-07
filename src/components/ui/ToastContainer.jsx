import { useToast } from './Toast'

export default function ToastContainer() {
  const { toasts, dismiss } = useToast()

  if (!toasts.length) return null

  return (
    <>
      <div className="pointer-events-none fixed bottom-5 left-1/2 z-[100] flex w-full max-w-sm -translate-x-1/2 flex-col items-center gap-2 px-4">
        {toasts.map((toastItem) => (
          <div
            key={toastItem.id}
            className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3 shadow-lg pointer-events-auto ${
              toastItem.type === 'success'
                ? 'border-green-200 bg-green-50'
                : toastItem.type === 'error'
                  ? 'border-red-200 bg-red-50'
                  : toastItem.type === 'loading'
                    ? 'border-violet-200 bg-violet-50'
                    : 'border-blue-200 bg-blue-50'
            }`}
            style={{ animation: 'toastSlideUp 0.2s ease-out' }}
          >
            <span className="flex-shrink-0">
              {toastItem.type === 'success'
                ? '✓'
                : toastItem.type === 'error'
                  ? '!'
                  : toastItem.type === 'loading'
                    ? '•••'
                    : 'i'}
            </span>
            <p className="flex-1 text-sm font-medium text-zinc-800">{toastItem.message}</p>
            <button
              type="button"
              onClick={() => dismiss(toastItem.id)}
              aria-label="Dismiss notification"
              className="flex-shrink-0 text-zinc-400 hover:text-zinc-600"
            >
              ×
            </button>
          </div>
        ))}
      </div>
      <style>{`
        @keyframes toastSlideUp {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </>
  )
}
