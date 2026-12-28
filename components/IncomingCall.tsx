'use client';
import React, { useEffect } from 'react';
import { useApp } from '../lib/store';
import { startRing, stopRing } from '../lib/sfx';
import Avatar from './Avatar';
import { Phone, PhoneOff, Video, MessageCircle, Lock } from './Icons';

const QUICK_REPLY = 'Can’t talk right now — I’ll call you back soon.';

export default function IncomingCall() {
  const { incomingCall, answerCall, rejectCall, prefs, setActiveChat } = useApp();
  const ringing = !!incomingCall;

  // real ringtone + vibration while the phone is ringing (lifecycle = auto-stop
  // on answer, decline, remote cancel — any path that unmounts this screen)
  useEffect(() => {
    if (!ringing) return;
    startRing(prefs.ringtone, prefs.vibrate);
    return () => stopRing();
  }, [ringing, prefs.ringtone, prefs.vibrate]);

  if (!incomingCall) return null;
  const { caller, type, isGroup, groupName, chatId } = incomingCall;
  const title = isGroup ? (groupName || 'Group call') : caller.display_name;
  const subtitle = isGroup
    ? `Incoming group ${type} call · ${caller.display_name}`
    : `Incoming ${type === 'video' ? 'video' : 'voice'} call`;

  // WhatsApp "Reply with message": decline + open the chat with a ready-to-send reply
  const replyWithMessage = async () => {
    const cid = chatId;
    await rejectCall();
    if (!cid) return;
    try { localStorage.setItem(`zangi-draft-${cid}`, QUICK_REPLY); } catch { /* ignore */ }
    setActiveChat(cid);
    // chat may already be open (Composer only reloads drafts on chat switch)
    setTimeout(() => window.dispatchEvent(new CustomEvent('zangi-set-draft', { detail: { chatId: cid, text: QUICK_REPLY } })), 120);
  };

  return (
    <div className="z-call-screen v54 z-call-incoming">
      <div className="z-call-bg" />
      {caller.avatar_url && !isGroup && <div className="z-call-backdrop" style={{ backgroundImage: `url("${caller.avatar_url}")` }} />}
      <div className="z-call-top">
        <span style={{ width: 42 }} />
        <div className="z-call-e2e"><Lock size={11} /> End-to-end encrypted</div>
        <span style={{ width: 42 }} />
      </div>
      <div className="z-call-avatar">
        <div className="z-call-rings live">
          <Avatar profile={caller} size="xl" style={{ margin: '0 auto', border: '4px solid rgba(255,255,255,0.2)' }} />
        </div>
        <div className="z-call-name">{title}</div>
        <div className="z-call-sub">
          <span className="dot" />
          {subtitle}
        </div>
        {!isGroup && caller.zangi_number && (
          <div className="z-call-sub" style={{ marginTop: 4, fontSize: 13 }}>
            {caller.zangi_number.replace(/(\d{2})(\d{4})(\d{4})/, '$1-$2-$3')}
          </div>
        )}
      </div>

      {chatId && (
        <div className="z-call-quick">
          <button onClick={() => { replyWithMessage().catch(() => {}); }} title="Reply with message">
            <MessageCircle size={15} /> Reply with message
          </button>
        </div>
      )}
      <div className="z-call-incoming-actions">
        <div className="z-call-ctl">
          <button className="z-call-btn reject" onClick={rejectCall} title="Decline">
            <PhoneOff size={26} />
          </button>
          <span className="z-call-ctl-label">Decline</span>
        </div>
        <div className="z-call-ctl">
          <button className="z-call-btn accept" onClick={answerCall} title={type === 'video' ? 'Accept with video' : 'Accept'}>
            {type === 'video' ? <Video size={26} /> : <Phone size={26} />}
          </button>
          <span className="z-call-ctl-label">Accept</span>
        </div>
      </div>
    </div>
  );
}
