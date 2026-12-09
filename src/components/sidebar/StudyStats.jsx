import { useState } from 'react'
import { useUserStore } from '../../store/userStore'
import { getExamCountdown, getCountdownUrgency } from '../../services/streak'
import ExamDateModal from '../ui/ExamDateModal'

function StatIcon({ name, className = '' }) {
  const paths = {
    flame: (
      <path d="M12 22c4.4 0 7-3 7-7 0-3.1-1.6-5.3-3.5-7.5-.2 2.1-1.1 3.2-2 3.8C13.4 7.8 12 4.7 9 2 9.3 6.8 5 9.5 5 15c0 4 2.8 7 7 7Z" />
    ),
    trophy: (
      <>
        <path d="M8 21h8m-4-4v4M7 4h10v5a5 5 0 0 1-10 0V4ZM7 7H4v2a4 4 0 0 0 4 4m9-6h3v2a4 4 0 0 1-4 4" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 11h18" />
      </>
    ),
  }

  return (
    <svg
      aria-hidden="true"
      className={className}
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  )
}

export default function StudyStats() {
  const user = useUserStore((s) => s.user)
  const [showModal, setShowModal] = useState(false)

  const profile = user?.profile || {}
  const streak = profile.streak || 0
  const countdown = getExamCountdown(profile.examDate)
  const urgency = getCountdownUrgency(countdown)

  const urgencyColors = {
    critical: 'text-red-400 border-red-800',
    warning: 'text-amber-400 border-amber-800',
    normal: 'text-violet-400 border-violet-800',
  }

  const urgencyBg = {
    critical: 'bg-red-950',
    warning: 'bg-amber-950',
    normal: 'bg-violet-950',
  }

  return (
    <>
      <div className="px-3 py-3 border-t border-zinc-800 flex flex-col gap-2">

        {/* Streak */}
        <div className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-zinc-800 transition-colors">
          <StatIcon name="flame" className="text-orange-400" />
          <div className="flex-1">
            <p className="text-xs text-zinc-400">Study streak</p>
            <p className="text-sm font-semibold text-white">
              {streak} {streak === 1 ? 'day' : 'days'}
            </p>
          </div>
          {streak >= 7 && (
            <span className="text-xs bg-amber-900 text-amber-400 px-2 py-0.5 rounded-lg font-medium">
              <StatIcon name="trophy" className="inline-block w-3.5 h-3.5 mr-1 align-[-2px]" />
              {streak}d
            </span>
          )}
        </div>

        {/* Exam countdown */}
        {countdown ? (
          <button
            onClick={() => setShowModal(true)}
            className={`flex items-center gap-3 px-2 py-2 rounded-xl border ${urgencyColors[urgency]} ${urgencyBg[urgency]} hover:opacity-90 transition-opacity text-left`}
          >
            <StatIcon name="calendar" />
            <div className="flex-1">
              <p className="text-xs opacity-70">
                {profile.examType || 'Exam'} countdown
              </p>
              <p className="text-sm font-bold">
                {countdown} {countdown === 1 ? 'day' : 'days'} left
              </p>
            </div>
            {urgency === 'critical' && (
              <span className="text-xs font-bold animate-pulse">!</span>
            )}
          </button>
        ) : (
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-zinc-800 transition-colors text-left"
          >
            <StatIcon name="calendar" className="text-zinc-500" />
            <div className="flex-1">
              <p className="text-xs text-zinc-400">Set exam date</p>
              <p className="text-xs text-zinc-600">Track your countdown</p>
            </div>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#71717a" strokeWidth="2" strokeLinecap="round">
              <path d="M12 5v14M5 12h14"/>
            </svg>
          </button>
        )}
      </div>

      {showModal && <ExamDateModal onClose={() => setShowModal(false)} />}
    </>
  )
}