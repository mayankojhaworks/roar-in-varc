export default function ThemeToggle({ isDark, onToggle }) {
  return (
    <button
      type="button"
      className={`theme-btn ${isDark ? 'night' : 'day'}`}
      onClick={onToggle}
      aria-pressed={isDark}
      aria-label="Toggle Dark Mode"
    >
      <style>{`
        .theme-btn {
          width: 64px !important;
          min-width: 64px !important;
          height: 32px !important;
          border-radius: 30px;
          border: 2px solid var(--main-charcoal);
          cursor: pointer;
          position: relative;
          overflow: hidden;
          padding: 0 !important;
          background: transparent;
          min-height: 32px !important;
          box-shadow: 2px 2px 0px var(--main-charcoal);
          transition: all 0.3s ease;
          flex-shrink: 0 !important;
        }
        .theme-btn:hover { transform: translate(-1px, -1px); box-shadow: 3px 3px 0px var(--main-charcoal); }
        .theme-btn:focus-visible { outline: 2px solid var(--highlight-blue); outline-offset: 3px; }
        .theme-btn:active { transform: translate(1px, 1px); box-shadow: 1px 1px 0px var(--main-charcoal); }

        /* The Sky Background */
        .sky {
          position: absolute; top: 0; left: 0; right: 0; bottom: 0;
          transition: background 0.6s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .day .sky { background: #87CEEB; } /* Day Sky */
        .night .sky { background: #1A1A2E; } /* Night Sky */

        /* The Celestial Bodies Container */
        .celestial-container {
          position: absolute;
          width: 100%; height: 100%;
          transition: transform 0.6s cubic-bezier(0.68, -0.55, 0.265, 1.55);
        }
        .day .celestial-container { transform: translateY(0); }
        .night .celestial-container { transform: translateY(-100%); }

        /* The Sun (Visible in Day) */
        .sun {
          position: absolute; top: 4px; left: 6px;
          width: 20px; height: 20px;
          background: #FFD700;
          border-radius: 50%;
          border: 2px solid #DAA520;
          box-sizing: border-box;
        }

        /* The Moon (Visible in Night - pushed down below the sun initially) */
        .moon {
          position: absolute; top: 104%; right: 6px; /* 100% pushes it exactly one frame down */
          width: 20px; height: 20px;
          background: transparent;
          border-radius: 50%;
          box-shadow: inset -6px 0px 0 0 #FFF; /* Creates the crescent shape */
          box-sizing: border-box;
        }
      `}</style>
      
      <div className="sky" aria-hidden="true">
        <div className="celestial-container">
          <div className="sun"></div>
          <div className="moon"></div>
        </div>
      </div>
    </button>
  );
}
