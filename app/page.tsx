import { Suspense } from 'react';
import { Dashboard } from '../components/documents/dashboard';

export default function HomePage() {
  return (
    <Suspense fallback={<div className="page-loading">Opening your workspace…</div>}>
      <Dashboard />
    </Suspense>
  );
}
