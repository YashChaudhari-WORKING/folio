import Link from 'next/link';

export default function NotFound() {
  return (
    <main id="main-content" className="error-state">
      <h1>This page has moved out.</h1>
      <p>Your documents are waiting in your workspace.</p>
      <Link href="/" className="button button-primary">
        Back to documents
      </Link>
    </main>
  );
}
