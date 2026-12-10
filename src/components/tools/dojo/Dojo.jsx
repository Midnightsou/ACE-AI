import { useState, useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useDojoStore } from '../../../store/dojoStore'
import { useDojo } from '../../../hooks/useDojo'
import DojoChat from './DojoChat'
import DojoFlashcards from './DojoFlashcards'
import DojoGenerateTab from './DojoGenerateTab'
import DojoMindMap from './DojoMindMap'
import DojoPodcast from './DojoPodcast'
import DojoReport from './DojoReport'
import SourcePanel from './SourcePanel'
import MonoIcon from '../../ui/MonoIcon'

const TABS = [
  { id: 'chat', label: 'Chat', icon: 'chat' },
  { id: 'flashcards', label: 'Flashcards', icon: 'flashcards' },
  { id: 'mindmap', label: 'Mind Map', icon: 'mindmap' },
  { id: 'concepts', label: 'Concepts', icon: 'concepts' },
  { id: 'quiz', label: 'Quiz', icon: 'quiz' },
  { id: 'report', label: 'Report', icon: 'report' },
  { id: 'podcast', label: 'Podcast', icon: 'podcast' },
]

export default function Dojo({ onOpenMenu }) {
  const [activeTab, setActiveTab] = useState('chat')
  const [sourcesOpen, setSourcesOpen] = useState(false)
  const location = useLocation()
  const sources = useDojoStore((s) => s.sources)
  const sessionId = useDojoStore((s) => s.sessionId)
  const { loadSession, startNewSession } = useDojo()

  const readyCount = sources.filter((s) => !s.loading && !s.error && s.content).length

  useEffect(() => {
    const sid = location.state?.sessionId
    if (sid && sid !== sessionId) {
      loadSession(sid)
    }
  }, [location.state?.sessionId, sessionId, loadSession])

  function renderContent() {
    switch (activeTab) {
      case 'flashcards':
        return <DojoFlashcards />
      case 'mindmap':
        return <DojoMindMap />
      case 'concepts':
        return <DojoGenerateTab tabId="concepts" />
      case 'quiz':
        return <DojoGenerateTab tabId="quiz" />
      case 'report':
        return <DojoReport />
      case 'podcast':
        return <DojoPodcast />
      case 'chat':
      default:
        return <DojoChat />
    }
  }

  return (
    <div className="flex h-[100dvh] md:h-full flex-col bg-zinc-50">
      <div className="flex items-center gap-2 overflow-x-auto border-b border-zinc-200 bg-white px-3 sm:px-4 py-2.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          onClick={onOpenMenu}
          aria-label="Open menu"
          className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 md:hidden"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M3 12h18M3 6h18M3 18h18" />
          </svg>
        </button>

        <button
          onClick={() => setSourcesOpen(true)}
          className="min-h-10 flex-shrink-0 inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs sm:text-sm font-medium text-violet-700 lg:hidden"
        >
          <MonoIcon name="file" size={14} />
          <span>Sources{readyCount > 0 ? ` (${readyCount})` : ''}</span>
        </button>

        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-10 flex-shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs sm:text-sm transition-colors ${
              activeTab === tab.id
                ? 'bg-violet-600 text-white font-medium'
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
            }`}
          >
            <MonoIcon name={tab.icon} size={14} />
            <span>{tab.label}</span>
          </button>
        ))}

        {sessionId && (
          <button
            onClick={startNewSession}
            className="ml-auto min-h-10 flex-shrink-0 rounded-full border border-zinc-200 px-3 py-1.5 text-xs text-zinc-500 hover:bg-zinc-50"
          >
            New
          </button>
        )}
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div className="hidden w-80 flex-shrink-0 border-r border-zinc-200 bg-white lg:block">
          <SourcePanel />
        </div>
        <div className="flex-1 overflow-hidden">{renderContent()}</div>
      </div>

      {sourcesOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setSourcesOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[90vw] max-w-sm flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
              <p className="text-sm font-semibold text-zinc-800">
                Sources {readyCount > 0 ? `(${readyCount} ready)` : ''}
              </p>
              <button
                onClick={() => setSourcesOpen(false)}
                className="min-h-10 px-3 rounded-xl bg-violet-600 text-xs font-semibold text-white"
              >
                Done
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <SourcePanel />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
