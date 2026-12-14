'use client';
import React, { useEffect } from 'react';
import { useApp } from '../lib/store';
import { startRing, stopRing } from '../lib/sfx';
import Avatar from './Avatar';
import { Phone, PhoneOff, Video, PhoneIncoming } from './Icons';

export default function IncomingCall() {
  const { incomingCall, answerCall, rejectCall, prefs } = useApp();
  const ringing = !!incomingCall;

  // real ringtone + vibration while the phone is ringing (lifecycle = auto-stop
  // on answer, decline, remote cancel — any path that unmounts this screen)
  useEffect(() => {
    if (!ringing) return;
    startRing(prefs.ringtone, prefs.vibrate);
    return () => stopRing();
  }, [ringing, prefs.ringtone, prefs.vibrate]);

  if (!incomingCall) return null;
  const { caller, type, isGroup, groupName } = incomingCall;
  const title = isGroup ? (groupName || 'Group call') : caller.display_name;
  const subtitle = isGroup
    ? `Incoming group ${type} call · ${caller.display_name}`
    : `Incoming ${type} call · Hydro`;

  return (
    <div className="z-call-screen">
      <div className="z-call-bg" />
      <div className="z-call-avatar">
        <Avatar profile={caller} size="xl" style={{ margin: '0 auto 16px', border: '4px solid rgba(255,255,255,0.2)' }} />
        <div className="z-call-name">{title}</div>
        <div className="z-call-sub">
          <span className="dot" />
          {subtitle}
        </div>
        {!isGroup && (
          <div className="z-call-sub" style={{ marginTop: 4, fontSize: 13 }}>
            {caller.zangi_number.replace(/(\d{2})(\d{4})(\d{4})/, '$1-$2-$3')}
          </div>
        )}
        <div className="z-call-sub" style={{ marginTop: 18 }}>
          <span className="z-ringing-ic" style={{ color: '#67e8f9' }}>
            <PhoneIncoming size={26} />
          </span>
        </div>
      </div>

      <div className="z-call-actions">
        <button className="z-call-btn reject" onClick={rejectCall} title="Decline">
          <PhoneOff size={26} />
        </button>
        <button className="z-call-btn accept" onClick={answerCall} title={type === 'video' ? 'Accept with video' : 'Accept'}>
          {type === 'video' ? <Video size={26} /> : <Phone size={26} />}
        </button>
      </div>
      <div className="z-call-hint">
        Slide-free simple controls — tap green to accept, red to decline.
      </div>
    </div>
  );
}
