import React, { useEffect, useMemo, useState } from 'react'
import { auth, db, storage } from '../firebase'


import { doc, getDoc, setDoc, updateDoc, deleteField } from 'firebase/firestore'
import { onAuthStateChanged } from 'firebase/auth'
import pyqData from '../data/pyqDataV4.json'
import { CAT_2027_PLAN_START_DATE, CAT_2027_TARGET_DATE } from '../utils/constants'
import { useTrackingClock } from '../hooks/useTrackingClock'
import { isTrackingLocked } from '../utils/tracking'
import { getCalendarDaysBetween, getIndiaDateKey } from '../utils/missionCalendar'

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

// --- DATA PREPARATION ---
const vaQuestions = pyqData.filter(q => q.type === 'VA')
const rawRcQuestions = pyqData.filter(q => q.type === 'RC')

const rcSets = []
const passageMap = new Map()
rawRcQuestions.forEach(q => {
  if (!passageMap.has(q.passage)) {
    passageMap.set(q.passage, { passage: q.passage, questions: [] })
    rcSets.push(passageMap.get(q.passage))
  }
  passageMap.get(q.passage).questions.push(q)
})

function toDateOnly(dateValue) {
  const date = new Date(dateValue)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function addDays(dateValue, days) {
  const date = toDateOnly(dateValue)
  date.setDate(date.getDate() + days)
  return date
}

function getDateKey(dateValue) {
  const date = toDateOnly(dateValue)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getWeekStart(dateValue) {
  const date = toDateOnly(dateValue)
  return addDays(date, -date.getDay())
}

function formatWeekRange(startDate) {
  const endDate = addDays(startDate, 6)
  const startMonth = startDate.toLocaleString('en-US', { month: 'short' })
  const endMonth = endDate.toLocaleString('en-US', { month: 'short' })
  if (startDate.getFullYear() === endDate.getFullYear() && startDate.getMonth() === endDate.getMonth()) return `${startDate.getDate()} - ${endDate.getDate()} ${endMonth} ${endDate.getFullYear()}`
  if (startDate.getFullYear() === endDate.getFullYear()) return `${startDate.getDate()} ${startMonth} - ${endDate.getDate()} ${endMonth} ${endDate.getFullYear()}`
  return `${startDate.getDate()} ${startMonth} ${startDate.getFullYear()} - ${endDate.getDate()} ${endMonth} ${endDate.getFullYear()}`
}

function getMissionStatus(dayKey, completed, todayKey) {
  if (completed) return 'completed'
  if (dayKey < todayKey) return 'missed'
  if (dayKey > todayKey) return 'upcoming'
  return 'active'
}

function getDefaultSelectedDay(missions, todayKey) {
  const found = missions.find((mission) => getDateKey(mission.date) === todayKey)
  return found?.dayNumber ?? missions[0]?.dayNumber ?? 1
}

const cleanQuestionText = (text) => {
  if (!text) return '';
  return text
    .replace(/Read the passage and answer the question(s)? based on it\.?/gi, '')
    .replace(/Direction(s)?:?/gi, '')
    .trim();
};

export default function MissionGrid({ missions, missionState, onMissionUpdate, pendingTestLaunch, setPendingTestLaunch }) {
  const todayKey = getIndiaDateKey()
  const [selectedDay, setSelectedDay] = useState(() => getDefaultSelectedDay(missions, todayKey))
  const [selectedWeekKey, setSelectedWeekKey] = useState(() => getDateKey(getWeekStart(`${todayKey}T00:00:00`)))
  
  const [showStatsInfo, setShowStatsInfo] = useState(false)
  
  // --- PYQ MODAL STATES ---
  const [activePyq, setActivePyq] = useState(null)
  const [currentQIndex, setCurrentQIndex] = useState(0)
  const [userAnswers, setUserAnswers] = useState({})
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [timeLeft, setTimeLeft] = useState(0)
  const [launchQueue, setLaunchQueue] = useState(null)
  const [fullScreenImage, setFullScreenImage] = useState(null); // Tracks the URL of the image to zoom

  // --- ADMIN & SOLUTION STATES ---
  const [isAdmin, setIsAdmin] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [globalSolutions, setGlobalSolutions] = useState({}) // Stores { 'cr-0': url, 'cr-1': url }
  const [openSolution, setOpenSolution] = useState(null) // Tracks which accordion is open

// Verify Admin Status globally
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user && (user.email === 'ojhamayank9@gmail.com' || user.email === 'mayankojhahere1@gmail.com')) {
        setIsAdmin(true);
      } else {
        setIsAdmin(false);
      }
    });
    return () => unsubscribe();
  }, []);


