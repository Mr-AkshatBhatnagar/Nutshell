import { createContext } from 'react';

export const ThemeContext = createContext(null);

export function getTheme(dark) {
  return dark
    ? {
        dark: true,
        bg: '#0a0a0a',
        sidebar: '#111111',
        surface: '#161616',
        surfaceAlt: '#1e1e1e',
        border: 'rgba(255,255,255,0.08)',
        borderMid: 'rgba(255,255,255,0.14)',
        text: '#f0f0f0',
        textMid: '#999999',
        textDim: '#555555',
        textFaint: '#2a2a2a',
        red: '#ef4444',
        amber: '#f59e0b',
        green: '#22c55e',
        blue: '#3b82f6',
        topBar: '#0f0f0f',
        topBorder: 'rgba(255,255,255,0.08)',
        shadow: 'none',
      }
    : {
        dark: false,
        bg: '#f2f2f2',
        sidebar: '#ffffff',
        surface: '#ffffff',
        surfaceAlt: '#f8f8f8',
        border: 'rgba(0,0,0,0.08)',
        borderMid: 'rgba(0,0,0,0.14)',
        text: '#111111',
        textMid: '#555555',
        textDim: '#888888',
        textFaint: '#bbbbbb',
        red: '#dc2626',
        amber: '#d97706',
        green: '#16a34a',
        blue: '#2563eb',
        topBar: '#ffffff',
        topBorder: 'rgba(0,0,0,0.08)',
        shadow: '0 1px 3px rgba(0,0,0,0.06)',
      };
}
