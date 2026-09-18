import { createContext, useContext, useEffect, useState } from 'react';

const THEME_STORAGE_KEY = 'splitiq-theme';
const ThemeContext = createContext(null);

function getInitialPreference() {
  try {
    const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'system') return savedTheme;
  } catch (storageError) {
    console.warn('[SplitIQ] Theme preference could not be read:', storageError);
  }
  return 'system';
}

export function ThemeProvider({ children }) {
  const [themePreference, setThemePreference] = useState(getInitialPreference);
  const [systemTheme, setSystemTheme] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!media) return undefined;
    const handleChange = (event) => setSystemTheme(event.matches ? 'dark' : 'light');
    media.addEventListener?.('change', handleChange);
    return () => media.removeEventListener?.('change', handleChange);
  }, []);

  const theme = themePreference === 'system' ? systemTheme : themePreference;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b1120' : '#0f172a');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, themePreference);
    } catch (storageError) {
      console.warn('[SplitIQ] Theme preference could not be saved:', storageError);
    }
  }, [theme, themePreference]);

  const toggleTheme = () => setThemePreference(theme === 'dark' ? 'light' : 'dark');
  return <ThemeContext.Provider value={{ theme, themePreference, setThemePreference, setTheme: setThemePreference, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used inside ThemeProvider');
  return context;
}
