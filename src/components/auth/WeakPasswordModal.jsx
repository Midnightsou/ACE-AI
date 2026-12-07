import { useState } from 'react'
import AcyMascot from '../AcyMascot'
import Button from '../ui/Button'
import { generateSecurePassword } from '../../utils/passwordSecurity'

export default function WeakPasswordModal({
  open,
  onKeepWeak,
  onUseGenerated,
  onClose,
}) {
  const [step, setStep] = useState('confirm_weak')


  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="weak-password-title"
    >
      <div className="flex w-full max-w-sm flex-col items-center rounded-3xl border border-zinc-200 bg-white p-6 text-center shadow-2xl">
        <AcyMascot mood="thinking" size={104} interactive={false} />

        {step === 'confirm_weak' ? (
          <>
            <span className="mb-2 mt-3 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-800">
              Weak password
            </span>
            <h3 id="weak-password-title" className="text-lg font-bold text-zinc-900">
              Your password is weak
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
              It is easy to guess. Are you sure you want to use this password?
            </p>
            <div className="mt-5 flex w-full gap-3">
              <Button type="button" variant="ghost" onClick={() => setStep('offer_generate')} className="flex-1">
                No
              </Button>
              <Button type="button" onClick={onKeepWeak} className="flex-1">
                Yes, use it
              </Button>
            </div>
          </>
        ) : (
          <>
            <span className="mb-2 mt-3 rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-violet-700">
              Acy security tip
            </span>
            <h3 id="weak-password-title" className="text-lg font-bold text-zinc-900">
              Generate a 12-character password?
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
              Should I create a strong 12-character password with uppercase, lowercase, numbers, and symbols?
            </p>
            <div className="mt-5 flex w-full gap-3">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setStep('confirm_weak')
                  onClose()
                }}
                className="flex-1"
              >
                No, I’ll type one
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setStep('confirm_weak')
                  onUseGenerated(generateSecurePassword(12))
                }}
                className="flex-1"
              >
                Yes, generate
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
