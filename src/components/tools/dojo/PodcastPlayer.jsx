import { useState, useEffect, useRef } from 'react'
import { getAvailableVoices, pickVoices } from '../../../services/podcast'
import { buildDojoPodcastMp3, createAceSpeaker, getNeuralVoiceForSegment } from '../../../utils/aceVoice'

export default function PodcastPlayer({ segments, ttsLanguage = 'en-NG' }) {
  const [voices, setVoices] = useState({ alex: null, sam: null })
  const [currentIndex, setCurrentIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [mp3Blob, setMp3Blob] = useState(null)
  const [mp3Loading, setMp3Loading] = useState(false)
  const [mp3Progress, setMp3Progress] = useState(0)
  const [actionMessage, setActionMessage] = useState('')
  const playingRef = useRef(false)
  const playbackIdRef = useRef(0)
  const voicesRef = useRef(voices)
  const speakerRef = useRef(null)

  useEffect(() => {
    voicesRef.current = voices
  }, [voices])

  useEffect(() => {
    speakerRef.current = createAceSpeaker({
      getSettings: () => ({ presetId: 'natural', rate: 1 }),
      getLanguage: () => ttsLanguage,
      onFallbackNotice: setNotice,
      onCloudSuccess: () => setNotice(''),
    })
    getAvailableVoices().then((all) => {
      const picked = pickVoices(all)
      voicesRef.current = picked
      setVoices(picked)
      setLoading(false)
    })

    return () => {
      speakerRef.current?.stop()
      playingRef.current = false
    }
  }, [])

  async function playFrom(index) {
    const playbackId = ++playbackIdRef.current
    playingRef.current = true
    setPlaying(true)

    if (index >= segments.length) {
      setPlaying(false)
      playingRef.current = false
      setCurrentIndex(0)
      return
    }

    for (let segmentIndex = index; segmentIndex < segments.length; segmentIndex += 1) {
      if (playbackId !== playbackIdRef.current || !playingRef.current) return
      setCurrentIndex(segmentIndex)

      const segment = segments[segmentIndex]
      const isHost1 = segment.slot === 'host1' || segment.speaker === 'ALEX'
      const isMale = segment.gender === 'male'
      const deviceVoice = isMale ? voicesRef.current.sam : voicesRef.current.alex
      try {
        await speakerRef.current.speak(segment.text, {
          language: String(ttsLanguage || 'en').split('-')[0].toLowerCase(),
          voice: getNeuralVoiceForSegment(segment, ttsLanguage),
          deviceVoiceURI: deviceVoice?.voiceURI,
          rate: isHost1 ? '-5%' : '-8%',
        })
      } catch {
        setActionMessage('Could not play this podcast segment.')
        playingRef.current = false
        setPlaying(false)
        return
      }
    }

    if (playbackId === playbackIdRef.current) {
      playingRef.current = false
      setPlaying(false)
      setCurrentIndex(0)
    }
  }

  function handlePlay() {
    if (playing) {
      playbackIdRef.current += 1
      speakerRef.current?.stop()
      setPlaying(false)
      playingRef.current = false
    } else {
      playFrom(currentIndex)
    }
  }

  function handleSkipBack() {
    const newIndex = Math.max(0, currentIndex - 1)
    const resume = playingRef.current
    playbackIdRef.current += 1
    speakerRef.current?.stop()
    setCurrentIndex(newIndex)
    if (resume) playFrom(newIndex)
  }

  function handleSkipForward() {
    const newIndex = Math.min(segments.length - 1, currentIndex + 1)
    const resume = playingRef.current
    playbackIdRef.current += 1
    speakerRef.current?.stop()
    setCurrentIndex(newIndex)
    if (resume) playFrom(newIndex)
  }

  function handleJump(index) {
    playbackIdRef.current += 1
    speakerRef.current?.stop()
    setCurrentIndex(index)
    playFrom(index)
  }

  async function handleGenerateMp3() {
    setMp3Loading(true)
    setMp3Progress(0)
    setActionMessage('')
    try {
      const blob = await buildDojoPodcastMp3(segments, {
        language: ttsLanguage,
        onProgress: (completed, total) => setMp3Progress(Math.round((completed / total) * 100)),
      })
      setMp3Blob(blob)
      setActionMessage('Podcast MP3 is ready.')
    } catch (error) {
      setActionMessage(error.message || 'Could not generate the podcast MP3. Check your connection.')
    } finally {
      setMp3Loading(false)
    }
  }

  function downloadMp3() {
    if (!mp3Blob) return
    const url = URL.createObjectURL(mp3Blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'ace-dojo-podcast.mp3'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function shareMp3() {
    if (!mp3Blob) return
    const file = new File([mp3Blob], 'ace-dojo-podcast.mp3', { type: 'audio/mpeg' })
    if (!navigator.share || !navigator.canShare?.({ files: [file] })) {
      downloadMp3()
      setActionMessage('MP3 downloaded. Attach it in WhatsApp to share.')
      return
    }

    try {
      await navigator.share({ title: 'Ace Dojo Podcast', files: [file] })
      setActionMessage('')
    } catch (error) {
      if (error.name !== 'AbortError') setActionMessage('Could not open the share sheet.')
    }
  }

  const current = segments[currentIndex]
  const isAlex = current?.slot === 'host1' || current?.speaker === 'ALEX'
  const progress = segments.length > 0 ? ((currentIndex) / segments.length) * 100 : 0

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-zinc-400">
        <div className="w-4 h-4 border-2 border-violet-400 border-t-transparent rounded-full animate-spin" />
        Loading voices...
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {notice && <p className="text-xs text-amber-700">{notice}</p>}
      <p className="text-xs text-zinc-400">
        Neural audio sends podcast script text to the configured cloud speech service.
      </p>

      {/* Now speaking */}
      <div style={{ backgroundColor: isAlex ? "#f5f3ff" : "#f4f4f5", color: "#18181b" }}
        className={`rounded-2xl p-4 border ${isAlex ? 'border-violet-200' : 'border-zinc-200'}`}>
        <div className="flex items-center gap-3 mb-2">
          <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold ${isAlex ? 'bg-violet-600' : 'bg-zinc-700'}`}>
            {(current?.displayName || current?.speaker || 'A')[0]}
          </div>
          <div>
            <p className={`text-xs font-bold ${isAlex ? 'text-violet-700' : 'text-zinc-700'}`}>
              {current?.displayName || (isAlex ? 'Alex' : 'Sam')}
            </p>
            <p className="text-xs text-zinc-400">
              Segment {currentIndex + 1} of {segments.length}
            </p>
          </div>
          {playing && (
            <div className="ml-auto flex items-center gap-0.5">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className={`w-1 rounded-full animate-pulse ${isAlex ? 'bg-violet-400' : 'bg-zinc-400'}`}
                  style={{
                    height: `${8 + i * 4}px`,
                    animationDelay: `${i * 150}ms`,
                  }}
                />
              ))}
            </div>
          )}
        </div>
        <p style={{ color: "#27272a" }} className="text-sm leading-relaxed">
          {current?.text}
        </p>
      </div>

      {/* Progress */}
      <div className="w-full h-1.5 bg-zinc-200 rounded-full overflow-hidden">
        <div
          className="h-full bg-violet-500 rounded-full transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Controls */}
      <div className="flex items-center justify-center gap-6">
        <button
          onClick={handleSkipBack}
          disabled={currentIndex === 0}
          className="text-zinc-400 hover:text-zinc-700 disabled:opacity-30 transition-colors"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <polygon points="19 20 9 12 19 4 19 20"/>
            <line x1="5" y1="19" x2="5" y2="5"/>
          </svg>
        </button>

        <button
          onClick={handlePlay}
          className="w-12 h-12 bg-violet-600 hover:bg-violet-700 text-white rounded-full flex items-center justify-center transition-colors shadow-md"
        >
          {playing ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <rect x="6" y="4" width="4" height="16"/>
              <rect x="14" y="4" width="4" height="16"/>
            </svg>
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" style={{ marginLeft: '2px' }}>
              <polygon points="5 3 19 12 5 21 5 3"/>
            </svg>
          )}
        </button>

        <button
          onClick={handleSkipForward}
          disabled={currentIndex === segments.length - 1}
          className="text-zinc-400 hover:text-zinc-700 disabled:opacity-30 transition-colors"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <polygon points="5 4 15 12 5 20 5 4"/>
            <line x1="19" y1="5" x2="19" y2="19"/>
          </svg>
        </button>
      </div>

      {/* Voice info */}
      <div className="flex items-center justify-center gap-4 text-xs text-zinc-400">
        <span>Localized Nigerian Neural Voices</span>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {!mp3Blob ? (
          <button
            type="button"
            onClick={handleGenerateMp3}
            disabled={mp3Loading}
            className="min-h-10 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
          >
            {mp3Loading ? `Generating MP3 ${mp3Progress}%` : 'Generate MP3'}
          </button>
        ) : (
          <>
            <button type="button" onClick={downloadMp3} className="min-h-10 rounded-xl border border-zinc-200 px-4 text-xs font-semibold text-zinc-700 hover:bg-zinc-50">
              Download MP3
            </button>
            <button type="button" onClick={shareMp3} className="min-h-10 rounded-xl border border-zinc-200 px-4 text-xs font-semibold text-zinc-700 hover:bg-zinc-50">
              Share MP3
            </button>
          </>
        )}
      </div>
      {actionMessage && <p role="status" className="text-center text-xs text-zinc-500">{actionMessage}</p>}

      {/* Segment list */}
      <div className="flex flex-col gap-1 max-h-48 overflow-y-auto">
        {segments.map((seg, i) => (
          <button
            key={i}
            onClick={() => handleJump(i)}
            className={`flex items-start gap-3 px-3 py-2 rounded-xl text-left transition-colors text-xs
              ${i === currentIndex
                ? 'bg-violet-50 border border-violet-200'
                : 'hover:bg-zinc-50'
              }`}
          >
            <span className={`font-bold flex-shrink-0 mt-0.5 w-16 ${seg.slot === 'host1' ? 'text-violet-600' : 'text-zinc-500'}`}>
              {seg.displayName || seg.speaker}
            </span>
            <span className="text-zinc-600 line-clamp-2">{seg.text}</span>
          </button>
        ))}
      </div>
    </div>
  )
}