import { useState, useSyncExternalStore } from 'react'

function subscribeToFullscreen(onChange) {
  document.addEventListener('fullscreenchange', onChange)
  return () => document.removeEventListener('fullscreenchange', onChange)
}

function isFullscreen() {
  return Boolean(document.fullscreenElement)
}

export default function FullscreenToggle() {
  const active = useSyncExternalStore(subscribeToFullscreen, isFullscreen)
  const [error, setError] = useState('')

  if (!document.fullscreenEnabled || !document.documentElement.requestFullscreen) return null

  const label = active ? 'Exit full screen' : 'Enter full screen'

  async function toggle() {
    setError('')
    try {
      // Keep portals and embedded workspaces within the fullscreen document.
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setError('Could not change full-screen mode.')
    }
  }

  return (
    <span className="fullscreen-control">
      <button type="button" className="fullscreen-toggle" aria-label={label} title={label} onClick={toggle}>
        <svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24"
          fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d={active
            ? 'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5'
            : 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5'} />
        </svg>
      </button>
      {error && <small className="fullscreen-error" role="status">{error}</small>}
    </span>
  )
}
