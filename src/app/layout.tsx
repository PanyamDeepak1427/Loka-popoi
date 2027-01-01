import type { Metadata } from 'next';
import './globals.css';
import { Toaster } from 'react-hot-toast';
import ThemeProvider from '@/components/ThemeProvider';

export const metadata: Metadata = {
  title: 'POPOI — Build Apps Visually with AI',
  description: 'Design, prototype, and generate full-stack applications using AI. Powered by POPOI.',
  icons: {
    icon: '/favicon.svg',
    shortcut: '/favicon.svg',
    apple: '/favicon.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="font-sans antialiased" suppressHydrationWarning>
        <ThemeProvider>
          {children}
        </ThemeProvider>
        <Toaster
          position="bottom-right"
          toastOptions={{
            style: { background: '#1c1c1c', color: '#e0e0e0', border: '1px solid #2a2a2a', fontSize: '13px' },
            success: { iconTheme: { primary: '#22c55e', secondary: '#0f0f0f' } },
            error: { iconTheme: { primary: '#ef4444', secondary: '#0f0f0f' } },
          }}
        />
      </body>
    </html>
  );
}
