'use client';
import React, { useEffect, useState } from 'react';
import { useApp } from '../lib/store';
import { Bell } from './Icons';

const KEY = 'zangi-notif-prompt';

/**
 * Real-app permission flow: a glass pre-prompt after login (a user gesture
 * already happened, and "Turn on" is another gesture — the only context where
 * browsers actually show the OS permission dialog). Dismissed once, remembered
 * in localStorage; the settings screen keeps a manual Enable/Test fallback.
 */
export default function NotifyPrompt() {
  const { setToast, setPref, subscribePush } = useApp();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission !== 'default') return;
    // never inject the prompt into automated runs (notify-e2e opts in by
    // overriding navigator.webdriver) — keeps every other test deterministic
    if (typeof navigator !== 'undefined' && navigator.webdriver) return;
    let dismissed = false;
    try { dismissed = localStorage.getItem(KEY) === '1'; } catch { /* optional */ }
    if (dismissed) return;
    // let the update sheet settle first — never stack over it
    const t = window.setTimeout(() => {
      if (document.querySelector('.z-update-overlay')) return;
      setShow(true);
    }, 2000);
    return () => window.clearTimeout(t);
  }, []);

  const dismiss = () => {
    setShow(false);
    try { localStorage.setItem(KEY, '1'); } catch { /* optional */ }
  };

  const enable = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const p = await Notification.requestPermission();
      setShow(false);
      try { localStorage.setItem(KEY, '1'); } catch { /* optional */ }
      if (p === 'granted') {
        setPref('notifications', true);
        // register for Web Push too — rings even when the app is fully closed
        subscribePush(true).catch(() => {});
        setToast('Notifications enabled — you’ll be alerted when Hydro is in the background');
      } else {
        setToast('Blocked — allow notifications from the 🔒 icon in your address bar');
      }
    } catch {
      setShow(false);
    }
  };

  if (!show) return null;

  return (
    <div className="z-notify-prompt" role="alert" aria-live="polite">
      <span className="z-np-icon"><Bell size={20} /></span>
      <div className="z-np-body">
        <b>Turn on notifications</b>
        <span>
          Get a real system alert with sound when Hydro is in the background —
          messages, calls and missed calls.
        </span>
      </div>
      <div className="z-np-actions">
        <button className="z-btn" onClick={dismiss}>Not now</button>
        <button className="z-btn primary" onClick={enable}>Turn on</button>
      </div>
    </div>
  );
}
