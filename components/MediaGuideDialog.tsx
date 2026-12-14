'use client';
import React from 'react';
import { useApp } from '../lib/store';

/**
 * Shown when the microphone/camera is blocked (Android "access denied").
 * Gives the exact Android-Chrome steps and a working Try again button
 * instead of a dead-end toast.
 */
export default function MediaGuideDialog() {
  const { mediaGuide, dismissMediaGuide, retryMediaGuide } = useApp();
  if (!mediaGuide) return null;
  const { video, name, inApp } = mediaGuide;
  const device = video ? 'camera' : 'microphone';
  const deviceCap = device[0].toUpperCase() + device.slice(1);

  let title = `Allow the ${device} to make calls`;
  let intro = `Hydro needs the ${device} for calls. Your browser is blocking it right now.`;
  let steps: string[] | null = [
    'Tap the lock icon (🔒 or ⓘ) to the left of the address bar',
    `Tap Permissions → ${deviceCap} → Allow`,
    'Tap Try again below',
  ];
  let extra: string | null = null;

  if (name === 'NotFoundError') {
    title = `No ${device} found`;
    intro = `This phone doesn't seem to have a working ${device}.`;
    steps = null;
  } else if (name === 'NotReadableError' || name === 'TrackStartError') {
    title = `${deviceCap} is busy`;
    intro = `Another app is using the ${device} — a WhatsApp call, camera or recorder can hold it.`;
    steps = ['Close the other app that is using the ' + device, 'Tap Try again'];
  } else if (name === 'SecurityError' || name === 'TypeError') {
    title = 'This browser can’t start calls';
    intro = 'The microphone/camera API is unavailable here (insecure page or a locked-down webview).';
    steps = ['Copy this page’s link', 'Open it in the Chrome app', 'Tap Try again there'];
    extra = null;
  } else if (inApp) {
    extra = 'You opened Hydro inside another app’s built-in browser — those block the microphone. Copy the link and open it in the Chrome app, then tap Try again.';
    steps = [
      'Copy this page’s link',
      'Open it in the Chrome app',
      `Tap the lock icon → Permissions → ${deviceCap} → Allow`,
      'Tap Try again',
    ];
  } else if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    extra = 'Still blocked after allowing? Open Android Settings → Apps → Chrome → Permissions → set Microphone/Camera to Allow, then come back and tap Try again.';
  }

  const isIOS = typeof navigator !== 'undefined' && /iPhone|iPad|Macintosh/.test(navigator.userAgent) && typeof (window as any).ontouchend !== 'undefined';
  if (isIOS && steps) {
    steps = [
      'Tap AA (or Settings) in the address bar',
      `Tap Website Settings → ${deviceCap} → Allow`,
      'Tap Try again below',
    ];
    extra = 'If it was set to Deny before, you may need to remove and re-open this page.';
  }

  return (
    <div className="z-dialog-overlay" onClick={dismissMediaGuide}>
      <div className="z-dialog z-media-guide" onClick={(e) => e.stopPropagation()} role="alertdialog" aria-label="Microphone or camera permission">
        <div className="z-media-ic">{video ? '📷' : '🎤'}</div>
        <h3>{title}</h3>
        <p className="z-media-intro">{intro}</p>
        {steps && (
          <ol className="z-media-steps">
            {steps.map((t, i) => <li key={i}>{t}</li>)}
          </ol>
        )}
        {extra && <p className="z-hint">{extra}</p>}
        <div className="z-dialog-actions">
          <button className="z-btn-primary" onClick={() => { void retryMediaGuide(); }}>Try again</button>
          <button className="z-btn" onClick={dismissMediaGuide}>Not now</button>
        </div>
      </div>
    </div>
  );
}
