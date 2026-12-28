'use client';
import React, { useEffect, useRef } from 'react';
import { useApp } from '../lib/store';
import { formatDuration } from '../lib/utils';
import Avatar from './Avatar';
import { PhoneOff, Mic, MicOff, ChevronDown } from './Icons';

/** WhatsApp-style floating call bubble shown while the call screen is minimised.
 *  Shows the remote video (muted — audio keeps playing from the hidden call screen)
 *  or the avatar, live status/timer, quick mute + hang up, tap to return. */
export default function CallMiniButton({ onRestore }: { onRestore: () => void }) {
  const { activeCall, rtc, endCall, setRtcPatch } = useApp();
  const vidRef = useRef<HTMLVideoElement>(null);
  const hasRemoteVideo = !!rtc.remoteStream?.getVideoTracks().length;

  useEffect(() => {
    if (vidRef.current && rtc.remoteStream && vidRef.current.srcObject !== rtc.remoteStream) {
      vidRef.current.srcObject = rtc.remoteStream;
    }
  });

  if (!activeCall) return null;
  const { otherUser, isGroup, groupName, type } = activeCall;
  const name = isGroup ? (groupName || 'Group call') : (otherUser?.display_name || 'Call');
  const connected = rtc.elapsed > 0 || !!rtc.remoteStream || Object.keys(rtc.groupStreams).length > 0;
  const status = rtc.phase === 'reconnecting'
    ? 'Reconnecting…'
    : connected ? formatDuration(rtc.elapsed) : rtc.phase === 'ringing' ? 'Ringing…' : 'Calling…';

  const toggleMic = (e: React.MouseEvent) => {
    e.stopPropagation();
    const on = !rtc.micOn;
    rtc.localStream?.getAudioTracks().forEach((t) => { t.enabled = on; });
    setRtcPatch({ micOn: on });
  };

  return (
    <div className="z-call-mini v54" role="button" tabIndex={0} title="Back to call"
      onClick={onRestore} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onRestore(); }}>
      {type === 'video' && hasRemoteVideo && !isGroup ? (
        <video ref={vidRef} className="z-call-mini-video" autoPlay playsInline muted />
      ) : (
        <Avatar profile={isGroup ? null : otherUser} name={name} size="sm" />
      )}
      <div className="z-call-mini-text">
        <span className="z-call-mini-name">{name}</span>
        <span className="z-call-mini-status" data-reconnecting={rtc.phase === 'reconnecting' || undefined}>
          <span className="z-call-mini-dot" /> {status}
        </span>
      </div>
      <button className={`z-call-mini-btn${rtc.micOn ? '' : ' off'}`} onClick={toggleMic} title={rtc.micOn ? 'Mute' : 'Unmute'}>
        {rtc.micOn ? <Mic size={15} /> : <MicOff size={15} />}
      </button>
      <button className="z-call-mini-btn end" onClick={(e) => { e.stopPropagation(); endCall(); }} title="Hang up">
        <PhoneOff size={15} />
      </button>
      <span className="z-call-mini-expand" aria-hidden="true"><ChevronDown size={14} style={{ transform: 'rotate(180deg)' }} /></span>
    </div>
  );
}
