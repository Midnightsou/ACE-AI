import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useUserStore } from '../store/userStore'
import { updateProfile } from '../services/memory'
import Sidebar from '../components/sidebar/Sidebar'
import { updatePassword, EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth'
import { auth } from '../services/firebase'
import ThemeToggle from '../components/ui/ThemeToggle'
import { getUserPlan } from '../config/pricing'
import { useToast } from '../components/ui/Toast'
import GrimMascot from '../components/GrimMascot'
import MonoIcon from '../components/ui/MonoIcon'

const languages = [
  { code: 'english', label: 'English' },
  { code: 'pidgin', label: 'Pidgin' },
  { code: 'yoruba', label: 'Yoruba' },
  { code: 'hausa', label: 'Hausa' },
]

function VerifyEmailButton() {
  const { sendVerificationEmail } = useAuth()
  const { toast } = useToast()
  async function onClick() {
    try {
      await sendVerificationEmail()
      toast.success('Verification email sent')
    } catch (err) {
      toast.error(err?.message === 'Already verified' ? 'Already verified' : 'Could not send. Try again later.')
    }
  }
  return (
    <button onClick={onClick} className="shrink-0 min-h-11 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2">
      Resend
    </button>
  )
}

export default function ProfilePage() {
  const navigate = useNavigate()
  const { logout } = useAuth()
  const user = useUserStore((s) => s.user)
  const plan = getUserPlan(user?.profile)
  const setUser = useUserStore((s) => s.setUser)

  const { toast } = useToast()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [name, setName] = useState(user?.profile?.name || '')
  const [language, setLanguage] = useState(user?.profile?.language || 'english')
  const [saving, setSaving] = useState(false)
  const [languageSaving, setLanguageSaving] = useState(false)
  const [error, setError] = useState(null)
  
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordSaving, setPasswordSaving] = useState(false)
  const [passwordError, setPasswordError] = useState(null)

  async function handleSave() {
    setSaving(true)
    setError(null)
    try {
      await updateProfile(user.uid, { name, language })
      setUser({
        ...user,
        profile: { ...user.profile, name, language },
      })
      toast.success('Profile saved')
    } catch (err) {
      setError('Failed to save. Check your connection.')
      toast.error('Failed to save. Check your connection.')
      console.error(err)
    } finally {
      setSaving(false)
    }
  }

  async function handleLanguageSelect(code) {
    const previousLanguage = language
    setLanguage(code)
    setLanguageSaving(true)
    try {
      await updateProfile(user.uid, { language: code })
      setUser({ ...user, profile: { ...user.profile, language: code } })
      toast.success(`Language changed to ${languages.find((item) => item.code === code)?.label || code}`)
    } catch (err) {
      setLanguage(previousLanguage)
      toast.error('Failed to save language. Check your connection.')
      console.error(err)
    } finally {
      setLanguageSaving(false)
    }
  }

  async function handlePasswordChange() {
    setPasswordError(null)

    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match.')
      return
    }

    setPasswordSaving(true)
    try {
      const credential = EmailAuthProvider.credential(user.email, currentPassword)
      await reauthenticateWithCredential(auth.currentUser, credential)
      await updatePassword(auth.currentUser, newPassword)
      toast.success('Password updated')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      if (err.code === 'auth/wrong-password') {
        setPasswordError('Current password is incorrect.')
        toast.error('Current password is incorrect.')
      } else {
        setPasswordError('Failed to update password. Try again.')
        toast.error('Failed to update password. Try again.')
      }
    } finally {
      setPasswordSaving(false)
    }
  }

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  const initials = name
    ? name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
    : user?.email?.[0]?.toUpperCase() || 'U'
  const [nowTick, setNowTick] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  const activePlan = getUserPlan(user?.profile)
  const dailyLimit = activePlan.limits.dailyMessages
  const isUnlimited = dailyLimit === Infinity
  const isTodayReset = user?.profile?.lastMessageReset === new Date().toDateString()
  const usedMessages = isTodayReset ? Number(user?.profile?.dailyMessageCount || 0) : 0
  const remainingMessages = isUnlimited ? Infinity : Math.max(0, dailyLimit - usedMessages)
  const usagePercent = isUnlimited ? 100 : Math.min(100, Math.round((usedMessages / dailyLimit) * 100))

  function formatQuotaReset() {
    const FIVE_HOURS_MS = 5 * 60 * 60 * 1000
    const rawCooldown = user?.profile?.messageCooldownUntil
    const rawWindow = user?.profile?.messageWindowStart
    const cooldownUntil = typeof rawCooldown === 'number' ? rawCooldown : Date.parse(rawCooldown || '') || 0
    const windowStart = typeof rawWindow === 'number' ? rawWindow : Date.parse(rawWindow || '') || 0
    let targetMs = 0

    if (cooldownUntil > nowTick) {
      targetMs = cooldownUntil
    } else if (windowStart > 0 && windowStart + FIVE_HOURS_MS > nowTick) {
      targetMs = windowStart + FIVE_HOURS_MS
    } else if (activePlan.id === "free" && usedMessages > 0) {
      const storageKey = `ace_5h_window_${user?.uid || "guest"}`
      let storedEnd = Number(localStorage.getItem(storageKey) || 0)
      if (!storedEnd || storedEnd <= nowTick) {
        storedEnd = nowTick + FIVE_HOURS_MS
        localStorage.setItem(storageKey, String(storedEnd))
      }
      targetMs = storedEnd
    } else {
      const tomorrow = new Date(nowTick)
      tomorrow.setHours(24, 0, 0, 0)
      targetMs = tomorrow.getTime()
    }

    const diffMs = Math.max(0, targetMs - nowTick)
    const totalSec = Math.floor(diffMs / 1000)
    const hrs = String(Math.floor(totalSec / 3600)).padStart(2, "0")
    const mins = String(Math.floor((totalSec % 3600) / 60)).padStart(2, "0")
    const secs = String(totalSec % 60).padStart(2, "0")
    return `${hrs}:${mins}:${secs}`
  }


  return (
    <div className="flex" style={{ height: '100dvh' }}>
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex flex-col flex-1 min-w-0 bg-zinc-50">

        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-zinc-100 bg-white flex-shrink-0">
          <button
            onClick={() => setSidebarOpen(true)}
            className="text-zinc-500 hover:text-zinc-800 transition-colors md:hidden"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M3 12h18M3 6h18M3 18h18"/>
            </svg>
          </button>
          <button
            onClick={() => navigate(-1)}
            className="text-zinc-400 hover:text-zinc-700 transition-colors hidden md:block"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M19 12H5M12 19l-7-7 7-7"/>
            </svg>
          </button>
          <p className="text-base font-bold text-zinc-900">Profile</p>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          <div className="max-w-lg mx-auto px-5 py-8 flex flex-col gap-6">

            {/* Avatar + basic info */}
            <div className="flex flex-col items-center gap-4 py-6 bg-white rounded-2xl border border-zinc-100 shadow-sm">
              <div className="w-20 h-20 bg-violet-600 rounded-full flex items-center justify-center">
                <span className="text-white text-2xl font-bold">{initials}</span>
              </div>
              <div className="text-center">
                <p className="font-semibold text-zinc-900 text-lg">
                  {user?.profile?.name || 'User'}
                </p>
                <p className="text-sm text-zinc-400 mt-0.5">{user?.email}</p>
                <span className={`inline-block mt-2 text-xs px-3 py-1 rounded-full font-medium
                  ${plan.id === 'proPlus'
                    ? 'bg-amber-100 text-amber-700'
                    : plan.id === 'pro'
                      ? 'bg-violet-100 text-violet-700'
                      : 'bg-zinc-100 text-zinc-500'
                  }`}
                >
                  {plan.id === 'proPlus' ? '✦ Premium' : plan.id === 'pro' ? '⭐ Pro' : 'Free plan'}
                </span>
              </div>
            </div>

            {/* Appearance */}
            <div className="bg-white rounded-2xl border border-zinc-100 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-zinc-50">
                <p className="text-sm font-semibold text-zinc-800">Appearance</p>
                <p className="text-xs text-zinc-400 mt-0.5">Choose a light or dark theme</p>
              </div>
              <div className="px-5 py-4 flex items-center justify-between">
                <p className="text-sm text-zinc-600">Theme</p>
                <ThemeToggle />
              </div>
            </div>

            {user && user.emailVerified === false && (
              <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3">
                <GrimMascot mood="safe" size={40} title="Verify your email" />
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-semibold text-amber-900">Email not verified yet</p>
                  <p className="text-xs text-amber-700">Verify to secure your account. You can keep using Ace.</p>
                </div>
                <VerifyEmailButton />
              </div>
            )}

            {/* Edit profile */}
            <div className="bg-white rounded-2xl border border-zinc-100 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-zinc-50">
                <p className="text-sm font-semibold text-zinc-800">Edit profile</p>
              </div>
              <div className="p-5 flex flex-col gap-4">

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-medium text-zinc-500">Display name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="w-full px-4 py-3 border border-zinc-200 rounded-xl text-sm outline-none focus:border-violet-500 transition-colors"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-medium text-zinc-500">Email</label>
                  <input
                    type="email"
                    value={user?.email || ''}
                    disabled
                    className="w-full px-4 py-3 border border-zinc-100 rounded-xl text-sm text-zinc-400 bg-zinc-50 cursor-not-allowed"
                  />
                </div>

                {error && (
                  <p className="text-sm text-red-500 bg-red-50 px-4 py-3 rounded-xl">{error}</p>
                )}

                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="w-full py-3 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-sm font-medium rounded-xl transition-colors flex items-center justify-center gap-2"
                >
                  {saving ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Save changes'
                  )}
                </button>
              </div>
            </div>

            {/* Plan info */}
            <div className={`rounded-2xl border shadow-sm overflow-hidden
              ${plan.id === 'proPlus'
                ? 'bg-amber-50 border-amber-200'
                : plan.id === 'pro'
                  ? 'bg-violet-50 border-violet-200'
                  : 'bg-white border-zinc-100'
              }`}
            >
              <div className="px-5 py-4 border-b border-zinc-50">
                <p className="text-sm font-semibold text-zinc-800">Plan info</p>
              </div>
              <div className="p-5 flex flex-col gap-3">
                <div className={`rounded-xl border px-4 py-3
                  ${plan.id === 'proPlus'
                    ? 'bg-amber-100/70 border-amber-200'
                    : plan.id === 'pro'
                      ? 'bg-violet-100/70 border-violet-200'
                      : 'bg-zinc-50 border-zinc-100'
                  }`}
                >
                  <p className="text-sm font-medium text-zinc-800">
                    {plan.id === 'proPlus'
                      ? 'Premium — Unlimited everything'
                      : plan.id === 'pro'
                        ? 'Pro — 200 messages/day'
                        : 'Free — 20 messages, then a 5-hour cooldown'
                    }
                  </p>
                </div>
                <button
                  onClick={() => navigate('/pricing')}
                  className={`w-full py-3 text-white text-sm font-medium rounded-xl transition-colors
                    ${plan.id === 'proPlus'
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'bg-violet-600 hover:bg-violet-700'
                    }`}
                >
                  {plan.id === 'free' ? 'Upgrade to Pro' : 'Manage plan'}
                </button>
              </div>
            </div>

            {/* Change password */}
            <div className="bg-white rounded-2xl border border-zinc-100 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-zinc-50">
                <p className="text-sm font-semibold text-zinc-800">Change password</p>
              </div>
              <div className="p-5 flex flex-col gap-3">
                {[
                  { label: 'Current password', value: currentPassword, set: setCurrentPassword },
                  { label: 'New password', value: newPassword, set: setNewPassword },
                  { label: 'Confirm new password', value: confirmPassword, set: setConfirmPassword },
                ].map(({ label, value, set }) => (
                  <div key={label} className="flex flex-col gap-1.5">
                    <label className="text-xs font-medium text-zinc-500">{label}</label>
                    <input
                      type="password"
                      value={value}
                      onChange={(e) => set(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-4 py-3 border border-zinc-200 rounded-xl text-sm outline-none focus:border-violet-500 transition-colors"
                    />
                  </div>
                ))}

                {passwordError && (
                  <p className="text-sm text-red-500 bg-red-50 px-4 py-3 rounded-xl">{passwordError}</p>
                )}

                <button
                  onClick={handlePasswordChange}
                  disabled={passwordSaving || !currentPassword || !newPassword || !confirmPassword}
                  className="w-full py-3 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 text-white text-sm font-medium rounded-xl transition-colors flex items-center justify-center gap-2"
                >
                  {passwordSaving ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Updating...
                    </>
                  ) : (
                    'Update password'
                  )}
                </button>
              </div>
            </div>

            {/* Language preference */}
            <div className="bg-white rounded-2xl border border-zinc-100 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-zinc-50">
                <p className="text-sm font-semibold text-zinc-800">Language preference</p>
                <p className="text-xs text-zinc-400 mt-0.5">Ace will communicate in your chosen language</p>
              </div>
              <div className="p-5 flex flex-col gap-2">
                {languages.map((lang) => (
                  <button
                    key={lang.code}
                    onClick={() => handleLanguageSelect(lang.code)}
                    disabled={languageSaving}
                    className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-sm transition-all text-left
                      ${language === lang.code
                        ? 'border-violet-400 bg-violet-50 text-violet-700'
                        : 'border-zinc-200 text-zinc-600 hover:border-violet-300'
                      }`}
                  >
                    <span className="font-medium">{lang.label}</span>
                    {language === lang.code && (
                      <span className="ml-auto text-xs text-violet-500 font-medium">Active</span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Usage Quota Bar */}
            <div className="bg-white rounded-2xl border border-zinc-100 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-zinc-50 flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-zinc-800">Message Usage</p>
                  <p className="text-xs text-zinc-400 mt-0.5">{activePlan.name} ({activePlan.tierLabel}) allowance</p>
                </div>
                <span className="text-xs font-mono font-semibold tabular-nums text-violet-600 bg-violet-50 px-2.5 py-1 rounded-full">
                  {isUnlimited ? "No reset needed" : `Resets in ${formatQuotaReset()}`}
                </span>
              </div>

              <div className="p-5 flex flex-col gap-3">
                <div className="flex items-baseline justify-between">
                  <p className="text-lg font-bold text-zinc-800">
                    {isUnlimited ? (
                      "Unlimited messages"
                    ) : (
                      <>
                        {usedMessages} <span className="text-sm font-medium text-zinc-400">/ {dailyLimit} messages</span>
                      </>
                    )}
                  </p>
                  {!isUnlimited && (
                    <span className="text-xs font-semibold text-violet-600">
                      {remainingMessages} left
                    </span>
                  )}
                </div>

                {/* Progress Bar */}
                <div className="w-full h-2.5 bg-zinc-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isUnlimited
                        ? "bg-amber-500"
                        : usagePercent >= 100
                          ? "bg-red-500"
                          : usagePercent >= 75
                            ? "bg-amber-500"
                            : "bg-violet-600"
                    }`}
                    style={{ width: `${usagePercent}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>
                    {activePlan.id === "free"
                      ? "20 messages per 5-hour window"
                      : activePlan.id === "pro"
                        ? "200 messages per day"
                        : "Unlimited messages & priority speed"}
                  </span>
                  {activePlan.id === "free" && (
                    <button
                      type="button"
                      onClick={() => navigate("/pricing")}
                      className="text-violet-600 font-semibold hover:underline"
                    >
                      Upgrade
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Account stats */}
            <div className="bg-white rounded-2xl border border-zinc-100 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-zinc-50">
                <p className="text-sm font-semibold text-zinc-800">Account</p>
              </div>
              <div className="divide-y divide-zinc-50">
                {[
                  { label: 'Member since', value: user?.profile?.createdAt ? new Date(user.profile.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Unknown' },
                  { label: 'Plan', value: user?.profile?.plan === 'proPlus' ? 'Premium' : user?.profile?.isPro ? 'Pro' : 'Free' },
                  { label: 'User ID', value: user?.uid?.slice(0, 12) + '...' },
                ].map(({ label, value }) => (
                  <div key={label} className="flex items-center justify-between px-5 py-3.5">
                    <span className="text-sm text-zinc-500">{label}</span>
                    <span className="text-sm font-medium text-zinc-800">{value}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Danger zone */}
            <div className="bg-white rounded-2xl border border-zinc-100 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-zinc-50">
                <p className="text-sm font-semibold text-zinc-800">Account actions</p>
              </div>
              <div className="p-5 flex flex-col gap-3">
                <button
                  onClick={() => {
                    try {
                      localStorage.removeItem('ace_tour_done')
                    } catch (err) {
                      console.warn('Unable to reset onboarding tour:', err)
                    }
                    navigate('/onboarding')
                  }}
                  className="w-full py-3 border border-zinc-200 hover:border-violet-300 hover:bg-violet-50 text-zinc-700 text-sm font-medium rounded-xl transition-colors flex items-center justify-center gap-2"
                >
                  Replay tour
                </button>
                <button
                  onClick={handleLogout}
                  className="w-full py-3 border border-red-200 hover:bg-red-50 text-red-500 text-sm font-medium rounded-xl transition-colors flex items-center justify-center gap-2"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/>
                  </svg>
                  Log out
                </button>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  )
}