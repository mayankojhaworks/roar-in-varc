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
      className="nav-links-container"
    >
      <style>{`
        .nav-links-container {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: center;
          gap: 20px;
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

        @media (max-width: 900px) {
          .top-nav .nav-links-container {
            width: 100%;
            gap: 5px;
          }

          .top-nav .nav-tab-link {
            flex: 1 1 28%;
            min-width: 0;
            min-height: 34px;
            padding: 4px 5px;
            font-size: .8rem;
            line-height: 1.15;
            text-align: center;
            overflow-wrap: anywhere;
            border: 1px solid #d6cfc3;
            border-radius: 12px;
            color: #403930;
            background: #fffefa;
          }

          .top-nav .nav-tab-link.active {
            background: var(--hover-peach);
            border-color: var(--hover-peach);
            color: #24201e;
          }

          :root[data-theme="dark"] .top-nav .nav-tab-link:not(.active) {
            background: #202020;
            border-color: #424242;
            color: var(--main-charcoal);
          }
        }

        @media (min-width: 580px) and (max-width: 900px) {
          .top-nav .nav-tab-link { flex-basis: 16%; }
        }
      `}</style>
      
      {tabs.filter((tab) => !tab.hidden).map((tab) => {
        const isActive = activeTab === tab.key

        return (
          <button
            key={tab.key}
            type="button"
            className={`nav-tab-link ${isActive ? 'active' : ''}`}
            aria-pressed={isActive}
            onClick={() => onChange(tab.key)}
          >
            {tab.label}
          </button>
        )
      })}
    </nav>
  )
}
