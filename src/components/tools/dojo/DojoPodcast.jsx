import { useState } from 'react'
import { useDojoStore } from '../../../store/dojoStore'
import { useUserStore } from '../../../store/userStore'
import { useDojo } from '../../../hooks/useDojo'
import { buildPodcastPrompt } from '../../../prompts/tools/dojoPrompt'
import { parsePodcastScript } from '../../../services/podcast'
import { buildDojoPodcastMp3 } from '../../../utils/aceVoice'
import PodcastPlayer from './PodcastPlayer'
import { useToast } from '../../../components/ui/Toast'
import MonoIcon from '../../ui/MonoIcon'

const PODCAST_LANGUAGES = [
  { id: 'english', label: 'English', hosts: '{currentLangObj.hosts}', ttsLang: 'en-NG' },
  { id: 'pidgin', label: 'Pidgin', hosts: 'Michael and Sarah', ttsLang: 'en-NG' },
  { id: 'yoruba', label: 'Yoruba', hosts: 'Femi and Temitope', ttsLang: 'yo-NG' },
  { id: 'hausa', label: 'Hausa', hosts: 'Garuba and Amina', ttsLang: 'ha-NG' },
]

export default function DojoPodcast() {
  const { readySources, generateContent, generatingTab, generatedContent } = useDojo()
  const { podcastScript, setPodcastScript } = useDojoStore()
  const userLang = useUserStore((s) => s.user?.profile?.language) || 'english'
  const { toast } = useToast()

  const [podcastLang, setPodcastLang] = useState(
    PODCAST_LANGUAGES.some((l) => l.id === userLang) ? userLang : 'english'
  )
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState(null)
  const [playerReady, setPlayerReady] = useState(false)
  const [mp3Blob, setMp3Blob] = useState(null)
  const [mp3Loading, setMp3Loading] = useState(false)
  const [mp3Progress, setMp3Progress] = useState(0)

  const script = podcastScript || generatedContent['podcast']
  const segments = script ? parsePodcastScript(script) : []
  const currentLangObj = PODCAST_LANGUAGES.find((l) => l.id === podcastLang) || PODCAST_LANGUAGES[0]

  async function handleGenerateScript(targetLang = podcastLang) {
    setError(null)
    setPlayerReady(false)
    setMp3Blob(null)
    setGenerating(true)
    try {
      await generateContent('podcast', (srcs) => buildPodcastPrompt(srcs, targetLang))
      const content = useDojoStore.getState().generatedContent['podcast']
      if (content) setPodcastScript(content)
    } catch {
      setError('Failed to generate podcast script. Try again.')
      toast.error('Failed to generate podcast script. Check your connection.')
    } finally {
      setGenerating(false)
    }
  }

  async function handleDownloadMp3Direct() {
    if (!segments.length || mp3Loading) return
    if (mp3Blob) {
      triggerMp3Download(mp3Blob)
      return
    }
    setMp3Loading(true)
    setMp3Progress(0)
    try {
      const blob = await buildDojoPodcastMp3(segments, {
        language: currentLangObj.ttsLang,
        onProgress: (done, total) => setMp3Progress(Math.round((done / total) * 100)),
      })
      setMp3Blob(blob)
      triggerMp3Download(blob)
      toast.success('Podcast MP3 downloaded')
    } catch (err) {
      toast.error(err.message || 'Could not generate MP3. Try playing audio first.')
    } finally {
      setMp3Loading(false)
    }
  }

  function triggerMp3Download(blob) {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `ace-omnis-podcast-${podcastLang}.mp3`
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function handleCopyScript() {
    if (!script) return
    await navigator.clipboard.writeText(script)
    toast.success('Script copied to clipboard')
  }

  function handleDownloadScript() {
    if (!script) return
    const blob = new Blob([script], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `ace-omnis-podcast-${podcastLang}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (readySources.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3 text-center px-6">
        <div className="text-violet-600"><MonoIcon name="podcast" size={28} /></div>
        <p className="text-sm font-medium text-zinc-600">Add sources first</p>
        <p className="text-xs text-zinc-400 max-w-xs">
          Upload your content, then generate a podcast in English, Pidgin, Yoruba, or Hausa.
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-4 py-3.5 sm:px-6 border-b border-zinc-100 bg-white flex flex-wrap items-center justify-between gap-3 flex-shrink-0">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-zinc-800">Podcast</p>
          <p className="text-xs text-zinc-400 mt-0.5">
            {currentLangObj.hosts} discuss your sources in {currentLangObj.label}
          </p>
        </div>

        {/* Language Pills */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {PODCAST_LANGUAGES.map((lang) => (
            <button
              key={lang.id}
              type="button"
              onClick={() => {
                setPodcastLang(lang.id)
                setMp3Blob(null)
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                podcastLang === lang.id
                  ? 'bg-violet-600 text-white'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
              }`}
            >
              {lang.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5 flex flex-col gap-5">
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-600">
            {error}
          </div>
        )}

        {/* No script yet */}
        {!script && !generating && (
          <div className="flex flex-col items-center justify-center h-full gap-4 text-center">
            <div className="w-16 h-16 bg-violet-50 rounded-2xl flex items-center justify-center">
              <MonoIcon name="podcast" size={26} className="text-violet-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-zinc-700">
                Generate a {currentLangObj.label} podcast
              </p>
              <p className="text-xs text-zinc-400 mt-1 max-w-xs leading-relaxed">
                {currentLangObj.hosts} will have a natural conversation in {currentLangObj.label} about your {readySources.length} source{readySources.length !== 1 ? 's' : ''}, ready to listen or download as MP3.
              </p>
            </div>
            <button
              onClick={() => handleGenerateScript(podcastLang)}
              className="px-6 py-3 bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium rounded-xl transition-colors inline-flex items-center gap-2"
            >
              <MonoIcon name="sparkles" size={15} />
              Generate {currentLangObj.label} podcast
            </button>
          </div>
        )}

        {/* Generating */}
        {(generating || generatingTab === 'podcast') && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3 bg-violet-50 border border-violet-100 rounded-xl px-4 py-3 text-sm text-violet-700">
              <div className="w-4 h-4 border-2 border-violet-600 border-t-transparent rounded-full animate-spin flex-shrink-0" />
              Writing {currentLangObj.label} podcast script...
            </div>
            {generatedContent['podcast'] && (
              <div className="text-xs text-zinc-600 leading-relaxed whitespace-pre-wrap bg-white border border-zinc-100 rounded-2xl p-4 shadow-sm font-mono max-h-48 overflow-y-auto">
                {generatedContent['podcast']}
                <span className="inline-block w-1.5 h-4 bg-violet-500 ml-0.5 animate-pulse rounded-sm align-middle" />
              </div>
            )}
          </div>
        )}

        {/* Script ready */}
        {script && !generating && (
          <div className="flex flex-col gap-4 max-w-2xl mx-auto w-full">
            {/* Direct Download & Action Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={handleDownloadMp3Direct}
                disabled={mp3Loading || segments.length === 0}
                className="col-span-2 py-2.5 px-4 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
                </svg>
                {mp3Loading ? `Rendering MP3 ${mp3Progress}%` : mp3Blob ? 'Download MP3' : 'Download Podcast MP3'}
              </button>
              <button
                type="button"
                onClick={handleDownloadScript}
                className="py-2.5 px-3 bg-white border border-zinc-200 hover:border-violet-400 text-zinc-700 text-xs font-medium rounded-xl transition-colors"
              >
                Save Script (.txt)
              </button>
              <button
                type="button"
                onClick={handleCopyScript}
                className="py-2.5 px-3 bg-white border border-zinc-200 hover:border-violet-400 text-zinc-700 text-xs font-medium rounded-xl transition-colors"
              >
                Copy Script
              </button>
            </div>

            {/* Segment preview */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
                  Script ({currentLangObj.label}) — {segments.length} segments
                </p>
                <button
                  onClick={() => handleGenerateScript(podcastLang)}
                  className="text-xs text-violet-600 hover:text-violet-700 font-medium transition-colors"
                >
                  Regenerate in {currentLangObj.label}
                </button>
              </div>

              <div className="bg-white border border-zinc-100 rounded-2xl p-4 shadow-sm max-h-48 overflow-y-auto">
                {segments.map((seg, i) => (
                  <div key={i} className="flex gap-3 mb-2.5 last:mb-0">
                    <span className={`text-xs font-bold flex-shrink-0 w-16 ${seg.slot === 'host1' ? 'text-violet-600' : 'text-zinc-500'}`}>
                      {seg.displayName || seg.speaker}
                    </span>
                    <p className="text-xs text-zinc-600 leading-relaxed">{seg.text}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Player */}
            {!playerReady ? (
              <button
                onClick={() => setPlayerReady(true)}
                className="w-full py-3.5 bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium rounded-xl transition-colors flex items-center justify-center gap-3"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="5 3 19 12 5 21 5 3" />
                </svg>
                Listen in Browser
              </button>
            ) : (
              <div className="bg-white border border-zinc-100 rounded-2xl p-4 sm:p-5 shadow-sm">
                <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-4">
                  Now playing · {currentLangObj.label}
                </p>
                <PodcastPlayer segments={segments} ttsLanguage={currentLangObj.ttsLang} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
