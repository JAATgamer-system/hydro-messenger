'use client';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { formatDuration } from '../lib/utils';
import Avatar from './Avatar';
import { Mic, MicOff, Video, VideoOff, PhoneOff, Settings, RefreshCw, Volume2, ChevronDown, Lock } from './Icons';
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

type Corner = 'tl' | 'tr' | 'bl' | 'br';

/** WhatsApp-style control: round button + caption underneath */
function Ctl({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="z-call-ctl">
      {children}
      <span className="z-call-ctl-label">{label}</span>
    </div>
  );
}

export default function ActiveCallScreen({ minimized = false, onMinimize }: { minimized?: boolean; onMinimize?: () => void }) {
  const {
    activeCall, rtc, setRtcPatch, endCall, inCallPeerId,
    groupPeers, mediaElRef, switchCamera, toggleSpeaker, upgradeToVideo,
  } = useApp();
  const [showDev, setShowDev] = useState(false);
  const [swapped, setSwapped] = useState(false);
  const [corner, setCorner] = useState<Corner>('tr');
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const dragStart = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const pipRef = useRef<HTMLDivElement>(null);
  const dropRect = useRef<DOMRect | null>(null);

  // FLIP snap: glide from where the finger let go into the chosen corner
  useLayoutEffect(() => {
    const el = pipRef.current;
    const from = dropRect.current;
    dropRect.current = null;
    if (!el || !from) return;
    const to = el.getBoundingClientRect();
    el.style.transition = 'none';
    el.style.transform = `translate(${from.left - to.left}px, ${from.top - to.top}px)`;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.style.transition = '';
      el.style.transform = '';
    }));
  }, [corner]);

  const remoteRef = useRef<HTMLVideoElement>(null);
  const localRef = useRef<HTMLVideoElement>(null);
  const previewRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const [canSpeaker, setCanSpeaker] = useState(false);

  useEffect(() => {
    if (remoteRef.current && rtc.remoteStream && remoteRef.current.srcObject !== rtc.remoteStream) remoteRef.current.srcObject = rtc.remoteStream;
    if (localRef.current && rtc.localStream && localRef.current.srcObject !== rtc.localStream) localRef.current.srcObject = rtc.localStream;
    if (previewRef.current && rtc.localStream && previewRef.current.srcObject !== rtc.localStream) previewRef.current.srcObject = rtc.localStream;
    if (remoteAudioRef.current && rtc.remoteStream && remoteAudioRef.current.srcObject !== rtc.remoteStream) remoteAudioRef.current.srcObject = rtc.remoteStream;
    setCanSpeaker(typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype);
  });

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
  const hasLocalVideo = !!rtc.localStream?.getVideoTracks().length;
  const hasRemoteVideo = !!rtc.remoteStream?.getVideoTracks().length;
  const reconnecting = rtc.phase === 'reconnecting';
  const statusText = reconnecting
    ? 'Reconnecting…'
    : connected
      ? formatDuration(rtc.elapsed)
      : direction === 'outgoing'
        ? (isGroup ? 'Ringing…' : rtc.phase === 'ringing' ? 'Ringing…' : 'Calling…')
        : 'Connecting…';

  const toggleMic = () => {
    const on = !rtc.micOn;
    rtc.localStream?.getAudioTracks().forEach((t) => { t.enabled = on; });
    setRtcPatch({ micOn: on });
  };

  const toggleCam = () => {
    // voice call → video (WhatsApp: tap the camera to switch)
    if (!hasLocalVideo) { if (!isGroup) upgradeToVideo().catch(() => {}); return; }
    const on = !rtc.camOn;
    rtc.localStream?.getVideoTracks().forEach((t) => { t.enabled = on; });
    setRtcPatch({ camOn: on });
  };

  /* ---- draggable self-view: drag to any corner, tap to swap big/small ---- */
  const onPipDown = (e: React.PointerEvent) => {
    dragStart.current = { x: e.clientX, y: e.clientY, moved: false };
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ignore */ }
  };
  const onPipMove = (e: React.PointerEvent) => {
    const s = dragStart.current;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.moved && Math.hypot(dx, dy) < 6) return;
    s.moved = true;
    setDrag({ dx, dy });
  };
  const onPipUp = () => {
    const s = dragStart.current;
    dragStart.current = null;
    if (!s) return;
    if (!s.moved) { setSwapped((v) => !v); setDrag(null); return; }
    const stage = stageRef.current?.getBoundingClientRect();
    const pip = pipRef.current?.getBoundingClientRect();
    if (stage && pip) {
      dropRect.current = pip;
      const cx = pip.left + pip.width / 2 - stage.left;
      const cy = pip.top + pip.height / 2 - stage.top;
      setCorner(`${cy < stage.height / 2 ? 't' : 'b'}${cx < stage.width / 2 ? 'l' : 'r'}` as Corner);
    }
    setDrag(null);
  };

  const groupIds = Object.keys(rtc.groupStreams);
  const showPip = hasLocalVideo && rtc.camOn;
  const pipStyle: React.CSSProperties = drag ? { transform: `translate(${drag.dx}px, ${drag.dy}px)`, transition: 'none' } : {};
  const bgUrl = !isGroup ? otherUser?.avatar_url : null;

  return (
    <div className={`z-call-screen v54${minimized ? ' minimized' : ''}`} data-phase={rtc.phase || ''} aria-hidden={minimized}>
      <div className="z-call-bg" />
      {bgUrl && <div className="z-call-backdrop" style={{ backgroundImage: `url("${bgUrl}")` }} />}

      {/* ---------------- top bar ---------------- */}
      <div className="z-call-top">
        <button className="z-call-top-btn" onClick={onMinimize} title="Minimize" aria-label="Minimize call">
          <ChevronDown size={22} />
        </button>
        <div className="z-call-e2e"><Lock size={11} /> End-to-end encrypted</div>
        <QualityChip />
      </div>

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
          <div className="z-call-sub z-call-status" data-reconnecting={reconnecting || undefined}>
            {statusText}
            {connected && !reconnecting && <span className="dot" />}
          </div>
        </div>
      )}

      {/* ---------------- 1:1 video (connected) ---------------- */}
      {!isGroup && isVideo && connected && (
        <div className={`z-call-video-stage z-call-stage-1v1${swapped ? ' swapped' : ''}`} ref={stageRef}>
          <div className={`z-call-feed ${swapped ? 'pip' : 'big'}`} data-corner={swapped ? corner : undefined}
            ref={swapped ? pipRef : undefined} style={swapped ? pipStyle : undefined}
            onPointerDown={swapped ? onPipDown : undefined} onPointerMove={swapped ? onPipMove : undefined}
            onPointerUp={swapped ? onPipUp : undefined}>
            <video ref={remoteRef} className="remote" autoPlay playsInline muted={false} />
            {!hasRemoteVideo && (
              <div className="z-call-feed-off">
                <Avatar profile={otherUser} size={swapped ? 'md' : 'xl'} />
                {!swapped && <span>{displayName}’s camera is off</span>}
              </div>
            )}
          </div>
          {(showPip || swapped) && (
            <div className={`z-call-feed ${swapped ? 'big' : 'pip'}`} data-corner={swapped ? undefined : corner}
              ref={swapped ? undefined : pipRef} style={swapped ? undefined : pipStyle}
              onPointerDown={swapped ? undefined : onPipDown} onPointerMove={swapped ? undefined : onPipMove}
              onPointerUp={swapped ? undefined : onPipUp} title={swapped ? undefined : 'Drag to move · tap to swap'}>
              <video ref={localRef} className="local mirror" autoPlay playsInline muted />
              {!showPip && <div className="z-call-feed-off"><span>Your camera is off</span></div>}
            </div>
          )}
          <div className="z-call-video-label">
            <span className="z-call-name">{displayName}</span>
            <span className="z-call-status" data-reconnecting={reconnecting || undefined}>{statusText}</span>
          </div>
          {!hasLocalVideo && (
            <button className="z-call-upgrade-pill" onClick={() => upgradeToVideo().catch(() => {})} title="Turn on camera">
              <Video size={16} /> {displayName} switched to video · Turn on your camera
            </button>
          )}
        </div>
      )}

      {/* ---------------- 1:1 voice, or video still ringing ---------------- */}
      {!isGroup && (!isVideo || !connected) && (
        <>
          {isVideo && hasLocalVideo && (
            <video ref={previewRef} className="z-call-self-preview mirror" autoPlay playsInline muted />
          )}
          <div className="z-call-avatar" style={{ zIndex: 4 }}>
            <div className={`z-call-rings${connected ? '' : ' live'}`}>
              <Avatar profile={otherUser} size="xl" style={{ margin: '0 auto', border: '4px solid rgba(255,255,255,0.2)' }} />
            </div>
            <div className="z-call-name">{displayName}</div>
            <div className="z-call-sub z-call-status" data-reconnecting={reconnecting || undefined}>
              {statusText}
              {connected && !reconnecting && <span className="dot" />}
            </div>
            <div className="z-call-sub z-call-kind">
              {isVideo ? 'Hydro video call' : 'Hydro voice call'}
            </div>
          </div>
        </>
      )}
      {!isGroup && (
        <>
          <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: isVideo && connected ? 'none' : undefined }} muted={isVideo && connected} />
        </>
      )}

      {/* ---------------- controls tray ---------------- */}
      <div className="z-call-actions z-call-tray">
        <Ctl label={!hasLocalVideo ? 'Video' : rtc.camOn ? 'Camera' : 'Camera off'}>
          <button
            className={`z-call-btn${!hasLocalVideo ? '' : rtc.camOn ? ' on' : ' off'}`}
            onClick={toggleCam}
            title="Camera"
            disabled={isGroup && !isVideo}
            style={{ opacity: isGroup && !isVideo ? 0.45 : 1 }}
          >
            {hasLocalVideo && rtc.camOn ? <Video size={22} /> : <VideoOff size={22} />}
          </button>
        </Ctl>
        <Ctl label={rtc.micOn ? 'Mute' : 'Unmute'}>
          <button className={`z-call-btn${rtc.micOn ? '' : ' off'}`} onClick={toggleMic} title="Microphone" aria-pressed={!rtc.micOn}>
            {rtc.micOn ? <Mic size={22} /> : <MicOff size={22} />}
          </button>
        </Ctl>
        {hasLocalVideo && (
          <Ctl label="Flip">
            <button className="z-call-btn" onClick={() => { switchCamera().catch(() => {}); }} title="Switch camera">
              <RefreshCw size={20} />
            </button>
          </Ctl>
        )}
        {canSpeaker && (
          <Ctl label="Speaker">
            <button className="z-call-btn" onClick={() => { toggleSpeaker().catch(() => {}); }} title="Speaker">
              <Volume2 size={20} />
            </button>
          </Ctl>
        )}
        <Ctl label="More">
          <button className="z-call-btn" onClick={() => setShowDev(true)} title="Call settings">
            <Settings size={20} />
          </button>
        </Ctl>
        <Ctl label="End">
          <button className="z-call-btn reject" onClick={endCall} title="End call">
            <PhoneOff size={24} />
          </button>
        </Ctl>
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
