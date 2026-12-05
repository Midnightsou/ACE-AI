import { useEffect, useState } from 'react'
import AcyMascot from './AcyMascot'

export default function SplashScreen({ onComplete }) {
  const [isExiting, setIsExiting] = useState(false)
  const [soundOn] = useState(() => {
    try { return localStorage.getItem('acy_sound') !== '0' } catch { return true }
  })

  useEffect(() => {
    const exitTimer = window.setTimeout(() => setIsExiting(true), 1450)
    const completeTimer = window.setTimeout(() => onComplete?.(), 1950)
    return () => {
      window.clearTimeout(exitTimer)
      window.clearTimeout(completeTimer)
    }
  }, [onComplete])

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-black transition-opacity duration-500
        ${isExiting ? 'opacity-0' : 'opacity-100'}`}
    >
      <div className={`relative z-10 transition-all duration-500 ${isExiting ? 'scale-95 opacity-0' : 'scale-100 opacity-100'}`}>
        <AcyMascot mood="welcome" size={210} interactive soundEnabled={soundOn} />
      </div>
    </div>
  )
}