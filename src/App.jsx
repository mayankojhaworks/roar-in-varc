import { useState, useEffect, useLayoutEffect } from 'react'
import { onAuthStateChanged, getRedirectResult } from 'firebase/auth'
import { doc, getDoc, setDoc } from 'firebase/firestore'

import { auth, db } from './firebase'
import { useLocalStorage } from './hooks/useLocalStorage'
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

const missionPlan = buildMissionCalendar(missionPlanRaw)

export default function App() {
  const [activeTab, setActiveTab] = useState('crucible')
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

  // THE SWITCHBOARD: Controls the Test Launcher
  const [pendingTestLaunch, setPendingTestLaunch] = useState(null)

  const [missionState, setMissionState] = useLocalStorage('roar-in-varc-missions-cat-2027', {})
  const [warRoomRecords, setWarRoomRecords] = useLocalStorage('roar-in-varc-war-room', [])

  useEffect(() => {
    getRedirectResult(auth)
      .then(async (result) => {
        if (result && result.user) {
          await fetchFromCloud(result.user.uid)
        }
      })
      .catch((error) => {
        console.error('Redirect catch error:', error)
      })

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {

      if (currentUser) {
        await fetchFromCloud(currentUser.uid)
      }
    })

    return () => unsubscribe()
  }, [])

  const fetchFromCloud = async (uid) => {
    try {
      const snap = await getDoc(doc(db, 'users', uid))

      if (snap.exists()) {
        const data = snap.data()

        if (data.cat2027MissionState) setMissionState(data.cat2027MissionState)
        if (data.warRoomRecords) setWarRoomRecords(data.warRoomRecords)
      }
    } catch (error) {
      console.error('Sync Error', error)
    }
  }

  const pushToCloud = async (newMissions, newRecords) => {
    if (!auth.currentUser) return

    try {
      await setDoc(
        doc(db, 'users', auth.currentUser.uid),
        {
          cat2027MissionState: newMissions,
          warRoomRecords: newRecords,
          lastUpdated: new Date().toISOString(),
        },
        { merge: true }
      )
    } catch (error) {
      console.error('Save Error', error)
    }
  }

  const handleMissionUpdate = (dayNumber, patch) => {
    setMissionState((prev) => {
      const updated = {
        ...prev,
        [dayNumber]: {
          ...(prev[dayNumber] || {}),
          ...patch,
        },
      }

      pushToCloud(updated, warRoomRecords)
      return updated
    })
  }

  const handleAddRecord = (record) => {
    setWarRoomRecords((prev) => {
      const updated = [...prev, record]

      pushToCloud(missionState, updated)
      return updated
    })
  }

  const handleDeleteRecord = (recordId) => {
    setWarRoomRecords((prev) => {
      const updated = prev.filter((record) => record.id !== recordId)

      pushToCloud(missionState, updated)
      return updated
    })
  }

  const handleOpenTest = (dayNum, type, index) => {
    setPendingTestLaunch({ dayNum, type, index })
    setActiveTab('crucible')
  }

  return (
    <AppShell activeTab={activeTab} onTabChange={setActiveTab} isDark={isDark} onToggleTheme={toggleTheme}>
      <style>{`
        .tab-wrapper {
          height: calc(100dvh - 220px);
          display: flex;
          flex-direction: column;
        }

        .tab-scroll-area {
          flex: 1;
          overflow-y: auto;
          padding-bottom: 20px;
        }

        .tab-relative {
          position: relative;
          height: calc(100dvh - 220px);
          width: 100%;
        }

        .smurfs-tab-host { height: 100%; width: 100%; min-height: 0; overflow: hidden; }

        .reading-amigo-host {
          overflow: hidden;
        }

        @media (max-width: 768px) {
          .tab-wrapper,
          .tab-relative {
            height: calc(100dvh - 280px) !important;
          }

          .tab-relative > div {
            overflow-y: auto !important;
          }

          .tab-scroll-area {
            padding-bottom: 40px !important;
          }

          .reading-amigo-host {
            overflow: hidden !important;
          }
        }
      `}</style>

      {/* TAB: DAILY PLAN */}
      {activeTab === 'crucible' && (
        <div className="tab-wrapper">
          <div className="tab-scroll-area">
            <MissionGrid
              missions={missionPlan}
              missionState={missionState}
              onMissionUpdate={handleMissionUpdate}
              pendingTestLaunch={pendingTestLaunch}
              setPendingTestLaunch={setPendingTestLaunch}
            />
          </div>
        </div>
      )}

      {/* TAB: MOCK ANALYTICS */}
      {activeTab === 'war-room' && (
        <div className="tab-relative">
          <WarRoom
            records={warRoomRecords}
            onAddRecord={handleAddRecord}
            onDeleteRecord={handleDeleteRecord}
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
          <QuantsSmurfs isDark={isDark} onToggleTheme={toggleTheme} onBack={() => setActiveTab('crucible')} />
        </div>
      )}

      {activeTab === 'xammunition' && <Xammunition isDark={isDark} onToggleTheme={toggleTheme} onBack={() => setActiveTab('crucible')} />}
    </AppShell>
  )
}
