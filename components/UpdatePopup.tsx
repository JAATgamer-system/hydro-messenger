'use client';
import React, { useEffect, useState } from 'react';
import { APP_VERSION, RELEASE_NOTES } from '../lib/version';

interface VersionInfo {
  version: string;
  notes?: string[];
}

/**
 * Real update system.
 *
 * Polls the deployment's own /version.json (fresh every 20 s and whenever the
 * tab regains focus). When the live build is newer than the code loaded in
 * this tab, a glass update sheet slides up with the release notes.
 *
 * "Update now" performs a genuine update:
 *   1. unregisters every service worker (ours has no fetch handler today, but
 *      this keeps the flow correct if one is ever added),
 *   2. flushes every HTTP-cache entry so the reload cannot serve the old
 *      build from cache,
 *   3. paints the "Installing…" state briefly, then navigates onto the new
 *      build with a cache-busting query string.
 *
 * After the reload APP_VERSION equals the live version again, so the popup
 * never re-shows for a version that was already applied (or dismissed).
 */
export default function UpdatePopup() {
  const [info, setInfo] = useState<VersionInfo | null>(null);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    let alive = true;
    const dismissedKey = 'zangi-dismissed-update';

    const check = async () => {
      try {
        const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data: VersionInfo = await res.json();
        if (!alive || !data?.version || data.version === APP_VERSION) return;
        if (localStorage.getItem(dismissedKey) === data.version) return;
        setInfo(data);
      } catch { /* offline — banner covers it; retry next tick */ }
    };

    check();
    const iv = setInterval(check, 20000);
    const onFocus = () => { check(); };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      alive = false;
      clearInterval(iv);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, []);

  if (!info) return null;

  const later = () => {
    if (applying) return;
    try { localStorage.setItem('zangi-dismissed-update', info.version); } catch { /* ignore */ }
    setInfo(null);
  };

  const updateNow = async () => {
    if (applying) return;
    setApplying(true);
    const target = info.version;
    try {
      // 1. let any waiting service worker go away
      const regs = (await navigator.serviceWorker?.getRegistrations?.()) || [];
      await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
      // 2. drop every HTTP cache entry so the reload cannot serve the old build
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
      }
    } catch { /* best effort — the cache-busting query below still forces a fetch */ }
    // 3. show "Installing…" for a beat, then navigate onto the new build
    window.setTimeout(() => {
      window.location.replace(`${window.location.pathname}?update=${encodeURIComponent(target)}&t=${Date.now()}`);
    }, 450);
  };

  const notes = (info.notes && info.notes.length ? info.notes : RELEASE_NOTES).slice(0, 7);

  return (
    <div
      className="z-update-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Update available"
      aria-busy={applying}
      onKeyDown={(e) => { if (e.key === 'Escape') later(); }}
    >
      <div className={`z-update-card${applying ? ' applying' : ''}`}>
        <div className="z-update-icon" aria-hidden="true">H</div>
        <div className="z-update-kicker">NEW VERSION AVAILABLE</div>
        <h2 className="z-update-title">Update Hydro</h2>
        <div className="z-update-versions">
          <span className="z-chip old">v{APP_VERSION}</span>
          <span className="z-update-arrow">→</span>
          <span className="z-chip new">v{info.version}</span>
        </div>
        {applying ? (
          <div className="z-update-applying">
            <span className="z-spinner sm" />
            Installing update — hang tight…
          </div>
        ) : (
          <>
            <ul className="z-update-notes">
              {notes.map((n) => (
                <li key={n}><span className="z-update-tick">✓</span>{n}</li>
              ))}
            </ul>
            <div className="z-update-actions">
              <button className="z-btn primary big" onClick={updateNow}>
                Update now
              </button>
              <button className="z-btn ghost" onClick={later}>
                Later
              </button>
            </div>
            <div className="z-update-footnote">
              Your chats stay exactly as they are — the page just reloads onto the new version.
            </div>
          </>
        )}
      </div>
    </div>
  );
}
