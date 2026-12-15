import { useEffect, useState } from 'react'

export function useTrackingClock(deadlines) {
  const [now, setNow] = useState(Date.now)
  const next = Math.min(...deadlines.filter((deadline) => deadline > now))

  useEffect(() => {
    if (!Number.isFinite(next)) return
    const refresh = () => setNow(Date.now())
    const timeout = window.setTimeout(refresh, Math.max(0, next - Date.now()))
    window.addEventListener('focus', refresh)
    return () => {
      window.clearTimeout(timeout)
      window.removeEventListener('focus', refresh)
    }
  }, [next])

  return now
}
