const tabs = [
  { key: 'crucible', label: 'Daily Plan' },
  { key: 'war-room', label: 'Mock Analytics', hidden: true },
  { key: 'focus-beats', label: 'Study Audio', hidden: true },
  { key: 'reading-amigo', label: 'Reading Amigo' },
  { key: 'anti-brainrot', label: 'Anti Brainrot' },
  { key: 'quants-smurfs', label: 'Quants Smurfs' },
  { key: 'xammunition', label: 'Xammunition' },
]

export default function SectionTabs({ activeTab, onChange }) {
  return (
    <nav
      aria-label="Primary"
      className="nav-links-container" /* THE FIX: Applied mobile container class */
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '20px',
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      <style>{`
        @media (max-width: 768px) {
          .top-nav .nav-links-container {
            justify-content: flex-start !important;
            overflow-x: auto !important;
            overflow-y: hidden !important;
            -webkit-overflow-scrolling: touch;
          }
          .top-nav .nav-links-container button.nav-tab-link {
            flex: 0 0 auto !important;
            min-width: max-content;
            padding: 7px 11px !important;
            font-size: .72rem !important;
          }
        }

        .nav-tab-link {
          background: none; border: none; padding: 0; margin: 0;
          color: rgba(51, 51, 51, 0.6); /* muted charcoal */
          font-family: var(--font-sketch);
          font-size: 1.05rem;
          transition: all 0.3s ease;
          border-bottom: 2px solid transparent;
        }
        .nav-tab-link:hover, .nav-tab-link.active {
          color: var(--main-charcoal);
          border-bottom: 2px solid var(--hover-peach);
        }
      `}</style>
      
      {tabs.filter((tab) => !tab.hidden).map((tab) => {
        const isActive = activeTab === tab.key

        return (
          <button
            key={tab.key}
            type="button"
            /* THE FIX: Added active-nav-btn for mobile targeting */
            className={`nav-tab-link ${isActive ? 'active active-nav-btn' : ''}`}
            onClick={() => onChange(tab.key)}
          >
            {tab.label}
          </button>
        )
      })}
    </nav>
  )
}
