import { useEffect, useId, useRef, useState } from 'react'

let sharedAudioContext = null

export default function AcyMascot({
  mood = 'welcome',
  pose,
  size = 180,
  interactive = true,
  soundEnabled = true,
  isTalking = false,
  disableShadow = false,
  className = '',
  onPoke,
}) {
  const svgRef = useRef(null)
  const pokeTimerRef = useRef(null)
  const blinkTimerRef = useRef(null)
  const id = useId().replace(/:/g, '')
  const [pupilOffset, setPupilOffset] = useState({ x: 0, y: 0 })
  const [isPoked, setIsPoked] = useState(false)
  const [isBlinking, setIsBlinking] = useState(false)

  const resolvedPose = (() => {
    const key = pose || mood
    if (key === 'waving' || key === 'welcome' || key === 'happy' || key === 'safe') return 'waving'
    if (key === 'thinking' || key === 'think') return 'thinking'
    if (key === 'excited' || key === 'celebrate') return 'excited'
    if (key === 'sad') return 'sad'
    if (key === 'confused') return 'confused'
    return 'peeking'
  })()

  useEffect(() => {
    if (!interactive) return undefined
    const handleMouseMove = (event) => {
      if (!svgRef.current) return
      const rect = svgRef.current.getBoundingClientRect()
      const dx = event.clientX - (rect.left + rect.width / 2)
      const dy = event.clientY - (rect.top + rect.height / 2)
      const angle = Math.atan2(dy, dx)
      const distance = Math.min(4.5, Math.hypot(dx, dy) / 35)
      setPupilOffset({
        x: Math.cos(angle) * distance,
        y: Math.sin(angle) * distance,
      })
    }
    window.addEventListener('mousemove', handleMouseMove)
    return () => window.removeEventListener('mousemove', handleMouseMove)
  }, [interactive])

  useEffect(() => {
    const blinkInterval = window.setInterval(() => {
      setIsBlinking(true)
      window.clearTimeout(blinkTimerRef.current)
      blinkTimerRef.current = window.setTimeout(() => setIsBlinking(false), 140)
    }, 3800)
    return () => {
      window.clearInterval(blinkInterval)
      window.clearTimeout(blinkTimerRef.current)
    }
  }, [])

  useEffect(() => () => window.clearTimeout(pokeTimerRef.current), [])

  const playPokeSound = () => {
    if (!soundEnabled || typeof window === 'undefined') return
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext
      if (!AudioContextClass) return
      sharedAudioContext = sharedAudioContext || new AudioContextClass()
      if (sharedAudioContext.state === 'suspended') sharedAudioContext.resume()
      const now = sharedAudioContext.currentTime
      const oscillator = sharedAudioContext.createOscillator()
      const gain = sharedAudioContext.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(240, now)
      oscillator.frequency.exponentialRampToValueAtTime(520, now + 0.14)
      gain.gain.setValueAtTime(0.12, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16)
      oscillator.connect(gain)
      gain.connect(sharedAudioContext.destination)
      oscillator.start(now)
      oscillator.stop(now + 0.16)
    } catch {
      // Browsers may block Web Audio before a direct user gesture.
    }
  }

  const handlePoke = () => {
    if (!interactive) return
    setIsPoked(true)
    playPokeSound()
    onPoke?.()
    window.clearTimeout(pokeTimerRef.current)
    pokeTimerRef.current = window.setTimeout(() => setIsPoked(false), 520)
  }

  const activePose = isPoked ? 'excited' : resolvedPose
  const bodyGrad = `acyBodyGrad-${id}`
  const coreGrad = `acyCoreGrad-${id}`
  const rimGrad = `acyRimGrad-${id}`
  const shadowGrad = `acyShadowGrad-${id}`

  return (
    <div
      onClick={handlePoke}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label="Acy mascot"
      onKeyDown={(event) => {
        if (interactive && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault()
          handlePoke()
        }
      }}
      className={`relative inline-flex items-center justify-center select-none ${
        interactive ? 'cursor-pointer touch-manipulation' : ''
      } ${className}`}
    >
      <style>{`
        @keyframes acy-breathe {
          0%, 100% { transform: translateY(0) scale(1, 1); }
          50% { transform: translateY(-5px) scale(.985, 1.015); }
        }
        @keyframes acy-peek {
          0%, 100% { transform: translateY(2px) scale(1, .985); }
          50% { transform: translateY(-3px) scale(.99, 1.01); }
        }
        @keyframes acy-wave {
          0%, 100% { transform: rotate(-12deg); }
          50% { transform: rotate(28deg); }
        }
        @keyframes acy-squish {
          0% { transform: scale(1, 1); }
          25% { transform: scale(1.16, .84) translateY(8px); }
          55% { transform: scale(.92, 1.1) translateY(-10px); }
          80% { transform: scale(1.04, .96) translateY(2px); }
          100% { transform: scale(1, 1); }
        }
        @keyframes acy-thought {
          0%, 100% { opacity: .35; transform: translateY(0); }
          50% { opacity: 1; transform: translateY(-4px); }
        }
        @keyframes acyTalkHop {
          0%, 100% { transform: translateY(0px) scale(1, 1); }
          35% { transform: translateY(-7px) scale(.96, 1.05); }
          70% { transform: translateY(2px) scale(1.05, .95); }
        }
        @keyframes acy-talk-mouth {
          from { transform: scaleY(.35); }
          to { transform: scaleY(1); }
        }
        @keyframes acy-question {
          0%, 100% { transform: translateY(0); opacity: .65; }
          50% { transform: translateY(-4px); opacity: 1; }
        }
        .acy-body { transform-origin: 100px 100px; }
        .acy-thinking { transform: rotate(-5deg); }
        .acy-confused { transform: rotate(7deg); }
        .acy-motion { transform-origin: 100px 175px; }
        .acy-breathe { animation: acy-breathe 3.4s ease-in-out infinite; }
        .acy-peek { animation: acy-peek 4.6s ease-in-out infinite; }
        .acy-poked { animation: acy-squish .52s cubic-bezier(.34,1.56,.64,1); }
        .acy-talking-hop { animation: acyTalkHop .42s ease-in-out infinite; }
        .acy-talk-mouth { transform-box: fill-box; transform-origin: center; animation: acy-talk-mouth .2s ease-in-out infinite alternate; }
        .acy-wave-arm { animation: acy-wave .85s ease-in-out infinite; transform-origin: 148px 118px; }
        .acy-dot-1 { animation: acy-thought 1.4s ease-in-out infinite 0s; }
        .acy-dot-2 { animation: acy-thought 1.4s ease-in-out infinite .25s; }
        .acy-dot-3 { animation: acy-thought 1.4s ease-in-out infinite .5s; }
        .acy-question { animation: acy-question 1s ease-in-out infinite; transform-origin: center; }
        @media (prefers-reduced-motion: reduce) {
          .acy-breathe, .acy-peek, .acy-poked, .acy-talking-hop, .acy-talk-mouth, .acy-wave-arm, .acy-dot-1, .acy-dot-2, .acy-dot-3, .acy-question { animation: none; }
        }
      `}</style>

      <svg
        ref={svgRef}
        width={size}
        height={size}
        viewBox="0 0 200 200"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`overflow-visible ${disableShadow ? '' : 'drop-shadow-[0_14px_28px_rgba(8,64,220,.42)]'}`}
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={bodyGrad} cx="38%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#60A5FA" stopOpacity=".95" />
            <stop offset="42%" stopColor="#1D4ED8" stopOpacity=".94" />
            <stop offset="85%" stopColor="#0836B8" stopOpacity=".97" />
            <stop offset="100%" stopColor="#041E6E" />
          </radialGradient>
          <radialGradient id={coreGrad} cx="46%" cy="48%" r="52%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity=".55" />
            <stop offset="65%" stopColor="#2563EB" stopOpacity=".18" />
            <stop offset="100%" stopColor="#0842DC" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={rimGrad} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#67E8F9" stopOpacity=".85" />
            <stop offset="50%" stopColor="#2563EB" stopOpacity=".2" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity=".7" />
          </linearGradient>
          <radialGradient id={shadowGrad} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#00E5FF" stopOpacity=".38" />
            <stop offset="70%" stopColor="#0842DC" stopOpacity=".14" />
            <stop offset="100%" stopColor="#0842DC" stopOpacity="0" />
          </radialGradient>
        </defs>

        <ellipse cx="100" cy="182" rx="58" ry="11" fill={`url(#${shadowGrad})`} />

        <g className={`acy-body ${activePose === 'thinking' ? 'acy-thinking' : activePose === 'confused' ? 'acy-confused' : ''}`}>
          <g className={`acy-motion ${
            isPoked ? 'acy-poked' : isTalking ? 'acy-talking-hop' : activePose === 'peeking' ? 'acy-peek' : 'acy-breathe'
          }`}>
          {activePose === 'sad' ? (
            <path d="M53 124 C36 137 35 154 44 159 C52 163 58 150 58 132Z" fill={`url(#${bodyGrad})`} stroke={`url(#${rimGrad})`} strokeWidth="1.5" />
          ) : activePose === 'excited' ? (
            <path d="M54 114 C34 102 28 82 40 76 C50 71 58 88 60 104Z" fill={`url(#${bodyGrad})`} stroke={`url(#${rimGrad})`} strokeWidth="1.5" />
          ) : (
            <path d="M53 122 C38 128 34 142 43 146 C51 149 57 138 58 128Z" fill={`url(#${bodyGrad})`} stroke={`url(#${rimGrad})`} strokeWidth="1.5" />
          )}

          {activePose === 'sad' && (
            <path d="M145 124 C160 137 160 153 151 159 C143 163 138 150 139 132Z" fill={`url(#${bodyGrad})`} stroke={`url(#${rimGrad})`} strokeWidth="1.5" />
          )}

          {(activePose === 'waving' || activePose === 'excited') && (
            <g className="acy-wave-arm">
              <path d="M144 118 C164 104 176 82 165 73 C155 65 143 84 139 104Z" fill={`url(#${bodyGrad})`} stroke={`url(#${rimGrad})`} strokeWidth="1.6" />
              <ellipse cx="161" cy="81" rx="3" ry="6" transform="rotate(24 161 81)" fill="#BAE6FD" opacity=".65" />
            </g>
          )}

          {activePose === 'thinking' && (
            <path d="M138 124 C150 116 146 102 134 103 C124 104 124 116 132 122Z" fill={`url(#${bodyGrad})`} stroke={`url(#${rimGrad})`} strokeWidth="1.5" />
          )}

          <path d="M100 32 C138 32 156 64 158 108 C160 138 174 154 172 167 C170 177 142 180 100 180 C58 180 30 177 28 167 C26 154 40 138 42 108 C44 64 62 32 100 32Z" fill={`url(#${bodyGrad})`} stroke={`url(#${rimGrad})`} strokeWidth="2.2" />
          <ellipse cx="100" cy="112" rx="44" ry="52" fill={`url(#${coreGrad})`} />
          <ellipse cx="72" cy="54" rx="13" ry="6" transform="rotate(-28 72 54)" fill="#F0F9FF" opacity=".72" />
          <circle cx="58" cy="68" r="3.4" fill="#E0F2FE" opacity=".60" />
          <path d="M142 146 Q150 158 140 168" stroke="#7DD3FC" strokeWidth="2.5" strokeLinecap="round" opacity=".55" />

          {activePose === 'sad' && (
            <>
              <path d="M72 74 Q83 68 93 74" stroke="#06143A" strokeWidth="3" strokeLinecap="round" />
              <path d="M107 74 Q117 68 128 74" stroke="#06143A" strokeWidth="3" strokeLinecap="round" />
            </>
          )}
          {activePose === 'confused' && (
            <>
              <path d="M71 72 Q82 65 93 72" stroke="#06143A" strokeWidth="3" strokeLinecap="round" />
              <path d="M107 63 Q118 57 129 64" stroke="#06143A" strokeWidth="3" strokeLinecap="round" />
            </>
          )}

          <g transform={`translate(0, ${activePose === 'thinking' ? -4 : 0})`}>
            <ellipse cx="83" cy="88" rx="12.5" ry={isBlinking ? 1.5 : activePose === 'excited' ? 15 : 14} fill="#fff" />
            {!isBlinking && (
              <>
                <circle cx={84 + pupilOffset.x + (activePose === 'confused' ? -1.5 : 0)} cy={(activePose === 'thinking' ? 84 : 88) + pupilOffset.y} r="6.2" fill="#091326" />
                <circle cx={86.2 + pupilOffset.x + (activePose === 'confused' ? -1.5 : 0)} cy={(activePose === 'thinking' ? 81.8 : 85.8) + pupilOffset.y} r="2.2" fill="#fff" />
              </>
            )}
            <ellipse cx="116" cy="88" rx="12.5" ry={isBlinking ? 1.5 : activePose === 'excited' ? 15 : 14} fill="#fff" />
            {!isBlinking && (
              <>
                <circle cx={115 + pupilOffset.x + (activePose === 'confused' ? 1.5 : 0)} cy={(activePose === 'thinking' ? 84 : 88) + pupilOffset.y + (activePose === 'confused' ? -1 : 0)} r="6.2" fill="#091326" />
                <circle cx={117.2 + pupilOffset.x + (activePose === 'confused' ? 1.5 : 0)} cy={(activePose === 'thinking' ? 81.8 : 85.8) + pupilOffset.y + (activePose === 'confused' ? -1 : 0)} r="2.2" fill="#fff" />
              </>
            )}
          </g>

          {activePose === 'sad' ? (
            <path className={isTalking ? 'acy-talk-mouth' : ''} d="M90 118 Q100 110 110 118" stroke="#06143A" strokeWidth="3.4" strokeLinecap="round" />
          ) : isTalking ? (
            <ellipse className="acy-talk-mouth" cx="100" cy="115" rx="6" ry="4.5" fill="#06143A" />
          ) : activePose === 'confused' ? (
            <path d="M94 116 Q100 112 106 116" stroke="#06143A" strokeWidth="3.2" strokeLinecap="round" />
          ) : activePose === 'excited' ? (
            <path d="M87 111 Q100 127 113 111 Q100 115 87 111Z" fill="#06143A" stroke="#38BDF8" strokeWidth="1.2" />
          ) : activePose === 'thinking' ? (
            <path d="M93 114 Q100 111 107 115" stroke="#06143A" strokeWidth="3.2" strokeLinecap="round" />
          ) : (
            <path d="M88 111 Q100 122 112 111" stroke="#06143A" strokeWidth="3.4" strokeLinecap="round" />
          )}
          </g>
        </g>

        {activePose === 'thinking' && (
          <g fill="#38BDF8">
            <circle className="acy-dot-1" cx="152" cy="56" r="3.5" />
            <circle className="acy-dot-2" cx="163" cy="44" r="4.8" />
            <circle className="acy-dot-3" cx="176" cy="31" r="6" />
          </g>
        )}
        {activePose === 'confused' && (
          <text className="acy-question" x="158" y="52" fill="#67E8F9" fontSize="24" fontWeight="700">?</text>
        )}

        {(activePose === 'excited' || activePose === 'waving') && (
          <g fill="#67E8F9" opacity=".85">
            {activePose === 'excited' && (
              <>
                <path d="M32 52 L34 58 L40 60 L34 62 L32 68 L30 62 L24 60 L30 58Z" />
                <path d="M168 42 L169.5 46.5 L174 48 L169.5 49.5 L168 54 L166.5 49.5 L162 48 L166.5 46.5Z" />
              </>
            )}
          </g>
        )}
      </svg>
    </div>
  )
}
