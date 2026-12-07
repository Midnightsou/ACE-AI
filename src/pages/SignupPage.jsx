import { useState } from 'react'
import { useNavigate, Navigate, Link } from 'react-router-dom'
import { OAuthProvider, signInWithPopup } from 'firebase/auth'
import { auth } from '../services/firebase'
import { useAuth } from '../hooks/useAuth'
import Button from '../components/ui/Button'
import Input from '../components/ui/Input'
import AuthLayout, { FieldError, ButtonSpinner, GoogleMark } from '../components/auth/AuthLayout'
import AcyMascot from '../components/AcyMascot'
import { authMessage, isSilent } from '../lib/authErrors'
import { useUserStore } from '../store/userStore'
import { useToast } from '../components/ui/Toast'
import WeakPasswordModal from '../components/auth/WeakPasswordModal'
import { isWeakPassword } from '../utils/passwordSecurity'

// Phone keyboards: no auto-capital, no autocorrect on emails
const emailProps = { inputMode: 'email', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false }
const IS_LOCALHOST =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')

export default function SignupPage() {
  const { user, signup, loginWithGoogle } = useAuth()
  const setUser = useUserStore((s) => s.setUser)
  const { toast } = useToast()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(null)
  const [done, setDone] = useState(false)
  const [weakPasswordOpen, setWeakPasswordOpen] = useState(false)
  const [pendingWeakPassword, setPendingWeakPassword] = useState(false)
  const loading = busy !== null || done
  const mismatch = confirm.length > 0 && confirm !== password

  // Already signed in (e.g. back-button after Google redirect): skip the form.
  if (user && !done) return <Navigate to="/chat" replace />
  const finish = () => {
    setDone(true)
    setTimeout(() => navigate('/chat', { replace: true }), 1100)
  }
  async function handleSignup(e) {
    e.preventDefault()
    setError('')
    if (password !== confirm) return setError('Passwords do not match.')
    if (password.length < 6) return setError('Password must be at least 6 characters.')
    if (isWeakPassword(password) && !pendingWeakPassword) {
      setWeakPasswordOpen(true)
      return
    }
    await createAccount(password)
  }

  async function createAccount(accountPassword) {
    setBusy('email')
    try {
      await signup(email.trim(), accountPassword)
      finish()
    } catch (err) {
      setError(authMessage(err.code))
    } finally {
      setBusy(null)
      setPendingWeakPassword(false)
      setWeakPasswordOpen(false)
    }
  }

  function handleKeepWeakPassword() {
    setPendingWeakPassword(true)
    setWeakPasswordOpen(false)
    createAccount(password)
  }

  async function handleUseGeneratedPassword(generatedPassword) {
    setPassword(generatedPassword)
    setConfirm(generatedPassword)
    setShow(true)
    setPendingWeakPassword(false)
    setWeakPasswordOpen(false)
    try {
      await navigator.clipboard.writeText(generatedPassword)
      toast.success('Strong password generated and copied.')
    } catch {
      toast.info('Strong password generated. Copy it before continuing.')
    }
  }

  function handleLocalDevSignup() {
    if (!IS_LOCALHOST) return
    const devEmail = email.trim() || 'dev@localhost.test'
    setUser({
      uid: `local_${devEmail.replace(/[^a-z0-9]/gi, '_')}`,
      email: devEmail,
      emailVerified: true,
      isLocalTest: true,
      profile: {
        name: devEmail.split('@')[0],
        plan: 'free',
        isPro: false,
        language: 'english',
        onboarded: false,
      },
    })
    navigate('/onboarding')
  }
  async function handleGoogle() {
    setError('')
    setBusy('google')
    try {
      await loginWithGoogle()
      finish()
    } catch (err) {
      if (!isSilent(err.code)) setError(authMessage(err.code))
    } finally {
      setBusy(null)
    }
  }

  async function handleApple() {
    setError('')
    setBusy('apple')
    try {
      const provider = new OAuthProvider('apple.com')
      provider.addScope('email')
      provider.addScope('name')
      await signInWithPopup(auth, provider)
      finish()
    } catch (err) {
      if (!isSilent(err.code)) setError(authMessage(err.code) || 'Apple sign-up failed.')
    } finally {
      setBusy(null)
    }
  }

  const linkCls = 'font-semibold text-violet-600 hover:text-violet-700 hover:underline underline-offset-4 decoration-violet-200 transition-colors'
  return (
    <AuthLayout eyebrow="Ace AI" title={done ? "You're in!" : 'Create your account'} subtitle={done ? 'Taking you to Ace...' : 'Free to start. Takes under a minute.'} mascot={<div className="hidden md:flex justify-center mb-4"><AcyMascot mood="welcome" size={120} interactive /></div>} footer={<p className="text-center text-[13.5px] text-zinc-500">Already have an account? <Link to="/login" className={linkCls}>Log in</Link></p>}>
      <div className="flex flex-col gap-4">
        <Button type="button" variant="ghost" onClick={handleGoogle} disabled={loading}>
          {busy === 'google' ? <ButtonSpinner /> : <GoogleMark />}
          Continue with Google
        </Button>
        <Button type="button" variant="ghost" onClick={handleApple} disabled={loading}>
          {busy === 'apple' ? (
            <ButtonSpinner />
          ) : (
            <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
            </svg>
          )}
          Continue with Apple
        </Button>
        <div className="flex items-center gap-3 py-0.5" aria-hidden="true">
          <div className="h-px flex-1 bg-zinc-200" />
          <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-zinc-400">or use email</span>
          <div className="h-px flex-1 bg-zinc-200" />
        </div>
        <form onSubmit={handleSignup} className="flex flex-col gap-4" noValidate>
          <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@email.com" autoComplete="email" required {...emailProps} />
          <Input label="Password" type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" autoComplete="new-password" required hidePasswordToggle />
          <Input label="Confirm password" type={show ? 'text' : 'password'} value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Type it again" autoComplete="new-password" required hidePasswordToggle />
          {mismatch && <p className="text-[12.5px] text-amber-600" role="status">Passwords don't match yet.</p>}
          <label className="flex min-h-11 items-center gap-2.5 text-[13.5px] text-zinc-500">
            <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="h-4 w-4 accent-violet-600" />
            Show passwords
          </label>
          <FieldError>{error}</FieldError>
          <Button type="submit" disabled={loading}>
            {busy === 'email' && <ButtonSpinner />}
            {busy === 'email' ? 'Creating account...' : 'Create account'}
          </Button>
          {IS_LOCALHOST && (
            <button
              type="button"
              onClick={handleLocalDevSignup}
              className="w-full rounded-xl border border-dashed border-amber-400 bg-amber-50 py-2.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100"
            >
              Localhost Dev Bypass (Skip Email Verification)
            </button>
          )}
        </form>
      </div>
      <WeakPasswordModal
        open={weakPasswordOpen}
        onKeepWeak={handleKeepWeakPassword}
        onUseGenerated={handleUseGeneratedPassword}
        onClose={() => setWeakPasswordOpen(false)}
      />
    </AuthLayout>
  )
}
