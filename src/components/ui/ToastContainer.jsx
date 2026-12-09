import { useToast } from './Toast'

export default function ToastContainer() {
  const { toasts, dismiss } = useToast()

  if (!toasts.length) return null

  return (
    <>
      <div className="pointer-events-none fixed bottom-5 left-1/2 z-[100] flex w-full max-w-sm -translate-x-1/2 flex-col items-center gap-2 px-4">
        {toasts.map((toastItem) => {
          const accent =
            toastItem.type === 'success'
              ? 'border-emerald-500/40 bg-zinc-900 text-white'
              : toastItem.type === 'error'
                ? 'border-red-500/40 bg-zinc-900 text-white'
                : toastItem.type === 'loading'
                  ? 'border-violet-500/40 bg-zinc-900 text-white'
                  : 'border-sky-500/40 bg-zinc-900 text-white'

          return (
            <div
              key={toastItem.id}
              style={{
                backgroundColor: '#18181b',
                color: '#ffffff',
                animation: 'toastSlideUp 0.2s ease-out',
              }}
              className={`pointer-events-auto flex w-full items-center gap-3 rounded-2xl border px-4 py-3 shadow-2xl ${accent}`}
            >
              <span
                className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  toastItem.type === 'success'
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : toastItem.type === 'error'
                      ? 'bg-red-500/20 text-red-400'
                      : toastItem.type === 'loading'
                        ? 'bg-violet-500/20 text-violet-400'
                        : 'bg-sky-500/20 text-sky-400'
                }`}
              >
                {toastItem.type === 'success'
                  ? '✓'
                  : toastItem.type === 'error'
                    ? '!'
                    : toastItem.type === 'loading'
                      ? '•'
                      : 'i'}
              </span>
              <p className="flex-1 text-sm font-medium" style={{ color: '#ffffff' }}>
                {toastItem.message}
              </p>
              <button
                type="button"
                onClick={() => dismiss(toastItem.id)}
                aria-label="Dismiss notification"
                className="flex-shrink-0 text-zinc-400 hover:text-white"
              >
                ×
              </button>
            </div>
          )
        })}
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
