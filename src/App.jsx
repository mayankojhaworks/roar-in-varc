import { useState, useEffect, useLayoutEffect } from 'react'
import { onAuthStateChanged, getRedirectResult } from 'firebase/auth'

import { auth } from './firebase'
import { useAccountProgress } from './hooks/useAccountProgress'
import { buildMissionCalendar } from './utils/missionCalendar'

import AppShell from './components/AppShell'
import FocusBeats from './components/FocusBeats'
import MissionGrid from './components/MissionGrid'
import ReadingAmigo from './components/reading-amigo/ReadingAmigo'
import AntiBrainrot from './components/anti-brainrot/AntiBrainrot'
import WarRoom from './components/WarRoom'
import QuantsSmurfs from './components/QuantsSmurfs'
import Xammunition from './components/xammunition/Xammunition'

import missionPlanRaw from './data/generated/missionPlan.json'
import articleBank from './data/generated/articleBank.json'

const missionPlan = buildMissionCalendar(missionPlanRaw, articleBank)

export default function App() {
  const [uid, setUid] = useState(undefined)
  const [isDark, setIsDark] = useState(() => {
    try {
      return localStorage.getItem('roar-theme') === 'dark'
    } catch {
      return false
    }
  })

  useLayoutEffect(() => {
    if (isDark) document.documentElement.dataset.theme = 'dark'
    else delete document.documentElement.dataset.theme
  }, [isDark])

  useEffect(() => {
    const syncTheme = (event) => {
      if (event.key === 'roar-theme' || event.key === null) setIsDark(event.newValue === 'dark')
    }
    window.addEventListener('storage', syncTheme)
    return () => window.removeEventListener('storage', syncTheme)
  }, [])

  const toggleTheme = () => {
    const next = !isDark
    setIsDark(next)
    try {
      localStorage.setItem('roar-theme', next ? 'dark' : 'light')
    } catch {
      // The current tab can still change theme when storage is unavailable.
    }
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setUid(user?.uid ?? null))
    getRedirectResult(auth).catch((error) => console.error('Sign-in redirect failed:', error))
    return unsubscribe
  }, [])

  return <Workspace key={uid === undefined ? 'loading' : uid === null ? 'guest' : 'user:' + uid}
    uid={uid} isDark={isDark} onToggleTheme={toggleTheme} />
}

function Workspace({ uid, isDark, onToggleTheme }) {
  const [activeTab, setActiveTab] = useState('crucible')
  const [pendingTestLaunch, setPendingTestLaunch] = useState(null)
  const { missionState, warRoomRecords, syncError, updateMission, updateRecords } = useAccountProgress(uid)

  const handleOpenTest = (dayNum, type, index) => {
    setPendingTestLaunch({ dayNum, type, index })
    setActiveTab('crucible')
  }

  return (
    <AppShell activeTab={activeTab} onTabChange={setActiveTab} isDark={isDark} onToggleTheme={onToggleTheme}>
      <style>{`
        .tab-wrapper, .tab-relative, .smurfs-tab-host {
          height: 100%;
          width: 100%;
          min-height: 0;
          min-width: 0;
        }

        .tab-wrapper { display: flex; flex-direction: column; }
        .tab-scroll-area { flex: 1; min-height: 0; overflow-y: auto; padding-bottom: 20px; }
        .tab-relative { position: relative; }
        .smurfs-tab-host, .reading-amigo-host { overflow: hidden; }

        @media (max-width: 900px) {
          .tab-scroll-area { padding-bottom: 32px; }
        }
      `}</style>

      {/* TAB: DAILY PLAN */}
      {activeTab === 'crucible' && (
        <div className="tab-wrapper">
          <div className="tab-scroll-area">
            {syncError && <p role="status">Progress is saved in this browser. Account sync is unavailable.</p>}
            {uid === undefined ? <p role="status">Loading your progress…</p> : <MissionGrid
              missions={missionPlan}
              missionState={missionState}
              onMissionUpdate={updateMission}
              pendingTestLaunch={pendingTestLaunch}
              setPendingTestLaunch={setPendingTestLaunch}
            />}
          </div>
        </div>
      )}

      {/* TAB: MOCK ANALYTICS */}
      {activeTab === 'war-room' && (
        <div className="tab-relative">
          <WarRoom
            records={warRoomRecords}
            onAddRecord={(record) => updateRecords((records) => [...records, record])}
            onDeleteRecord={(id) => updateRecords((records) => records.filter((record) => record.id !== id))}
            missions={missionPlan}
            missionState={missionState}
            onOpenTest={handleOpenTest}
          />
        </div>
      )}

      {/* TAB: STUDY AUDIO */}
      <div
        className="tab-relative"
        style={{ display: activeTab === 'focus-beats' ? 'block' : 'none' }}
      >
        <FocusBeats />
      </div>

      {/* TAB: READING AMIGO */}
      {activeTab === 'reading-amigo' && (
        <div className="tab-relative reading-amigo-host">
          <ReadingAmigo />
        </div>
      )}

      {/* TAB: ANTI BRAINROT */}
      {activeTab === 'anti-brainrot' && <AntiBrainrot />}

      {/* TAB: QUANTS SMURFS — full-height independent practice workspace */}
      {activeTab === 'quants-smurfs' && (
        <div className="smurfs-tab-host">
          <QuantsSmurfs isDark={isDark} onToggleTheme={onToggleTheme} onBack={() => setActiveTab('crucible')} />
        </div>
      )}

      {activeTab === 'xammunition' && (uid === undefined
        ? <p role="status">Loading your Xammunition profile…</p>
        : <Xammunition scope={uid === null ? 'guest' : 'user:' + uid} isDark={isDark}
            onToggleTheme={onToggleTheme} onBack={() => setActiveTab('crucible')} />)}
    </AppShell>
  )
}
