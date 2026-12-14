'use client';
import React, { useEffect, useState } from 'react';
import { useApp } from '../lib/store';
import { WALLPAPERS } from './Sidebar';
import { Check, VolumeX, Clock, Bell, BellOff, X, Mic, Camera, PhoneOff, Phone, Video } from './Icons';

/* ---------------- generic confirm ---------------- */

export function ConfirmDialog({
  title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel',
  danger, onConfirm, onCancel,
}: {
  title: string; message: React.ReactNode; confirmLabel?: string; cancelLabel?: string;
  danger?: boolean; onConfirm: () => void; onCancel: () => void;
}) {
  return (
    <div className="z-dialog-overlay" role="dialog" aria-modal="true">
      <div className="z-dialog">
        <h3>{title}</h3>
        <div className="z-dialog-msg">{message}</div>
        <div className="z-dialog-actions">
          <button className="z-btn" onClick={onCancel}>{cancelLabel}</button>
          <button className={`z-btn ${danger ? 'danger' : 'primary'}`} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- mute duration picker ---------------- */

export function MutePickerModal({ chatId, current, onClose }: {
  chatId: string; current: string | null; onClose: () => void;
}) {
  const { setChatMute } = useApp();
  const opts: { label: string; ms: number | null }[] = [
    { label: '1 hour', ms: 60 * 60 * 1000 },
    { label: '8 hours', ms: 8 * 60 * 60 * 1000 },
    { label: '1 day', ms: 24 * 60 * 60 * 1000 },
    { label: '1 week', ms: 7 * 24 * 60 * 60 * 1000 },
    { label: 'Until I turn it off', ms: 3650 * 24 * 60 * 60 * 1000 },
  ];
  return (
    <div className="z-dialog-overlay" onClick={onClose}>
      <div className="z-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="z-dialog-head">
          <VolumeX size={18} /> <h3>Mute notifications</h3>
          <button className="z-icon-btn" onClick={onClose}><X size={16} /></button>
        </div>
        {opts.map((o) => (
          <button
            key={o.label}
            className="z-mute-opt"
            onClick={async () => {
              await setChatMute(chatId, new Date(Date.now() + o.ms!).toISOString());
              onClose();
            }}
          >
            <Clock size={16} /> {o.label}
          </button>
        ))}
        <button
          className="z-mute-opt unmute"
          onClick={async () => { await setChatMute(chatId, null); onClose(); }}
        >
          <Bell size={16} /> Unmute this chat
        </button>
        {current && (
          <div className="z-hint" style={{ padding: '8px 4px 0' }}>
            Currently muted until {new Date(current).toLocaleString()}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------- wallpaper picker modal ---------------- */

export function WallpaperModal({ onClose }: { onClose: () => void }) {
  const { me, updateProfile } = useApp();
  return (
    <div className="z-dialog-overlay" onClick={onClose}>
      <div className="z-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="z-dialog-head">
          <h3>Chat wallpaper</h3>
          <button className="z-icon-btn" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="z-wall-grid" style={{ padding: '4px 0 8px' }}>
          {WALLPAPERS.map((w) => (
            <button
              key={w.key}
              title={w.label}
              className={`z-wall-swatch${(me?.wallpaper || 'default') === w.key ? ' active' : ''}`}
              style={{ background: w.swatch, width: 72, height: 72 }}
              onClick={() => { updateProfile({ wallpaper: w.key }); onClose(); }}
            >
              {(me?.wallpaper || 'default') === w.key && <Check size={16} />}
            </button>
          ))}
        </div>
        <div className="z-hint">Applies to every chat on your account.</div>
      </div>
    </div>
  );
}

/* ---------------- call device settings ---------------- */

interface DeviceOption { deviceId: string; label: string; kind: MediaDeviceKind; }

export function CallSettingsModal({ onClose }: { onClose: () => void }) {
  const { setToast } = useApp();
  const [devices, setDevices] = useState<DeviceOption[]>([]);
  const [mic, setMic] = useState(() => localStorage.getItem('zangi-mic') || '');
  const [cam, setCam] = useState(() => localStorage.getItem('zangi-cam') || '');
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      } catch {
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
        catch { setDenied(true); return; }
      }
      try {
        const list = await navigator.mediaDevices.enumerateDevices();
        setDevices(list
          .filter((d) => d.deviceId && (d.kind === 'audioinput' || d.kind === 'videoinput'))
          .map((d) => ({ deviceId: d.deviceId, label: d.label || `${d.kind === 'audioinput' ? 'Microphone' : 'Camera'} ${d.deviceId.slice(0, 4)}`, kind: d.kind })));
      } catch { /* ignore */ }
    })();
    return () => { stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  const mics = devices.filter((d) => d.kind === 'audioinput');
  const cams = devices.filter((d) => d.kind === 'videoinput');

  return (
    <div className="z-dialog-overlay" onClick={onClose}>
      <div className="z-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="z-dialog-head">
          <Mic size={18} /> <h3>Call devices</h3>
          <button className="z-icon-btn" onClick={onClose}><X size={16} /></button>
        </div>
        {denied ? (
          <div className="z-hint" style={{ padding: '8px 0' }}>
            Microphone/camera access is blocked. Allow access in your browser's site settings to see devices.
          </div>
        ) : (
          <>
            <div className="z-section-label" style={{ paddingLeft: 0 }}>Microphone</div>
            {mics.length === 0 && <div className="z-hint">Detecting…</div>}
            {mics.map((d) => (
              <button
                key={d.deviceId}
                className={`z-device-opt${mic === d.deviceId || (!mic && d === mics[0]) ? ' active' : ''}`}
                onClick={() => { setMic(d.deviceId); localStorage.setItem('zangi-mic', d.deviceId); setToast('Microphone saved'); }}
              >
                <Mic size={15} /> <span>{d.label}</span>
                {(mic === d.deviceId || (!mic && d === mics[0])) && <Check size={15} style={{ marginLeft: 'auto' }} />}
              </button>
            ))}
            <div className="z-section-label" style={{ paddingLeft: 0 }}>Camera</div>
            {cams.map((d) => (
              <button
                key={d.deviceId}
                className={`z-device-opt${cam === d.deviceId || (!cam && d === cams[0]) ? ' active' : ''}`}
                onClick={() => { setCam(d.deviceId); localStorage.setItem('zangi-cam', d.deviceId); setToast('Camera saved'); }}
              >
                <Camera size={15} /> <span>{d.label}</span>
                {(cam === d.deviceId || (!cam && d === cams[0])) && <Check size={15} style={{ marginLeft: 'auto' }} />}
              </button>
            ))}
            {cams.length === 0 && <div className="z-hint">No camera detected.</div>}
          </>
        )}
      </div>
    </div>
  );
}

/* ---------------- post-call summary ---------------- */

export interface CallSummary {
  name: string;
  type: 'voice' | 'video';
  status: string;
  seconds: number;
}

export function CallSummaryModal({ summary, onClose }: { summary: CallSummary; onClose: () => void }) {
  const statusLabel: Record<string, string> = {
    ended: 'Completed', declined: 'Declined', missed: 'Missed',
    busy: 'Busy', cancelled: 'Cancelled',
  };
  const positive = summary.status === 'ended';
  const mm = String(Math.floor(summary.seconds / 60)).padStart(2, '0');
  const ss = String(summary.seconds % 60).padStart(2, '0');
  return (
    <div className="z-dialog-overlay" onClick={onClose}>
      <div className="z-dialog z-call-summary" onClick={(e) => e.stopPropagation()}>
        <div className={`z-summary-ic${positive ? ' good' : ''}`}>
          {summary.type === 'video' ? <Video size={26} /> : <Phone size={26} />}
        </div>
        <h3>{summary.name}</h3>
        <div className="z-summary-status">{statusLabel[summary.status] || summary.status}</div>
        <div className="z-summary-dur">{mm}:{ss}</div>
        <div className="z-dialog-actions">
          <button className="z-btn" onClick={onClose}>Close</button>
        </div>
        {!positive && (
          <div className="z-hint" style={{ textAlign: 'center' }}>
            {summary.status === 'missed' ? 'This call was logged in your chat history.' : ''}
          </div>
        )}
      </div>
    </div>
  );
}
