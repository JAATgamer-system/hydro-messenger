'use client';
import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { formatDuration } from '../lib/utils';
import Avatar from './Avatar';
import { Mic, MicOff, Video, VideoOff, PhoneOff, Phone, Settings, RefreshCw, Volume2 } from './Icons';
import { CallSettingsModal } from './dialogs';

function QualityChip() {
  const { rtc } = useApp();
  const q = rtc.quality;
  if (!q) return null;
  const bars = q.level === 'good' ? 3 : q.level === 'fair' ? 2 : 1;
  return (
    <div
      className="z-call-quality"
      data-level={q.level}
      title={`Loss ${q.loss}% · RTT ${q.rtt} ms · ↓${q.down} ↑${q.up} kbps${q.fps ? ` · ${q.fps} fps` : ''}`}
    >
      <svg width="16" height="12" viewBox="0 0 16 12" aria-hidden="true">
        <rect x="0" y="8" width="4" height="4" rx="1" fill="currentColor" opacity={bars >= 1 ? 1 : 0.28} />
        <rect x="6" y="4" width="4" height="8" rx="1" fill="currentColor" opacity={bars >= 2 ? 1 : 0.28} />
        <rect x="12" y="0" width="4" height="12" rx="1" fill="currentColor" opacity={bars >= 3 ? 1 : 0.28} />
      </svg>
      <span>{q.level === 'good' ? 'Good' : q.level === 'fair' ? 'Fair' : 'Weak'}</span>
    </div>
  );
}

