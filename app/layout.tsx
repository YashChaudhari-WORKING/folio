import type { Metadata } from 'next';
import { Suspense } from 'react';
import { WorkspaceProvider } from '../components/workspace/workspace-provider';
import { Sidebar } from '../components/workspace/sidebar';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Folio — A little space for big ideas', template: '%s · Folio' },
  description:
    'A calmer place for your team’s documents. Write, organize, and share your next big idea.',
  icons: { icon: '/favicon.svg' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <WorkspaceProvider>
          <Suspense fallback={null}>
            <Sidebar />
          </Suspense>
          <div className="app-main">{children}</div>
        </WorkspaceProvider>
      </body>
    </html>
  );
}
