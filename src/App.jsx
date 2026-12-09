import { useEffect, useRef, useState } from 'react'
import { useUserStore } from './store/userStore'
import { useChatStore } from './store/chatStore'
import { useConversationStore } from './store/conversationStore'
import { useCVMakerStore, useCVAnalyserStore } from './store/cvStore'
import { useCoverLetterStore } from './store/coverLetterStore'
import { useEssayStore } from './store/essayStore'
import { useEmailStore } from './store/emailStore'
import { useCodexStore } from './store/codexStore'
import { useMathStore } from './store/mathStore'
import { useDojoStore } from './store/dojoStore'
import { useThemeStore } from './store/themeStore'
import { updateProfile } from './services/memory'
import {
  clearPendingBachsCheckout,
  verifyPendingBachsCheckout,
} from './services/bachs'
import AuthProvider from './components/AuthProvider'
import AppRouter from './router'
import LiquidAcyIntro from './components/LiquidAcyIntro'
import NetworkBanner from './components/ui/NetworkBanner'
import ToastContainer from './components/ui/ToastContainer'
import { useToast } from './components/ui/Toast'

export default function App() {
  const user = useUserStore((s) => s.user)
  const setUser = useUserStore((s) => s.setUser)
  const { toast } = useToast()
  const toastRef = useRef(toast)
  toastRef.current = toast
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme)
  const checkedBachsUidRef = useRef(new Set())
  const clearMessages = useChatStore((s) => s.clearMessages)
  const clearConversations = useConversationStore((s) => s.clearConversations)
  const resetCVMaker = useCVMakerStore((s) => s.reset)
  const resetCVAnalyser = useCVAnalyserStore((s) => s.reset)
  const resetCoverLetter = useCoverLetterStore((s) => s.reset)
  const resetEssay = useEssayStore((s) => s.reset)
  const resetEmail = useEmailStore((s) => s.reset)
  const clearCodex = useCodexStore((s) => s.clearMessages)
  const clearMath = useMathStore((s) => s.clearMessages)
  const clearDojo = useDojoStore((s) => s.clearSession)

  const [showSplash, setShowSplash] = useState(() => {
    return !sessionStorage.getItem('splashShown')
  })

  useEffect(() => {
    // Clear ALL stores when user changes — prevents data leaking between accounts
    clearMessages()
    clearConversations()
    resetCVMaker()
    resetCVAnalyser()
    resetCoverLetter()
    resetEssay()
    resetEmail()
    clearCodex()
    clearMath()
    clearDojo()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]) // key on uid specifically — fires when account switches

  useEffect(() => {
    const uid = user?.uid
    if (!uid || checkedBachsUidRef.current.has(uid)) return

    checkedBachsUidRef.current.add(uid)
    verifyPendingBachsCheckout(uid)
      .then(async (verified) => {
        if (!verified) {
          if (new URLSearchParams(window.location.search).get('billing') === 'activating') {
            toastRef.current.info('Your payment is still processing. Refresh in a moment if your plan has not updated.')
          }
          return
        }

        const plan = verified.plan === 'premium' ? 'proPlus' : verified.plan
        if (plan !== 'pro' && plan !== 'proPlus') {
          throw new Error('Bachs returned an unsupported plan')
        }

        const profileUpdates = {
          plan,
          isPro: true,
          messageCooldownUntil: null,
          planActivatedAt: new Date().toISOString(),
          ...(verified.bachsCustomerId ? { bachsCustomerId: verified.bachsCustomerId } : {}),
        }
        await updateProfile(uid, profileUpdates)

        const currentUser = useUserStore.getState().user
        if (currentUser?.uid === uid) {
          setUser({
            ...currentUser,
            profile: { ...currentUser.profile, ...profileUpdates },
          })
        }

        try {
          clearPendingBachsCheckout(verified.checkoutId)
        } catch (err) {
          console.warn('Could not clear the confirmed Bachs checkout:', err)
        }
        toastRef.current.success(plan === 'proPlus' ? 'Welcome to Ace Premium!' : 'Welcome to Ace Pro!')

        if (new URLSearchParams(window.location.search).has('billing')) {
          window.history.replaceState({}, '', `${window.location.pathname}${window.location.hash}`)
        }
      })
      .catch((err) => {
        console.error('Bachs checkout verification failed:', err)
        checkedBachsUidRef.current.delete(uid)
        toastRef.current.error('Could not confirm your Bachs payment yet. Refresh to try again.')
      })
  }, [user?.uid, setUser])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark')
  }, [resolvedTheme])

  function handleSplashComplete() {
    sessionStorage.setItem('splashShown', 'true')
    setShowSplash(false)
  }

  if (showSplash) {
    return (
      <LiquidAcyIntro
        autoDismissMs={0}
        oncePerSession
        storageKey="splashShown"
        onComplete={handleSplashComplete}
      />
    )
  }

  return (
    <>
      <NetworkBanner />
      <ToastContainer />
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </>
  )
}