export default function ActiveCallScreen() {
  const {
    activeCall, rtc, setRtcPatch, endCall, inCallPeerId,
    groupPeers, mediaElRef, switchCamera, toggleSpeaker,
  } = useApp();
  const [showDev, setShowDev] = useState(false);

  const remoteRef = useRef<HTMLVideoElement>(null);
  const localRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const [canSpeaker, setCanSpeaker] = useState(false);

  useEffect(() => {
    if (remoteRef.current && rtc.remoteStream) remoteRef.current.srcObject = rtc.remoteStream;
    if (localRef.current && rtc.localStream) localRef.current.srcObject = rtc.localStream;
    if (remoteAudioRef.current && rtc.remoteStream) remoteAudioRef.current.srcObject = rtc.remoteStream;
    setCanSpeaker(typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype);
  }, [rtc.remoteStream, rtc.localStream, activeCall?.type]);

  // point the store at the active remote media element (speaker routing)
  useEffect(() => {
    const el: HTMLMediaElement | null = remoteRef.current || remoteAudioRef.current;
    mediaElRef.current = el;
    return () => { if (mediaElRef.current === el) mediaElRef.current = null; };
  });

  if (!activeCall) return null;
  const { otherUser, type, direction, callId, isGroup, groupName } = activeCall;
  const isVideo = type === 'video';
  const connected = rtc.elapsed > 0 || !!rtc.remoteStream || Object.keys(rtc.groupStreams).length > 0;
  const displayName = isGroup ? (groupName || 'Group call') : (otherUser?.display_name || 'Call');

  const toggleMic = () => {
    const on = !rtc.micOn;
    rtc.localStream?.getAudioTracks().forEach((t) => { t.enabled = on; });
    setRtcPatch({ micOn: on });
  };

  const toggleCam = () => {
    const on = !rtc.camOn;
    rtc.localStream?.getVideoTracks().forEach((t) => { t.enabled = on; });
    setRtcPatch({ camOn: on });
  };

  const groupIds = Object.keys(rtc.groupStreams);

  return (
    <div className="z-call-screen">
      <div className="z-call-bg" />

      <QualityChip />

      {/* ---------------- group video: tile grid ---------------- */}
      {isGroup && isVideo && connected && (
        <div className="z-call-video-stage z-call-grid">
          <div className="z-call-tile">
            <video ref={localRef} autoPlay playsInline muted />
            <span className="z-call-tile-name">You</span>
          </div>
          {groupIds.map((uid) => (
            <div className="z-call-tile" key={uid}>
              <GroupRemoteVideo stream={rtc.groupStreams[uid]} />
              <span className="z-call-tile-name">{groupPeers[uid]?.display_name || 'Member'}</span>
            </div>
          ))}
          {groupIds.length === 0 && (
            <div className="z-call-tile z-call-tile-wait">
              <Avatar profile={null} name={groupName || '…'} size="lg" />
              <span className="z-call-tile-name">Waiting for others…</span>
            </div>
          )}
        </div>
      )}

      {/* ---------------- group voice: avatar tiles ---------------- */}
      {isGroup && !isVideo && (
        <div className="z-call-avatar-group">
          <div className="z-call-tile z-call-tile-round">
            <Avatar profile={null} name="You" size="lg" style={{ border: '3px solid rgba(255,255,255,0.25)' }} />
            <span className="z-call-tile-name">You{rtc.micOn ? '' : ' (muted)'}</span>
          </div>
          {groupIds.map((uid) => (
            <div className="z-call-tile z-call-tile-round" key={uid}>
              <Avatar profile={groupPeers[uid] || null} name={groupPeers[uid]?.display_name || 'Member'} size="lg" style={{ border: '3px solid rgba(255,255,255,0.25)' }} />
              <span className="z-call-tile-name">{groupPeers[uid]?.display_name || 'Member'}</span>
            </div>
          ))}
          {groupIds.length === 0 && (
            <div className="z-call-tile z-call-tile-round z-call-tile-wait">
              <Avatar profile={null} name={groupName?.slice(0, 2) || 'G'} size="lg" />
              <span className="z-call-tile-name">Waiting for others to join…</span>
            </div>
          )}
          <div className="z-call-name" style={{ marginTop: 14 }}>{groupName}</div>
          <div className="z-call-sub">
            {!connected
              ? (direction === 'outgoing' ? 'Ringing…' : 'Connecting…')
              : formatDuration(rtc.elapsed)}
            {connected && <span className="dot" />}
          </div>
        </div>
      )}

      {/* ---------------- 1:1 video ---------------- */}
      {!isGroup && isVideo && connected && (
        <div className="z-call-video-stage">
          <video ref={remoteRef} className="remote" autoPlay playsInline muted={false} />
          <video ref={localRef} className="local" autoPlay playsInline muted />
          <div className="z-call-video-label">{displayName}</div>
        </div>
      )}

      {/* ---------------- 1:1 voice ---------------- */}
      {!isGroup && !isVideo && (
        <>
          <audio ref={remoteAudioRef} autoPlay playsInline />
          <audio ref={(el) => { if (el && rtc.localStream && el.srcObject !== rtc.localStream) { el.srcObject = rtc.localStream; el.muted = true; } }} autoPlay playsInline />
          <div className="z-call-avatar" style={{ zIndex: 2 }}>
            <Avatar profile={otherUser} size="xl" style={{ margin: '0 auto 16px', border: '4px solid rgba(255,255,255,0.2)' }} />
            <div className="z-call-name">{displayName}</div>
            <div className="z-call-sub">
              {!connected
                ? (direction === 'outgoing' ? 'Ringing…' : 'Connecting…')
                : formatDuration(rtc.elapsed)}
              {connected && <span className="dot" />}
            </div>
            <div className="z-call-sub" style={{ fontSize: 13 }}>
              {isVideo ? '📹 Video call' : '📞 Voice call'} · encrypted
            </div>
          </div>
        </>
      )}

      {!isGroup && isVideo && !connected && (
        <div className="z-call-avatar" style={{ zIndex: 4 }}>
          <Avatar profile={otherUser} size="xl" style={{ margin: '0 auto 16px', border: '4px solid rgba(255,255,255,0.2)' }} />
          <div className="z-call-name">{displayName}</div>
          <div className="z-call-sub">
            {direction === 'outgoing' ? 'Ringing…' : 'Connecting…'}
          </div>
        </div>
      )}

      <div className="z-call-actions">
        <button className={`z-call-btn${rtc.micOn ? '' : ' off'}`} onClick={toggleMic} title="Microphone">
          {rtc.micOn ? <Mic size={22} /> : <MicOff size={22} />}
        </button>
        <button
          className={`z-call-btn${rtc.camOn && isVideo ? '' : ' off'}`}
          onClick={toggleCam}
          title="Camera"
          style={{ opacity: isVideo ? 1 : 0.45 }}
          disabled={!isVideo}
        >
          {rtc.camOn && isVideo ? <Video size={22} /> : <VideoOff size={22} />}
        </button>
        <button
          className="z-call-btn"
          onClick={() => { switchCamera().catch(() => {}); }}
          title="Switch camera"
          style={{ opacity: isVideo ? 1 : 0.45 }}
          disabled={!isVideo}
        >
          <RefreshCw size={20} />
        </button>
        <button
          className="z-call-btn"
          onClick={() => { toggleSpeaker().catch(() => {}); }}
          title="Speaker"
          style={{ display: canSpeaker ? 'flex' : 'none' }}
        >
          <Volume2 size={20} />
        </button>
        <button className="z-call-btn" onClick={() => setShowDev(true)} title="Call settings">
          <Settings size={20} />
        </button>
        <button className="z-call-btn reject" onClick={endCall} title="End call">
          <PhoneOff size={24} />
        </button>
      </div>

      <div className="z-call-hint">
        {connected
          ? `${isGroup ? `Group ${type} call · ${groupIds.length + 1} connected` : `Call in progress · ${formatDuration(rtc.elapsed)}`}`
          : 'Connecting peer-to-peer media… if it takes long, the other side will still see the call ring.'}
      </div>

      {showDev && <CallSettingsModal onClose={() => setShowDev(false)} />}
      <span className="z-call-id" data-call-id={callId} style={{ display: 'none' }} />
      {!isGroup && inCallPeerId && <span style={{ display: 'none' }}>{inCallPeerId}</span>}
    </div>
  );
}

/** remote tile for group video — one <video> per peer */
function GroupRemoteVideo({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current && stream) ref.current.srcObject = stream;
  }, [stream]);
  return <video ref={ref} autoPlay playsInline muted={false} />;
}
