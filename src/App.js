import React, { useState } from 'react';
import { ThemeContext, getTheme } from './theme';
import Portal from './Portal';

export default function App() {
  const [darkMode, setDarkMode] = useState(true);
  const T = getTheme(darkMode);

  return (
    <ThemeContext.Provider value={T}>
      <div style={{
        fontFamily: "'DM Mono', 'Courier New', monospace",
        background: T.bg,
        minHeight: '100vh',
        color: T.textMid,
      }}>
        <style>{`
          @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@300;400;500&family=Syne:wght@400;500;600;700;800&display=swap');
          * { box-sizing: border-box; margin: 0; padding: 0; }
          ::-webkit-scrollbar { width: 4px; height: 4px; }
          ::-webkit-scrollbar-track { background: transparent; }
          ::-webkit-scrollbar-thumb { background: ${T.border}; border-radius: 2px; }
          button { font-family: inherit; }
          body { margin: 0; }
        `}</style>

        <Portal
          customer="ACME"
          darkMode={darkMode}
          onToggleDark={() => setDarkMode(!darkMode)}
        />
      </div>
    </ThemeContext.Provider>
  );
}
