import { useCallback, useEffect, useId, useRef, useState } from 'react'
import AcyMascot from './AcyMascot'

export default function LiquidAcyIntro({
  onComplete,
  autoDismissMs = 4600,
  storageKey = 'ace_liquid_intro_seen',
  oncePerSession = false,
}) {
  const uid = useId().replace(/:/g, '')
  const [phase, setPhase] = useState('pouring')
  const [tilt, setTilt] = useState({ x: 0, y: 0 })
  const [tiltPermissionNeeded, setTiltPermissionNeeded] = useState(() =>
    typeof DeviceOrientationEvent !== 'undefined'
      && typeof DeviceOrientationEvent.requestPermission === 'function'
  )
  const completedRef = useRef(false)
  const timersRef = useRef([])
  const orientationHandlerRef = useRef(null)

  const finishIntro = useCallback(() => {
    if (completedRef.current) return
    completedRef.current = true
    setPhase('exiting')
    if (oncePerSession) {
      try { sessionStorage.setItem(storageKey, '1') } catch { /* storage may be blocked */ }
    }
    timersRef.current.push(window.setTimeout(() => onComplete?.(), 420))
  }, [oncePerSession, onComplete, storageKey])

  useEffect(() => {
    if (oncePerSession) {
      try {
        if (sessionStorage.getItem(storageKey)) onComplete?.()
      } catch { /* storage may be blocked */ }
    }
  }, [oncePerSession, storageKey, onComplete])

  useEffect(() => {
    const timers = [
      window.setTimeout(() => setPhase('splatter'), 950),
      window.setTimeout(() => setPhase('merging'), 1650),
      window.setTimeout(() => setPhase('acy'), 2350),
    ]
    if (autoDismissMs) timers.push(window.setTimeout(finishIntro, autoDismissMs))
    timersRef.current.push(...timers)
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [autoDismissMs, finishIntro])

  useEffect(() => {
    const handleMouseMove = (event) => {
      const x = (event.clientX / window.innerWidth - 0.5) * 2
      const y = (event.clientY / window.innerHeight - 0.5) * 2
      setTilt({ x: x * 55, y: y * 18 })
    }

    const handleOrientation = (event) => {
      if (event.gamma == null) return
      const gamma = Math.max(-45, Math.min(45, event.gamma))
      const beta = Math.max(-30, Math.min(30, (event.beta || 45) - 45))
      setTilt({ x: (gamma / 45) * 65, y: (beta / 30) * 18 })
    }
    orientationHandlerRef.current = handleOrientation

    window.addEventListener('mousemove', handleMouseMove, { passive: true })
    if (typeof DeviceOrientationEvent !== 'undefined') {
      if (typeof DeviceOrientationEvent.requestPermission !== 'function') {
        window.addEventListener('deviceorientation', handleOrientation, true)
      }
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('deviceorientation', handleOrientation, true)
    }
  }, [])

  const enableGyro = async () => {
    try {
      const permission = await DeviceOrientationEvent.requestPermission()
      if (permission === 'granted') {
        setTiltPermissionNeeded(false)
        window.addEventListener('deviceorientation', orientationHandlerRef.current, true)
      }
    } catch {
      setTiltPermissionNeeded(false)
    }
  }

  const gooFilterId = `aceGoo-${uid}`
  const streamGradId = `aceStreamGrad-${uid}`
  const floorGlowId = `aceFloorGlow-${uid}`
  const topX = 200 + tilt.x * 0.35
  const midX = 200 + tilt.x * 0.95
  const impactX = 200 + tilt.x * 0.65
  const streamBottomY = phase === 'pouring' ? 355 : phase === 'splatter' ? 360 : 120
  const streamPath =
    phase === 'pouring' || phase === 'splatter'
      ? `M ${topX - 18} -10 Q ${midX - 14} 180, ${impactX - 10} ${streamBottomY} L ${impactX + 10} ${streamBottomY} Q ${midX + 14} 180, ${topX + 18} -10 Z`
      : `M ${topX - 6} -10 Q ${midX} 60, ${topX + 6} -10 Z`

  const droplets = [
    { dx: -78, dy: -26, r: 13 },
    { dx: -48, dy: -44, r: 10 },
    { dx: -24, dy: -16, r: 16 },
    { dx: 26, dy: -18, r: 15 },
    { dx: 52, dy: -40, r: 11 },
    { dx: 80, dy: -22, r: 12 },
    { dx: -62, dy: 4, r: 9 },
    { dx: 64, dy: 4, r: 9 },
  ]

  return (
    <div
      onClick={() => { if (phase === 'acy') finishIntro() }}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#030712] text-white transition-opacity duration-500 ${
        phase === 'exiting' ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[44vh] opacity-35"
        style={{
          backgroundImage: 'linear-gradient(to right, rgba(56,189,248,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.18) 1px, transparent 1px)',
          backgroundSize: '44px 28px',
          transform: 'perspective(380px) rotateX(62deg)',
          transformOrigin: 'bottom center',
        }}
      />

      <div className="absolute inset-x-5 top-5 z-20 flex items-center justify-between">
        {tiltPermissionNeeded ? (
          <button type="button" onClick={(event) => { event.stopPropagation(); enableGyro() }}
            className="rounded-full border border-blue-500/40 bg-blue-950/60 px-3.5 py-1.5 text-xs text-sky-300 backdrop-blur-md">
            Enable Tilt
          </button>
        ) : <span className="text-[11px] uppercase tracking-widest text-sky-400/60">ACE-AI</span>}
        <button type="button" onClick={(event) => { event.stopPropagation(); finishIntro() }}
          className="rounded-full border border-zinc-800 bg-zinc-900/70 px-3.5 py-1.5 text-xs text-zinc-400 backdrop-blur-md hover:text-white">
          Skip
        </button>
      </div>

      <div className="relative flex h-[440px] w-full max-w-md items-center justify-center">
        <svg viewBox="0 0 400 420"
          className={`absolute inset-0 h-full w-full overflow-visible transition-all duration-500 ${phase === 'acy' ? 'scale-95 opacity-0' : 'scale-100 opacity-100'}`}
          aria-hidden="true">
          <defs>
            <filter id={gooFilterId} x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="11" result="blur" />
              <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 22 -9" result="goo" />
              <feComposite in="SourceGraphic" in2="goo" operator="atop" />
            </filter>
            <linearGradient id={streamGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="45%" stopColor="#0842DC" />
              <stop offset="100%" stopColor="#041E6E" />
            </linearGradient>
            <radialGradient id={floorGlowId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity=".45" />
              <stop offset="65%" stopColor="#0842DC" stopOpacity=".18" />
              <stop offset="100%" stopColor="#0842DC" stopOpacity="0" />
            </radialGradient>
          </defs>

          <ellipse cx={impactX} cy="362" rx={phase === 'pouring' ? 45 : 115} ry="18" fill={`url(#${floorGlowId})`} className="transition-all duration-500" />
          <g filter={`url(#${gooFilterId})`}>
            <path d={streamPath} fill={`url(#${streamGradId})`} className="transition-all duration-300 ease-out" />
            <ellipse
              cx={phase === 'merging' ? 200 : impactX}
              cy={phase === 'merging' ? 275 : 356}
              rx={phase === 'pouring' ? 22 : phase === 'splatter' ? 76 : 58}
              ry={phase === 'pouring' ? 10 : phase === 'splatter' ? 22 : 72}
              fill={`url(#${streamGradId})`}
              className="transition-all duration-700"
            />
            {droplets.map((droplet, index) => {
              const spread = phase === 'splatter' ? 1 : phase === 'merging' ? 0.12 : 0
              const cx = (phase === 'merging' ? 200 : impactX) + droplet.dx * spread
              const cy = (phase === 'merging' ? 285 : 352) + droplet.dy * spread
              return (
                <circle key={index} cx={cx} cy={cy} r={phase === 'pouring' ? 0 : droplet.r}
                  fill={`url(#${streamGradId})`} className="transition-all duration-700" />
              )
            })}
          </g>
        </svg>

        <div className={`relative z-10 flex flex-col items-center transition-all duration-500 ${
          phase === 'acy' ? 'translate-y-2 scale-100 opacity-100' : 'pointer-events-none translate-y-12 scale-75 opacity-0'
        }`}>
          <AcyMascot pose="waving" size={185} interactive onPoke={finishIntro} />
          <p className="mt-4 text-center text-sm font-medium tracking-wide text-sky-200/90">Hey! I’m Acy, your AI study partner.</p>
          <button type="button" onClick={(event) => { event.stopPropagation(); finishIntro() }}
            className="mt-4 rounded-full bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(37,99,235,0.55)] hover:bg-blue-500 active:scale-95">
            Enter ACE-AI →
          </button>
        </div>
      </div>

      <p className="absolute bottom-6 text-xs text-zinc-500">
        {phase === 'acy' ? 'Tap Acy or press Enter to start' : 'Tilt your device or move your cursor to bend the stream'}
      </p>
    </div>
  )
}
