import '@fontsource-variable/ibm-plex-sans';
import '@fontsource/ibm-plex-sans-devanagari/400.css';
import '@fontsource/ibm-plex-sans-devanagari/500.css';
import '@fontsource/noto-sans-tamil/400.css';
import '@fontsource/noto-sans-tamil/500.css';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import { Toaster } from 'sonner';

export const metadata: Metadata = { title: { default: 'Dellivery Rescue AI', template: '%s · Rescue AI' }, description: 'Recover failed deliveries on chat', robots: { index: false } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };
export default function Root({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>{children}<Toaster position="top-right" richColors closeButton /></body></html>);
}
