'use client';
import React from 'react';
import { useApp } from '../lib/store';
import { formatDuration } from '../lib/utils';
import { Phone } from './Icons';

/** Small floating button so users can get back to the call screen */
export default function CallMiniButton() {
  const { activeCall, rtc } = useApp();
  if (!activeCall) return null;
  return (
    <button
      className="z-call-mini"
      onClick={() => {
        window.dispatchEvent(new CustomEvent('zangi-show-call'));
      }}
      title="Back to call"
      style={{ display: 'none' }}
    >
      <Phone size={15} /> {formatDuration(rtc.elapsed)}
    </button>
  );
}
