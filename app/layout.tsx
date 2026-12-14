import type { Metadata, Viewport } from 'next';
import './globals.css';
import Providers from '../components/Providers';
import Parallax from '../components/Parallax';

export const metadata: Metadata = {
  title: 'Hydro — Private Messenger',
  description: 'A private messenger inspired by Hydro. End-to-end encrypted style chats, calls, groups and statuses — no phone number needed.',
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#3b82f6',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
        <Parallax />
      </body>
    </html>
  );
}
