export type Theme = 'light' | 'dark';

/** The theme the document is currently rendering (set by the no-flash
 *  script in the root layout, then kept in sync by the toggle). The site is
 *  obsidian-first, so the server-side answer is dark. */
export function resolveTheme(): Theme {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

/** Apply a theme to <html>, sync color-scheme, and persist the choice. */
export function applyTheme(theme: Theme): void {
  const el = document.documentElement;
  el.classList.toggle('dark', theme === 'dark');
  el.style.colorScheme = theme;
  try {
    window.localStorage.setItem('theme', theme);
  } catch {
    /* private mode / storage disabled, non-fatal */
  }
}