// Handle the Admin Image Upload via Cloudinary (STABLE & CLEAN)
  const handleImageUpload = async (e, crIndex) => {
    const file = e.target.files[0];
    const currentDay = selectedMission?.contentDayNumber;
    
    if (!file || !currentDay) {
      alert("Error: No file selected or Day not found.");
      return;
    }
    
    setIsUploading(true);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', 'PRESERRIV'); 

    try {
      // 1. Send to Cloudinary
      const response = await fetch(
        `https://api.cloudinary.com/v1_1/dpvodcwvu/image/upload`, 
        { method: 'POST', body: formData }
      );
      
      const data = await response.json();
      if (!data.secure_url) throw new Error(data.error?.message || "Cloudinary failed");

      const downloadURL = data.secure_url;

      // 2. Prepare the update for both Firebase and UI
      const docRef = doc(db, "global_solutions", `day_${currentDay}`);
      const updatedData = { ...globalSolutions, [`cr-${crIndex}`]: downloadURL };
      
      // 3. Save to Firebase
      await setDoc(docRef, updatedData, { merge: true });
      
      // 4. Update the local screen memory
      setGlobalSolutions(updatedData);
      
      window.alert(`✅ Solution for CR ${crIndex + 1} (Day ${selectedMission.dayNumber}) saved successfully!`);
      
    } catch (error) {
      console.error("Upload failed:", error);
      window.alert(`❌ Upload Error: ${error.message}`);
    } finally {
      setIsUploading(false);
      e.target.value = ""; 
    }
  };

  // Handle the Admin Image Deletion
  const handleImageDelete = async (crIndex) => {
    const currentDay = selectedMission?.contentDayNumber;
    if (!currentDay) return;

    // Safety confirmation
    const confirmDelete = window.confirm(`Are you sure you want to delete the solution for CR ${crIndex + 1}?`);
    if (!confirmDelete) return;

    try {
      const docRef = doc(db, "global_solutions", `day_${currentDay}`);

      // 1. Remove the specific key from Firebase
      await updateDoc(docRef, {
        [`cr-${crIndex}`]: deleteField()
      });

      // 2. Update local UI state
      setGlobalSolutions(prev => {
        const updated = { ...prev };
        delete updated[`cr-${crIndex}`];
        return updated;
      });

      window.alert("🗑️ Solution deleted successfully.");
    } catch (error) {
      console.error("Delete failed:", error);
      window.alert(`❌ Delete Error: ${error.message}`);
    }
  };

  const enrichedMissions = useMemo(() => {
    return missions.map((mission) => {
      const saved = missionState[mission.dayNumber] || {}
      return { ...mission, status: getMissionStatus(getDateKey(mission.date), Boolean(saved.completed), todayKey) }
    })
  }, [missions, missionState, todayKey])

  const weeks = useMemo(() => {
    const weekMap = new Map()
    enrichedMissions.forEach((mission) => {
      const weekStart = getWeekStart(mission.date)
      const weekKey = getDateKey(weekStart)
      if (!weekMap.has(weekKey)) weekMap.set(weekKey, { key: weekKey, startDate: weekStart, label: formatWeekRange(weekStart), missions: [] })
      weekMap.get(weekKey).missions.push(mission)
    })
    return Array.from(weekMap.values())
      .sort((a, b) => a.startDate - b.startDate)
      .map((week) => ({
        ...week,
        slots: WEEKDAY_LABELS.map((_, weekdayIndex) => week.missions.find((mission) => toDateOnly(mission.date).getDay() === weekdayIndex) || null),
      }))
  }, [enrichedMissions])

  const currentRealWeekIndex = useMemo(() => {
      let idx = 0; 
      weeks.forEach((w, i) => {
          if (w.key <= todayKey) idx = i;
      });
      return idx;
  }, [weeks, todayKey]);

  const validWeekIndex = Math.max(0, weeks.findIndex((w) => w.key === selectedWeekKey));
  const activeWeekIndex = Math.min(validWeekIndex, currentRealWeekIndex);
  const selectedWeek = weeks[activeWeekIndex];

  const goToPrevWeek = () => {
      if (activeWeekIndex > 0) setSelectedWeekKey(weeks[activeWeekIndex - 1].key);
  }
  const goToNextWeek = () => {
      if (activeWeekIndex < currentRealWeekIndex) setSelectedWeekKey(weeks[activeWeekIndex + 1].key);
  }

  useEffect(() => {
    if (!selectedWeek) return
    const availableDayNumbers = selectedWeek.slots.filter(Boolean).map((mission) => mission.dayNumber)
    if (availableDayNumbers.includes(selectedDay)) return
    
    const fallbackMission = selectedWeek.slots.find((mission) => mission && getDateKey(mission.date) === todayKey) || selectedWeek.slots.find(Boolean)
    if (fallbackMission) setSelectedDay(fallbackMission.dayNumber)
  }, [selectedWeek, selectedDay, todayKey])

  // --- INITIALIZE MISSION FIRST ---
  const selectedMission = selectedWeek?.slots.find((mission) => mission?.dayNumber === selectedDay) || selectedWeek?.slots.find(Boolean) || enrichedMissions[0]
  const selectedMissionState = missionState[selectedMission?.dayNumber] || { completed: false, crRemarks1: '', crRemarks2: '', vaRemarks1: '', vaRemarks2: '', rcRemarks1: '', rcRemarks2: '', pyqAnswers: {}, pyqTimers: {} }

  const completionDeadline = selectedMissionState.completionEditUntil
  const completionNow = useTrackingClock([completionDeadline])
  const completionLocked = isTrackingLocked({
    value: selectedMissionState.completed,
    editUntil: completionDeadline,
  }, completionNow)

  const contentDayNumber = selectedMission?.contentDayNumber
  useEffect(() => {
    if (!contentDayNumber) return
    let cancelled = false
    setOpenSolution(null)
    setGlobalSolutions({})

    getDoc(doc(db, 'global_solutions', `day_${contentDayNumber}`))
      .then((snap) => {
        if (!cancelled) setGlobalSolutions(snap.data() ?? {})
      })
      .catch((error) => {
        console.error('Could not load CR solutions:', error)
      })

    return () => { cancelled = true }
  }, [contentDayNumber, selectedMission?.dayNumber])

  const totalDays = missions.length
  const daysLeft = Math.max(0, getCalendarDaysBetween(todayKey, CAT_2027_TARGET_DATE))
  const completedCount = enrichedMissions.filter((mission) => mission.status === 'completed').length;
  const missedCount = enrichedMissions.filter((mission) => mission.status === 'missed').length;
  const pendingCount = totalDays - completedCount
  const timelineFormatter = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  })
  const timeline = timelineFormatter.formatRange(
    toDateOnly(`${CAT_2027_PLAN_START_DATE}T00:00:00`),
    toDateOnly(`${CAT_2027_TARGET_DATE}T00:00:00`),
  )

  const updateField = (field, value) => {
    if (!selectedMission) return
    onMissionUpdate(selectedMission.dayNumber, { [field]: value })
  }

  const handleFindMissed = () => {
    const firstMissed = enrichedMissions.find(m => m.status === 'missed')
    if (firstMissed) {
       setSelectedWeekKey(getDateKey(getWeekStart(firstMissed.date)))
       setSelectedDay(firstMissed.dayNumber)
    }
  }

  useEffect(() => {
    if (!activePyq || timeLeft <= 0 || isSubmitted) return;
    const timer = setInterval(() => setTimeLeft(prev => prev - 1), 1000);
    return () => clearInterval(timer);
  }, [activePyq, timeLeft, isSubmitted]);

  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const checkIsCorrect = (q, indexOrValue) => {
    if (q.options && q.options.length > 0) {
      const ansStr = String(q.correctAnswer).replace(/[^\d]/g, '');
      return parseInt(ansStr) === (parseInt(indexOrValue) + 1);
    } else {
      return String(q.correctAnswer).trim().toLowerCase() === String(indexOrValue).trim().toLowerCase();
    }
  }

  const openPyqModal = (type, index) => {
    let preloadedAnswers = {};
    let allSubmitted = false;
    const savedAnswers = selectedMissionState.pyqAnswers || {};
    const savedTimers = selectedMissionState.pyqTimers || {}; 

    if (type === 'VA') {
      const globalIndex = ((selectedMission.dayNumber - 1) * 2 + index) % vaQuestions.length;
      const q = vaQuestions[globalIndex];
      setActivePyq({ type: 'VA', data: q });

      if (savedAnswers[q.id]) {
          preloadedAnswers[0] = savedAnswers[q.id].selected;
          allSubmitted = true;
      }
      setTimeLeft(savedTimers[q.id] !== undefined ? savedTimers[q.id] : 3 * 60);

    } else {
      const globalIndex = ((selectedMission.dayNumber - 1) * 1 + index) % rcSets.length; 
      const set = rcSets[globalIndex];
      setActivePyq({ type: 'RC', data: set });

      let anySaved = false;
      set.questions.forEach((q, i) => {
          if (savedAnswers[q.id]) {
              preloadedAnswers[i] = savedAnswers[q.id].selected;
              anySaved = true;
          }
      });
      if (anySaved) allSubmitted = true;
      
      setTimeLeft(savedTimers[set.passage] !== undefined ? savedTimers[set.passage] : 10 * 60);
    }
    
    setCurrentQIndex(0);
    setUserAnswers(preloadedAnswers);
    setIsSubmitted(allSubmitted);
  }

  const closePyqModal = () => {
    if (activePyq && !isSubmitted) {
      const testKey = activePyq.type === 'VA' ? activePyq.data.id : activePyq.data.passage;
      updateField('pyqTimers', { [testKey]: timeLeft });
    }
    setActivePyq(null);
  }

  const handleOptionSelect = (val) => {
    if (isSubmitted) return;
    setUserAnswers(prev => ({ ...prev, [currentQIndex]: val }));
  }

  const handlePyqSubmit = () => {
      if (isSubmitted) return;
      const newAnswers = {};
      
      if (activePyq.type === 'VA') {
          const q = activePyq.data;
          if (userAnswers[0] !== undefined && userAnswers[0] !== '') {
              newAnswers[q.id] = { selected: userAnswers[0], isCorrect: checkIsCorrect(q, userAnswers[0]) };
          }
      } else {
          activePyq.data.questions.forEach((q, i) => {
              if (userAnswers[i] !== undefined && userAnswers[i] !== '') {
                  newAnswers[q.id] = { selected: userAnswers[i], isCorrect: checkIsCorrect(q, userAnswers[i]) };
              }
          });
      }

      if (Object.keys(newAnswers).length) updateField('pyqAnswers', newAnswers);
      setIsSubmitted(true);
  }

  useEffect(() => {
    if (pendingTestLaunch) {
      const mission = missions.find(m => m.dayNumber === pendingTestLaunch.dayNum)
      if (mission) setSelectedWeekKey(getDateKey(getWeekStart(mission.date)))
      setSelectedDay(pendingTestLaunch.dayNum)
      setLaunchQueue({ type: pendingTestLaunch.type, index: pendingTestLaunch.index })
      if (setPendingTestLaunch) setPendingTestLaunch(null)
    }
  }, [pendingTestLaunch, missions, setPendingTestLaunch])

  useEffect(() => {
    if (launchQueue && selectedMission && selectedMission.dayNumber === selectedDay) {
       openPyqModal(launchQueue.type, launchQueue.index)
       setLaunchQueue(null)
    }
  }, [selectedMission, selectedDay, launchQueue])

  if (!selectedMission) return null

  let currentQuestion = null;
  let questionsCount = 1;
  if (activePyq) {
      if (activePyq.type === 'VA') currentQuestion = activePyq.data;
      else {
          currentQuestion = activePyq.data.questions[currentQIndex];
          questionsCount = activePyq.data.questions.length;
      }
  }

  return (
    <>
      <style>{`
        .dashboard-grid {
            display: grid;
            grid-template-areas: "stats calendar" "reading practice";
            grid-template-columns: 1fr 1.8fr; 
            grid-template-rows: auto minmax(0, 1fr); gap: 15px; min-height: 100%;
        }

        .stats-container { grid-area: stats; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; position: relative; }
        .stat-card { padding: 8px; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; }
        .stat-value { font-size: 1.4rem; font-family: var(--font-sketch); font-weight: bold; line-height: 1; margin-bottom: 2px; }
        .stat-label { font-size: 0.6rem; text-transform: uppercase; opacity: 0.7; }
        .clickable-stat { grid-column: span 2; background-color: #FFF5F5; cursor: pointer; border: 2px dashed rgba(231, 76, 60, 0.4); }
        .clickable-stat:hover { background-color: #FFEBEB; border-style: solid; border-color: var(--highlight-red); }

        .info-toggle-btn {
            position: absolute; 
            top: 6px; 
            right: 6px; 
            width: 22px; 
            height: 22px;
            border-radius: 50%; 
            background: var(--main-charcoal); 
            color: var(--base-cream); 
            border: 2px solid var(--base-cream); 
            font-family: var(--font-sketch);
            font-weight: bold; 
            font-size: 0.85rem; 
            cursor: pointer; 
            z-index: 100;
            display: flex; 
            align-items: center; 
            justify-content: center;
            transition: background-color 0.2s, color 0.2s, border-color 0.2s; 
        }
        .info-toggle-btn:hover { 
            background: var(--highlight-red); 
            border-color: var(--highlight-red); 
            color: white; 
        }

        .info-panel-overlay {
            position: absolute; top: 0; left: 0; width: 100%; height: 100%;
            background: var(--base-cream); 
            z-index: 90; padding: 15px; border-radius: 15px;
            border: 2px solid var(--highlight-blue); display: flex;
            flex-direction: column; justify-content: center;
            animation: infoFadeIn 0.2s ease forwards;
            box-shadow: inset 0 0 20px rgba(0,0,0,0.05); 
        }
        @keyframes infoFadeIn { from { opacity: 0; } to { opacity: 1; } }

        .calendar-container { grid-area: calendar; padding: 10px 15px; display: flex; flex-direction: column; justify-content: space-between; }
        .week-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;}
        .week-nav-btn { background: none; border: none; font-family: var(--font-sketch); font-size: 0.9rem; color: var(--highlight-blue); cursor: pointer; font-weight: bold; padding: 5px; transition: opacity 0.2s;}
        .week-nav-btn:hover:not(:disabled) { opacity: 0.7; }
        .week-nav-btn:disabled { opacity: 0.2; cursor: not-allowed; color: var(--main-charcoal); }

        .days-row { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px; flex-grow: 1;}
        .day-box {
            background: var(--base-cream); border-radius: 10px; display: flex; flex-direction: column; align-items: center; justify-content: center;
            box-shadow: inset 2px 2px 5px var(--shadow-light), inset -2px -2px 5px var(--shadow-dark); border: 2px solid transparent; position: relative; padding: 5px 0;
            transition: all 0.2s; cursor: pointer;
        }
        .day-box:hover { transform: translateY(-1px); box-shadow: inset 1px 1px 3px var(--shadow-light), inset -1px -1px 3px var(--shadow-dark); }
        .day-box.active { background: var(--highlight-lavender); color: #fff; box-shadow: 3px 3px 0px rgba(0,0,0,0.1); transform: translateY(-2px); }
        .day-box.missed-alert { border-color: var(--highlight-red); background: #FFF5F5; }
        .day-box.upcoming { border: 1px dashed rgba(0,0,0,0.2); opacity: 0.8; }
        .day-box .day-name { font-size: 0.65rem; text-transform: uppercase; }
        .day-box .day-num { font-size: 1.2rem; font-weight: 600; margin: -2px 0;}
        .day-indicator { font-size: 0.7rem; font-weight: 600; font-family: var(--font-sketch); position: absolute; bottom: 4px; }

        .reading-container { grid-area: reading; overflow-y: auto; padding-right: 5px; }
        .panel-title { font-family: var(--font-sketch); font-size: 1.2rem; border-bottom: 2px dashed rgba(0,0,0,0.2); padding-bottom: 10px; margin: 0 0 15px 0; display: flex; justify-content: space-between; align-items: center;}
        
        .done-btn {
            background: transparent; color: var(--main-charcoal); border: 2px solid var(--main-charcoal); border-radius: 8px; padding: 4px 12px; font-family: var(--font-sketch); font-size: 0.8rem; font-weight: bold; cursor: pointer; transition: all 0.2s; box-shadow: 2px 2px 0px var(--main-charcoal);
        }
        .done-btn:hover:not(:disabled) { transform: translate(-1px, -1px); box-shadow: 3px 3px 0px var(--main-charcoal); }
        .done-btn.completed { background: var(--highlight-green); color: white; border-color: var(--highlight-green); box-shadow: none; transform: none; }
        .done-btn:disabled { opacity: 0.3; cursor: not-allowed; box-shadow: none; border-style: dashed; }

        .reading-item { margin-bottom: 15px; }
        .reading-item h4 { margin: 0 0 2px 0; font-size: 1rem; }
        .hover-title { color: var(--main-charcoal); text-decoration: none; transition: color 0.2s; }
        .hover-title:hover { color: var(--highlight-blue) !important; text-decoration: underline !important; }
        .practice-link { color: var(--hover-peach); text-decoration: none; transition: color 0.2s; cursor: pointer; font-weight: bold; display: flex; justify-content: space-between;}
        .practice-link:hover { color: var(--highlight-blue) !important; text-decoration: underline !important; }

        /* CR SOLUTION ACCORDION STYLES */
        .solution-upload-label { font-size: 0.65rem; background: var(--main-charcoal); color: white; padding: 4px 8px; border-radius: 4px; cursor: pointer; float: right; margin-top: -3px; transition: background 0.2s;}
        .solution-upload-label:hover { background: var(--highlight-blue); }
        .solution-toggle-btn { background: rgba(0,0,0,0.03); border: 1px dashed rgba(0,0,0,0.15); width: 100%; padding: 8px; margin-top: 10px; border-radius: 6px; font-family: var(--font-sans); font-size: 0.75rem; font-weight: bold; cursor: pointer; transition: all 0.2s; color: var(--main-charcoal); }
        .solution-toggle-btn:hover { background: rgba(0,0,0,0.08); border-color: rgba(0,0,0,0.3); }
        .solution-image-container { margin-top: 10px; border-radius: 8px; overflow: hidden; border: 2px solid rgba(0,0,0,0.1); animation: slideDown 0.3s ease-out forwards; transform-origin: top; }
        .solution-image-container img { width: 100%; display: block; }
        @keyframes slideDown { from { transform: scaleY(0); opacity: 0; } to { transform: scaleY(1); opacity: 1; } }

        .practice-container { grid-area: practice; display: flex; flex-direction: column; overflow-y: auto; padding-right: 5px; }
        .practice-cards-wrapper { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; flex-grow: 1; padding-bottom: 5px; }
        .task-card {
            background: #FFFCF7; border: 1px solid rgba(0,0,0,0.05); border-radius: 10px; padding: 12px 15px; box-shadow: 2px 2px 8px rgba(0,0,0,0.03); position: relative; display: flex; flex-direction: column; transition: transform 0.3s;
        }
        .task-card:hover { transform: rotate(0.5deg) scale(1.01); }
        .task-card::after { content: ''; position: absolute; top: -4px; left: 50%; transform: translateX(-50%) rotate(-2deg); width: 30px; height: 10px; background: rgba(255, 154, 139, 0.4); border: 1px solid rgba(0,0,0,0.05); }
        .task-card label { font-family: var(--font-sans); font-weight: 600; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 5px; color: var(--hover-peach); }
        .notebook-input { width: 100%; height: 44px; background-color: transparent; border: none; background-image: linear-gradient(transparent, transparent 21px, rgba(0,0,0,0.08) 21px, rgba(0,0,0,0.08) 22px, transparent 22px); background-size: 100% 22px; line-height: 22px; font-family: var(--font-sketch); font-size: 1rem; color: var(--main-charcoal); resize: none; outline: none; }

        /* MODAL STYLES */
        .pyq-modal-overlay {
            position: fixed; inset: 0; background: rgba(0,0,0,0.6); backdrop-filter: blur(5px); display: flex; justify-content: center; align-items: center; z-index: 9999;
        }
        .pyq-modal-content {
            background: var(--base-cream); border-radius: 16px; padding: 25px 35px; position: relative;
            display: flex; flex-direction: column; box-shadow: 0 10px 30px rgba(0,0,0,0.2);
            transition: all 0.3s ease;
        }
        .pyq-modal-content.rc-mode { width: 95%; max-width: 1200px; height: 90vh; }
        .pyq-modal-content.va-mode { width: 95%; max-width: 800px; max-height: 85vh; }
        
        .pyq-modal-header {
            position: relative; display: flex; justify-content: space-between; align-items: center;
            gap: 8px; border-bottom: 2px dashed var(--main-charcoal); padding: 0 40px 10px 0;
        }
        .pyq-modal-header h2 { min-width: 0; overflow-wrap: anywhere; }
        .pyq-modal-header .pyq-close-btn { position: absolute; top: 0; right: 0; }
        .pyq-body { display: flex; flex-direction: column; gap: 30px; overflow: hidden; flex: 1; margin-top: 15px; min-height: 0; }
        .rc-mode .pyq-body { flex-direction: row; }
        .pyq-controls { display: flex; gap: 10px; margin-top: auto; padding-top: 20px; border-top: 2px dashed #8884; }
        .pyq-passage-pane { flex: 1; overflow-y: auto; padding-right: 20px; border-right: 2px dashed rgba(0,0,0,0.2); }
        .pyq-question-pane { flex: 1; overflow-y: auto; padding-right: 10px; display: flex; flex-direction: column; }
        
        .pyq-close-btn {
            background: var(--highlight-red); color: white; border: none; border-radius: 50%;
            width: 30px; height: 30px; font-weight: bold; cursor: pointer; transition: transform 0.2s;
            display: flex; align-items: center; justify-content: center;
        }
        .pyq-close-btn:hover { transform: scale(1.1); }
        
        .pyq-option-btn {
            display: block; width: 100%; text-align: left; padding: 12px 15px; border-radius: 8px; 
            transition: all 0.2s; color: var(--main-charcoal); font-size: 0.95rem; line-height: 1.4;
            white-space: pre-wrap; word-break: break-word; margin-bottom: 10px;
        }
        .pyq-option-btn:hover:not(:disabled) { transform: translateX(5px); }
        
        .secondary-btn {
            background: transparent; border: 2px dashed var(--main-charcoal); padding: 8px 16px; border-radius: 8px; cursor: pointer; font-family: var(--font-sketch); font-weight: bold; transition: all 0.2s;
        }
        .secondary-btn:hover:not(:disabled) { background: var(--hover-peach); color: white; border-style: solid; border-color: transparent; }
        .secondary-btn:disabled { opacity: 0.3; cursor: not-allowed; }

        @media (max-width: 900px) {
            .dashboard-grid {
                grid-template-columns: minmax(0, 1fr);
                grid-template-rows: auto;
                grid-template-areas: "stats" "calendar" "reading" "practice";
                min-height: auto;
                gap: 10px;
            }
            .stats-container { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
            .stat-card { min-width: 0; }
            .info-panel-overlay { overflow-y: auto; justify-content: flex-start; padding: 9px 24px 9px 9px; }
            .calendar-container { padding-inline: 8px; }
            .week-header { gap: 6px; text-align: center; }
            .week-nav-btn { flex: 0 0 auto; font-size: .8rem; }
            .days-row { gap: 3px; }
            .day-box { min-height: 60px; padding-bottom: 16px; }
            .day-box .day-name { font-size: .55rem; }
            .day-box .day-num { font-size: 1.1rem; }
            .day-indicator { max-width: 100%; font-size: .55rem; line-height: 1; text-align: center; overflow-wrap: anywhere; }
            .reading-container, .practice-container { overflow: visible; padding-right: 15px; overflow-wrap: anywhere; }
            .practice-cards-wrapper { grid-template-columns: minmax(0, 1fr); }
            .task-card { grid-column: span 1 !important; min-width: 0; }
            .panel-title { flex-wrap: wrap; gap: 6px; }

            .pyq-modal-content.rc-mode, .pyq-modal-content.va-mode {
                padding: 12px;
                max-height: calc(100dvh - 16px);
                height: auto;
                overflow-y: auto;
            }
            .pyq-modal-header {
                position: sticky; z-index: 2; top: -12px; padding-block: 8px;
                background: var(--base-cream);
            }
            .pyq-modal-header .pyq-close-btn { top: 4px; }
            .pyq-body, .rc-mode .pyq-body { flex: 0 0 auto; flex-direction: column; gap: 12px; overflow: visible; }
            .pyq-controls { flex-wrap: wrap; }
            .pyq-controls .done-btn { flex-basis: 100% !important; }
            .pyq-passage-pane, .pyq-question-pane { flex: 0 0 auto; overflow: visible; overflow-wrap: anywhere; width: 100%; padding: 0; }
            .pyq-passage-pane { padding-bottom: 10px; border-right: 0; border-bottom: 2px dashed #8885; }
        }
      `}</style>

      <div className="dashboard-grid">
        <div className="stats-container">
            {/* THE FIX: Info Button Text is now fully dynamic and accurate! */}
            {showStatsInfo && (
                <div className="info-panel-overlay" onClick={() => setShowStatsInfo(false)}>
                    <div style={{ fontSize: '0.8rem', lineHeight: '1.5', color: 'var(--main-charcoal)', textAlign: 'left', fontFamily: 'var(--font-sans)' }}>
                        <div style={{ marginBottom: '6px' }}><strong style={{ color: 'var(--highlight-blue)' }}>🗓 Timeline:</strong> {timeline} (tentative exam date).</div>
                        <div style={{ marginBottom: '6px' }}><strong style={{ color: 'var(--highlight-blue)' }}>⏳ Days Left:</strong> Days until the tentative CAT 2027 date.</div>
                        <div style={{ marginBottom: '6px' }}><strong style={{ color: 'var(--highlight-blue)' }}>🎯 Pending:</strong> {totalDays} days minus completions.</div>
                        <div><strong style={{ color: 'var(--highlight-red)' }}>⚠️ Missed:</strong> Past days not marked ✓ DONE.</div>
                    </div>
                </div>
            )}

            <div className="stat-card island sketch-border"><div className="stat-value" style={{color: '#E74C3C'}}>{daysLeft}</div><div className="stat-label">Days Left</div></div>
            
            <div className="stat-card island sketch-border" style={{ position: 'relative' }}>
                <button 
                    className="info-toggle-btn" 
                    onClick={(e) => { e.stopPropagation(); setShowStatsInfo(!showStatsInfo); }}
                    title="How is this calculated?"
                >
                    {showStatsInfo ? 'X' : 'i'}
                </button>
                <div className="stat-value">{totalDays}</div>
                <div className="stat-label">Total Days</div>
            </div>

            <div className="stat-card island sketch-border"><div className="stat-value" style={{color: '#27AE60'}}>{completedCount}</div><div className="stat-label">Completed</div></div>
            <div className="stat-card island sketch-border"><div className="stat-value" style={{color: '#3498DB'}}>{pendingCount}</div><div className="stat-label">Pending</div></div>
            <div className="stat-card island sketch-border clickable-stat" onClick={handleFindMissed}><div className="stat-value" style={{color: '#E74C3C'}}>{missedCount}</div><div className="stat-label">Days Missed (Click to view)</div></div>
        </div>

        <div className="calendar-container island sketch-border">
            <div className="week-header">
                <button onClick={goToPrevWeek} disabled={activeWeekIndex === 0} className="week-nav-btn">&larr; Prev Week</button>
                <span style={{fontFamily: 'var(--font-sketch)', display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
                    <span>Week {activeWeekIndex + 1} // {selectedWeek?.label}</span>
                </span>
                <button onClick={goToNextWeek} style={{ visibility: activeWeekIndex >= currentRealWeekIndex ? 'hidden' : 'visible' }} className="week-nav-btn">Next Week &rarr;</button>
            </div>
            
            <div className="days-row">
                {selectedWeek?.slots.map((mission, index) => {
                    if (!mission) return <div key={`empty-${index}`} className="day-box pending" style={{border: '1px dashed rgba(0,0,0,0.1)'}}><div className="day-name">{WEEKDAY_LABELS[index]}</div><div className="day-num">{addDays(selectedWeek.startDate, index).getDate()}</div><div className="day-indicator" style={{ opacity: 0.4 }}>-</div></div>
                    const isSelected = selectedDay === mission.dayNumber
                    let statusClass = isSelected ? 'active' : (mission.status === 'completed' ? 'completed' : (mission.status === 'missed' ? 'missed-alert' : (mission.status === 'upcoming' ? 'upcoming' : 'pending')))
                    let indicatorLabel = (mission.status === 'active' || getDateKey(mission.date) === todayKey) ? 'Today' : (mission.status === 'upcoming' ? 'Upcoming' : mission.status)
                    return (
                        <div key={mission.dayNumber} className={`day-box ${statusClass}`} onClick={() => setSelectedDay(mission.dayNumber)}>
                            <div className="day-name">{WEEKDAY_LABELS[index]}</div>
                            <div className="day-num">{new Date(mission.date).getDate()}</div>
                            <div className="day-indicator" style={{color: mission.status === 'missed' && !isSelected ? '#E74C3C' : 'inherit'}}>{indicatorLabel}</div>
                        </div>
                    )
                })}
            </div>
        </div>

        <div className="reading-container island sketch-border">
            <h2 className="panel-title">
                <span>Reading <span style={{opacity: 0.6, fontSize: '0.85rem'}}>Day {selectedMission.dayNumber}</span></span>
                <span className="tracking-control daily-completion" data-tracking-locked={completionLocked} data-tracking-tone="correct">
                  <button type="button" disabled={completionLocked} aria-pressed={Boolean(selectedMissionState.completed)}
                    onClick={() => updateField('completed', !selectedMissionState.completed)}
                    className="done-btn tracking-value">
                    {selectedMissionState.completed ? '✓ DONE' : 'MARK AS DONE'}
                  </button>
                  {selectedMissionState.completed && <small className="tracking-status">
                    {completionLocked ? 'Locked' : '10-second edit window'}
                  </small>}
                </span>
            </h2>
            {selectedMission.articles?.map((article, index) => (
                <div className="reading-item" key={index}>
                    <h4 style={{ margin: '0 0 2px 0', fontSize: '1rem' }}><a href={article.url} target="_blank" rel="noreferrer" className="hover-title" style={{ color: 'var(--main-charcoal)', textDecoration: 'none' }}>{index + 1}. {article.title}</a></h4>
                    <span style={{ fontSize: '0.8rem', opacity: 0.6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{article.source || 'Reading Assignment'}</span>
                </div>
            ))}
            {(!selectedMission.articles || selectedMission.articles.length === 0) && <p style={{opacity: 0.6, fontStyle: 'italic', fontSize: '0.9rem'}}>No reading assigned for today.</p>}
        </div>

        <div className="practice-container island sketch-border">
            <h2 className="panel-title">Practice Workspace <span>CR / VA / RC</span></h2>
            <div className="practice-cards-wrapper">
               {[0, 1].map((index) => {
                    const q = selectedMission.crQuestions?.[index];
                    const solutionUrl = globalSolutions[`cr-${index}`];
                    const isAccordionOpen = openSolution === `cr-${index}`;

                    return (
                        <div className="task-card" key={`cr-${index}`}>
                            <label style={{ display: 'block' }}>
                                {q?.url ? <a href={q.url} target="_blank" rel="noreferrer" className="practice-link" style={{ display: 'inline-block' }}>CR {index + 1}: {q?.source || 'GMAT CLUB'} &#8599;</a> : `CR ${index + 1}: ${q?.source || 'GMAT CLUB'}`}
                                
                                {/* HIDDEN ADMIN UPLOAD TOOL */}
                                {isAdmin && (
                                    <>
                                        <label htmlFor={`upload-cr-${index}`} className="solution-upload-label">
                                            {isUploading ? '...' : '+ Upload'}
                                        </label>
                                        <input 
                                            type="file" 
                                            id={`upload-cr-${index}`} 
                                            style={{ display: 'none' }} 
                                            accept="image/*"
                                            onChange={(e) => handleImageUpload(e, index)}
                                            disabled={isUploading}
                                        />
                                    </>
                                )}
                            </label>
                            
                           <textarea 
        className="notebook-input" 
        placeholder="Add Remarks..." 
        value={index === 0 ? selectedMissionState.crRemarks1 : selectedMissionState.crRemarks2} 
        onChange={(e) => updateField(index === 0 ? 'crRemarks1' : 'crRemarks2', e.target.value)} 
    />

    {/* THE TOGGLE BUTTON & DELETE OPTION */}
    {solutionUrl && (
        <>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '10px' }}>
                <button 
                    className="solution-toggle-btn" 
                    onClick={() => setOpenSolution(isAccordionOpen ? null : `cr-${index}`)}
                    style={{ flex: 1, marginTop: 0 }} 
                >
                    {isAccordionOpen ? "Hide Mayank's Solution ▲" : "View Mayank's Solution ▼"}
                </button>

                {/* Trash Icon: Only visible to you as Admin */}
                {isAdmin && (
                    <button 
                        onClick={() => handleImageDelete(index)}
                        title="Delete Solution"
                        style={{ 
                            background: '#FFF5F5', 
                            border: '1px solid #E74C3C', 
                            borderRadius: '6px', 
                            padding: '6px 10px', 
                            cursor: 'pointer',
                            fontSize: '1rem',
                            transition: 'all 0.2s'
                        }}
                    >
                        🗑️
                    </button>
                )}
            </div>

            {isAccordionOpen && (
                <div 
                    className="solution-image-container" 
                    style={{ cursor: 'zoom-in' }} 
                    onClick={() => setFullScreenImage(solutionUrl)}
                >
                    <img src={solutionUrl} alt={`CR ${index + 1} Logic Breakdown`} loading="lazy" />
                    <div style={{ fontSize: '0.65rem', textAlign: 'center', padding: '8px', opacity: 0.6, fontFamily: 'var(--font-sketch)' }}>
                        Click to enlarge logic breakdown
                    </div>
                </div>
            )}
        </>
    )}
                        </div>
                    )
                })}
                {[0, 1].map((index) => {
                    const globalIndex = ((selectedMission.dayNumber - 1) * 2 + index) % vaQuestions.length;
                    const q = vaQuestions[globalIndex];
                    const saved = (selectedMissionState.pyqAnswers || {})[q.id];
                    const indicator = saved ? (saved.isCorrect ? '✅' : '❌') : '';
                    return (
                        <div className="task-card" key={`va-${index}`}>
                            <label><span className="practice-link" onClick={() => openPyqModal('VA', index)}><span>VA {index + 1}: CAT PYQ &#8599;</span><span style={{ fontSize: '0.9rem' }}>{indicator}</span></span></label>
                            <textarea className="notebook-input" placeholder="Add Remarks..." value={index === 0 ? selectedMissionState.vaRemarks1 : selectedMissionState.vaRemarks2} onChange={(e) => updateField(index === 0 ? 'vaRemarks1' : 'vaRemarks2', e.target.value)} />
                        </div>
                    )
                })}
                {[0].map((index) => {
                    const globalIndex = ((selectedMission.dayNumber - 1) * 1 + index) % rcSets.length;
                    const set = rcSets[globalIndex];
                    const attempts = set.questions.map(q => (selectedMissionState.pyqAnswers || {})[q.id]).filter(Boolean);
                    const score = attempts.filter(a => a.isCorrect).length;
                    const indicator = attempts.length > 0 ? `<Score: ${score}/${set.questions.length}>` : '';
                    return (
                        <div className="task-card" key={`rc-${index}`} style={{ gridColumn: 'span 2' }}>
                            <label><span className="practice-link" onClick={() => openPyqModal('RC', index)}><span>RC PASSAGE: {set.questions[0].id.split('-')[0]} {set.questions[0].id.split('-')[1]} &#8599;</span><span style={{ color: 'var(--highlight-green)', fontSize: '0.85rem' }}>{indicator}</span></span></label>
                            <textarea className="notebook-input" placeholder="Add Remarks..." value={index === 0 ? selectedMissionState.rcRemarks1 : selectedMissionState.rcRemarks2} onChange={(e) => updateField(index === 0 ? 'rcRemarks1' : 'rcRemarks2', e.target.value)} />
                        </div>
                    )
                })}
            </div>
        </div>
      </div>

      {activePyq && (
        <div className="pyq-modal-overlay" onClick={closePyqModal}>
            <div className={`island sketch-border pyq-modal-content ${activePyq.type === 'RC' ? 'rc-mode' : 'va-mode'}`} onClick={(e) => e.stopPropagation()}>
                <div className="pyq-modal-header">
                    <button type="button" className="pyq-close-btn" onClick={closePyqModal} aria-label="Close test">X</button>
                    <h2 style={{ margin: 0, color: 'var(--highlight-blue)' }}>{activePyq.type === 'RC' ? `RC Passage (${currentQIndex + 1} of ${questionsCount})` : currentQuestion.id}</h2>
                    <div style={{ fontSize: '1.4rem', fontWeight: 'bold', fontFamily: 'var(--font-sketch)', color: timeLeft <= 60 && !isSubmitted ? 'var(--highlight-red)' : 'var(--main-charcoal)', animation: timeLeft <= 60 && !isSubmitted ? 'pulse 1s infinite' : 'none' }}>{isSubmitted ? '🏁' : '⏱'} {formatTime(timeLeft)}</div>
                </div>
                <div className="pyq-body">
                    {activePyq.type === 'RC' && (<div className="pyq-passage-pane"><div style={{ lineHeight: '1.8', fontSize: '0.95rem', whiteSpace: 'pre-wrap', color: 'var(--main-charcoal)' }}>{activePyq.data.passage}</div></div>)}
                    <div className="pyq-question-pane">
                        
                        <div style={{ fontSize: '1.1rem', fontWeight: 'bold', marginBottom: '20px' }}>
                            {cleanQuestionText(currentQuestion.question).split(/(?=\b[1-9]\.\s)/).map((sentence, index) => (
                                <p key={index} style={{ margin: '0 0 10px 0', lineHeight: '1.6' }}>
                                    {sentence}
                                </p>
                            ))}
                        </div>
                        
                        {currentQuestion.options && currentQuestion.options.length > 0 ? (
                            <div style={{ display: 'block', marginBottom: '20px' }}>
                                {currentQuestion.options.map((opt, i) => {
                                    const isSelected = userAnswers[currentQIndex] === i;
                                    const isCorrect = checkIsCorrect(currentQuestion, i);
                                    let bg = 'transparent'; let border = '2px solid rgba(0,0,0,0.1)';
                                    if (isSubmitted) { if (isCorrect) { bg = 'rgba(39, 174, 96, 0.15)'; border = '2px solid var(--highlight-green)'; } else if (isSelected) { bg = 'rgba(231, 76, 60, 0.15)'; border = '2px solid var(--highlight-red)'; } } else if (isSelected) { bg = 'rgba(52, 152, 219, 0.15)'; border = '2px solid var(--highlight-blue)'; }
                                    return ( <button key={i} onClick={() => handleOptionSelect(i)} className="pyq-option-btn" style={{ border, background: bg, cursor: isSubmitted ? 'default' : 'pointer' }} disabled={isSubmitted}><strong>Option {i + 1}:</strong> {opt}</button> )
                                })}
                            </div>
                        ) : (
                            <div style={{ marginBottom: '20px' }}>
                                <input type="text" className="notebook-input" placeholder="Type your answer (e.g., 2143)..." value={userAnswers[currentQIndex] || ''} onChange={(e) => handleOptionSelect(e.target.value)} disabled={isSubmitted} style={{ borderBottom: '2px solid var(--main-charcoal)', padding: '10px' }} />
                                {isSubmitted && ( <p style={{ color: checkIsCorrect(currentQuestion, userAnswers[currentQIndex]) ? 'var(--highlight-green)' : 'var(--highlight-red)', fontWeight: 'bold', marginTop: '10px' }}>Correct Answer: {currentQuestion.correctAnswer}</p> )}
                            </div>
                        )}
                        <div className="pyq-controls">
                            {activePyq.type === 'RC' && ( <> <button className="secondary-btn" onClick={() => setCurrentQIndex(p => p - 1)} disabled={currentQIndex === 0}>&larr; Prev</button> <button className="secondary-btn" onClick={() => setCurrentQIndex(p => p + 1)} disabled={currentQIndex === questionsCount - 1}>Next &rarr;</button> </> )}
                            <button className={`done-btn ${isSubmitted ? 'completed' : ''}`} style={{ flex: 1, padding: '12px', fontSize: '1rem', borderStyle: isSubmitted ? 'solid' : 'dashed' }} onClick={handlePyqSubmit} disabled={isSubmitted} > {isSubmitted ? 'TEST COMPLETED' : (activePyq.type === 'RC' ? 'SUBMIT FULL SET' : 'SUBMIT ANSWER')} </button>
                        </div>
                        {isSubmitted && ( <div style={{ marginTop: '20px', padding: '15px', background: 'rgba(0,0,0,0.03)', borderRadius: '12px' }}> <p style={{ margin: '0 0 10px 0', color: 'var(--highlight-blue)', fontWeight: 'bold' }}>Explanation:</p> <p style={{ margin: 0, fontSize: '0.9rem', lineHeight: '1.6', color: 'var(--main-charcoal)', whiteSpace: 'pre-wrap' }}>{currentQuestion.explanation}</p> </div> )}
                    </div>
                </div>
            </div>
        </div>
      )}
   {/* FULLSCREEN IMAGE OVERLAY */}
      {fullScreenImage && (
        <div 
          className="pyq-modal-overlay" 
          style={{ cursor: 'zoom-out', padding: '5vw' }} 
          onClick={() => setFullScreenImage(null)} // Clicking the background closes it
        >
          <div style={{ position: 'relative', maxWidth: '100%', maxHeight: '100%' }}>
            {/* The Close Button */}
            <button 
              className="pyq-close-btn" 
              style={{ position: 'absolute', top: '-15px', right: '-15px', zIndex: 101 }}
              onClick={() => setFullScreenImage(null)}
            >
              ✕
            </button>

            {/* The Actual Large Image */}
            <img 
              src={fullScreenImage} 
              alt="Fullscreen Solution" 
              style={{ 
                width: 'auto', 
                height: 'auto', 
                maxWidth: '90vw', 
                maxHeight: '90vh', 
                borderRadius: '12px', 
                boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
                border: '4px solid var(--base-cream)',
                objectFit: 'contain'
              }} 
              onClick={(e) => e.stopPropagation()} // Prevents closing when clicking the image itself
            />
          </div>
        </div>
      )}
    </>
  )
}