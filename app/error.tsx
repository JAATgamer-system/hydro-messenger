'use client';
import React from 'react';

/** Route-level crash recovery: a friendly screen instead of the bare Next error. */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="z-crash-screen">
      <div className="z-crash-card">
        <div style={{ fontSize: 46 }}>🛠️</div>
        <h2>Something went wrong</h2>
        <p>
          The app hit an unexpected problem. Your messages are safe — this is only a
          display issue in this tab.
        </p>
        {error?.digest && (
          <code className="z-crash-code">error {error.digest}</code>
        )}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 16 }}>
          <button className="z-btn primary" onClick={() => reset()}>Try again</button>
          <button className="z-btn" onClick={() => window.location.reload()}>Reload app</button>
        </div>
      </div>
    </div>
  );
}
