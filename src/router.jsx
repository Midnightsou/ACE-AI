import {
  lazy,
  Suspense,
} from 'react'

import {
  Routes,
  Route,
  Navigate,
  useParams,
} from 'react-router-dom'

import { useUserStore } from './store/userStore'

import { tourDone } from './components/onboarding/tour'
import SplashLoader from './components/SplashLoader'
import ErrorBoundary, { ToolSkeleton } from './components/ui/ErrorBoundary'
import NotFoundPage from './pages/NotFoundPage'

import LoginPage from './pages/LoginPage'
import SignupPage from './pages/SignupPage'

const ChatPage =
  lazy(() =>
    import('./pages/ChatPage')
  )

const ToolsPage =
  lazy(() =>
    import('./pages/ToolsPage')
  )

const ProfilePage =
  lazy(() =>
    import('./pages/ProfilePage')
  )

const PricingPage =
  lazy(() =>
    import('./pages/PricingPage')
  )

const OnboardingFlow =
  lazy(() =>
    import(
      './components/onboarding/OnboardingFlow'
    )
  )

const LandingPage =
  lazy(() =>
    import('./pages/LandingPage')
  )

const ToolPage =
  lazy(() =>
    import('./pages/ToolPage')
  )

const SharedConversationPage =
  lazy(() =>
    import(
      './pages/SharedConversationPage'
    )
  )

function Spinner() {
  return <SplashLoader />
}

function ProtectedRoute({ children }) {
  const user = useUserStore((s) => s.user)
  const loading = useUserStore((s) => s.loading)

  if (loading) {
    return <Spinner />
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (!tourDone() && window.location.pathname === '/chat') {
    return <Navigate to="/onboarding" replace />
  }

  return children
}

function IsolatedToolRoute() {
  const { toolId } = useParams()
  return (
    <ErrorBoundary key={toolId} toolName={toolId ? `${toolId.toUpperCase()} Tool` : 'Tool'}>
      <Suspense fallback={<ToolSkeleton />}>
        <ToolPage />
      </Suspense>
    </ErrorBoundary>
  )
}

export default function AppRouter() {
  return (
    <Suspense
      fallback={<Spinner />}
    >
      <Routes>

        <Route
          path="/"
          element={
            <ErrorBoundary toolName="Landing Page">
              <LandingPage />
            </ErrorBoundary>
          }
        />

        <Route
          path="/login"
          element={
            <ErrorBoundary toolName="Login">
              <LoginPage />
            </ErrorBoundary>
          }
        />

        <Route
          path="/signup"
          element={
            <ErrorBoundary toolName="Signup">
              <SignupPage />
            </ErrorBoundary>
          }
        />

        <Route
          path="/onboarding"
          element={
            <ProtectedRoute>
              <ErrorBoundary toolName="Onboarding">
                <Suspense fallback={<ToolSkeleton />}>
                  <OnboardingFlow />
                </Suspense>
              </ErrorBoundary>
            </ProtectedRoute>
          }
        />

        <Route
          path="/chat"
          element={
            <ProtectedRoute>
              <ErrorBoundary toolName="Ace Chat">
                <Suspense fallback={<ToolSkeleton />}>
                  <ChatPage />
                </Suspense>
              </ErrorBoundary>
            </ProtectedRoute>
          }
        />

        <Route
          path="/tools"
          element={
            <ProtectedRoute>
              <ErrorBoundary toolName="Tools Directory">
                <Suspense fallback={<ToolSkeleton />}>
                  <ToolsPage />
                </Suspense>
              </ErrorBoundary>
            </ProtectedRoute>
          }
        />

        <Route
          path="/tool/:toolId"
          element={
            <ProtectedRoute>
              <IsolatedToolRoute />
            </ProtectedRoute>
          }
        />

        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ErrorBoundary toolName="Profile">
                <Suspense fallback={<ToolSkeleton />}>
                  <ProfilePage />
                </Suspense>
              </ErrorBoundary>
            </ProtectedRoute>
          }
        />

        <Route
          path="/pricing"
          element={
            <ProtectedRoute>
              <ErrorBoundary toolName="Pricing">
                <Suspense fallback={<ToolSkeleton />}>
                  <PricingPage />
                </Suspense>
              </ErrorBoundary>
            </ProtectedRoute>
          }
        />

        <Route
          path="/share/:shareId"
          element={
            <ErrorBoundary toolName="Shared Chat">
              <Suspense fallback={<ToolSkeleton />}>
                <SharedConversationPage />
              </Suspense>
            </ErrorBoundary>
          }
        />

        <Route path="*" element={<NotFoundPage />} />

      </Routes>
    </Suspense>
  )
}