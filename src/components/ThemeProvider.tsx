'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useStore } from '@/store/useStore';

/**
 * Syncs the Zustand `theme` state to the <body> and <html> elements.
 * Auth pages (login, signup) ALWAYS stay dark mode, while the main platform
 * respects the user's selected light/dark theme.
 */
export default function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useStore((s) => s.theme);
  const pathname = usePathname();

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;

    const isAuthPage =
      pathname === '/login' ||
      pathname === '/signup' ||
      pathname?.startsWith('/login') ||
      pathname?.startsWith('/signup');

    // Auth screens (login, signup) must NEVER use light theme
    const activeTheme = isAuthPage ? 'dark' : theme;

    html.setAttribute('data-theme', activeTheme);

    if (activeTheme === 'light') {
      html.classList.remove('dark');
      html.classList.add('light');
      body.classList.add('theme-light');
      body.classList.remove('theme-dark');
    } else {
      html.classList.remove('light');
      html.classList.add('dark');
      body.classList.add('theme-dark');
      body.classList.remove('theme-light');
    }
  }, [theme, pathname]);

  return <>{children}</>;
}
