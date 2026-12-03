import { useEffect, useState } from 'react';

const KEY = 'parkpermit-theme';

function readStored() {
  try {
    const value = window.localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function systemTheme() {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

/** Per-viewer light/dark preference; follows the OS until the admin picks one. */
export function useTheme() {
  const [theme, setTheme] = useState(() => readStored() ?? systemTheme());

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  function toggle() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try {
      window.localStorage.setItem(KEY, next);
    } catch {
      // Storage unavailable (private mode): the choice lasts for this session only.
    }
  }

  return { theme, toggle };
}
