'use client';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main id="main-content" className="error-state">
      <span className="error-symbol">!</span>
      <h1>Something interrupted your flow.</h1>
      <p>Please try opening this page again. Saved documents are still in your workspace.</p>
      <button className="button button-primary" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
