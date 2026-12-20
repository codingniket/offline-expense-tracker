import type { Metadata } from 'next';
import '@fontsource-variable/plus-jakarta-sans/index.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'Splitly · Group expenses',
  icons: { apple: '/splitly-192.png' },
  description: 'Log shared expenses, split costs equally and settle up.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
