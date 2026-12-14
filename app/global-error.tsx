'use client';
import React from 'react';

/** Root-level crash recovery (catches errors outside the route boundary). */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body>
        <div className="z-crash-screen">
          <div className="z-crash-card">
            <div style={{ fontSize: 46 }}>🛠️</div>
            <h2>Hydro hit a snag</h2>
            <p>The app could not continue. Reload to get back to your chats.</p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 16 }}>
              <button className="z-btn primary" onClick={() => reset()}>Try again</button>
              <button className="z-btn" onClick={() => window.location.reload()}>Reload app</button>
            </div>
          </div>
        </div>
      </body>
    </html>
  );
}
