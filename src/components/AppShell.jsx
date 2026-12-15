import GlobalHeader from './GlobalHeader'

export default function AppShell({ activeTab, onTabChange, isDark, onToggleTheme, children }) {
  const hideHeader = activeTab === 'quants-smurfs' || activeTab === 'xammunition'
  return (
    <>
      <style>{`
        /* --- Global Setup --- */
        /* Hide ROAR chrome over two seconds when opening a practice workspace. */
        .roar-header-curtain {
          display: grid;
          grid-template-rows: 1fr;
          transition: grid-template-rows 2s cubic-bezier(.22,.66,.25,1);
          flex-shrink: 0;
        }
        .roar-header-curtain > .roar-header-inner {
          min-height: 0;
          overflow: hidden;
          opacity: 1;
          transform: translateY(0);
          transition: transform 2s cubic-bezier(.22,.66,.25,1), opacity .9s ease;
        }
        .roar-header-curtain.is-hidden {
          grid-template-rows: 0fr;
          pointer-events: none;
        }
        .roar-header-curtain.is-hidden > .roar-header-inner {
          opacity: 0;
          transform: translateY(-100%);
        }
        @media (prefers-reduced-motion: reduce) {
          .roar-header-curtain,
          .roar-header-curtain > .roar-header-inner { transition-duration: .15s; }
        }
        :root {
            --base-cream: #F5F0E6;
            --main-charcoal: #333333;
            --highlight-lavender: #7D7CCF;
            --highlight-red: #E74C3C;
            --highlight-blue: #3498DB;
            --highlight-green: #27AE60;
            --hover-peach: #FF9A8B; 
            --shadow-light: rgba(255, 255, 255, 0.9);
            --shadow-dark: rgba(0, 0, 0, 0.08);
            --font-sans: 'Poppins', sans-serif;
            --font-sketch: 'Architects Daughter', cursive;
        }

        body {
            margin: 0;
            font-family: var(--font-sans) !important;
            background-color: var(--base-cream) !important;
            color: var(--main-charcoal) !important;
            overflow: hidden !important; 
            cursor: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'><circle cx='16' cy='16' r='4' fill='%23333333' /><circle cx='16' cy='16' r='12' fill='none' stroke='%23FF9A8B' stroke-width='2' stroke-dasharray='4 3' /></svg>") 16 16, auto !important;
        }

        a, button, input, textarea, select, .day-box, .clickable-stat {
            cursor: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'><circle cx='16' cy='16' r='6' fill='%23FF9A8B' /><circle cx='16' cy='16' r='14' fill='none' stroke='%23333333' stroke-width='2' stroke-dasharray='6 2' /></svg>") 16 16, pointer !important;
        }

        .island {
            background: var(--base-cream);
            border-radius: 15px;
            box-shadow: -6px -6px 12px var(--shadow-light), 6px 6px 12px var(--shadow-dark);
            border: 2px solid transparent;
            transition: transform 0.4s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.4s ease, border-color 0.4s ease; 
            padding: 15px; 
            display: flex;
            flex-direction: column;
        }

        .island:hover:not(.top-nav), .day-box:hover:not(.active) {
            transform: translateY(-4px); 
            box-shadow: -8px -8px 16px var(--shadow-light), 10px 10px 20px rgba(255, 154, 139, 0.25); 
        }

        .sketch-border { position: relative; }
        .sketch-border::before {
            content: ''; position: absolute; top: 2px; left: 2px; right: 2px; bottom: 2px;
            border: 1.5px solid var(--main-charcoal); border-radius: inherit;
            transform: rotate(-0.2deg); pointer-events: none; opacity: 0.15; z-index: 1; transition: all 0.4s ease;
        }
        .island:hover.sketch-border::before {
            border-color: var(--hover-peach); opacity: 0.8; transform: rotate(0deg) scale(1.005);
        }

        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.15); border-radius: 10px; }
        ::-webkit-scrollbar-thumb:hover { background: var(--hover-peach); }

        /* THE FIX: Mobile-Only UI Enhancements */
        @media (max-width: 768px) {
            .nav-links-container {
                display: flex !important;
                flex-wrap: nowrap !important; /* Forces a single row */
                gap: 5px !important;
                width: 100% !important;
                padding-bottom: 5px !important;
                border-bottom: 2px dashed rgba(0,0,0,0.1) !important;
                margin-bottom: 10px !important;
            }

            .top-nav .nav-links-container button {
                /* Forcing the strict desktop font explicitly */
                font-family: 'Architects Daughter', cursive, var(--font-sketch) !important;
                font-size: 0.65rem !important; /* Shrunk slightly to fit beautifully in 1 row */
                
                /* Clean, solid pill-shaped buttons instead of dashes */
                border: 1px solid rgba(0,0,0,0.15) !important;
                border-radius: 20px !important;
                padding: 6px 2px !important;
                background: white !important;
                
                /* Layout */
                flex: 1 1 25% !important; 
                text-align: center !important;
                white-space: nowrap !important;
                color: rgba(51, 51, 51, 0.8) !important;
                box-shadow: 2px 2px 0px rgba(0,0,0,0.05) !important;
                transition: all 0.2s !important;
            }

            :root[data-theme="dark"] .top-nav .nav-links-container button {
                background: #202020 !important;
                color: var(--main-charcoal) !important;
                border-color: #424242 !important;
            }

            .top-nav .nav-links-container button.active-nav-btn {
                border: 1.5px solid var(--main-charcoal) !important;
                background: var(--hover-peach) !important;
                color: white !important;
                font-weight: bold !important;
                box-shadow: 2px 2px 0px var(--main-charcoal) !important;
                transform: scale(1.02);
            }

            :root[data-theme="dark"] .top-nav .nav-links-container button.active-nav-btn {
                background: var(--hover-peach) !important;
                color: #24201e !important;
            }
        }
      `}</style>

      <div style={{ height: '100vh', width: '100vw', display: 'flex', flexDirection: 'column', padding: '15px', boxSizing: 'border-box' }}>
        <div style={{ maxWidth: '1500px', width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', height: '100%', gap: hideHeader ? '0px' : '15px', transition: 'gap 2s ease' }}>
          
          <div className={`roar-header-curtain${hideHeader ? ' is-hidden' : ''}`} aria-hidden={hideHeader} inert={hideHeader}>
            <div className="roar-header-inner">
              <GlobalHeader activeTab={activeTab} onTabChange={onTabChange} isDark={isDark} onToggleTheme={onToggleTheme} />
            </div>
          </div>

          <main style={{ flex: 1, minHeight: 0, overflow: 'hidden', position: 'relative' }}>
            {children}
          </main>

        </div>
      </div>
    </>
  )
}