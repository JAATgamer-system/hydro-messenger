'use client';
import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../../lib/store';
import { supabase } from '../../lib/supabase';
import { APP_VERSION, RELEASE_NOTES } from '../../lib/version';
import { copyText } from '../../lib/utils';
import { LANGS } from '../../lib/i18n';
import {
  Bell, Shield, Database, Monitor, HelpCircle,
  Info, KeyRound, Trash2, Check, Copy, LogOut, Eye, EyeOff, MessageSquare,
  Clock, Users, Volume2, ChevronRight, Video, Mic, Play, Download, Phone, Zap, PhoneIncoming, Globe,
} from '../Icons';
import { playMsg } from '../../lib/sfx';

/* ---------------- shared atoms ---------------- */

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={`z-switch${on ? ' on' : ''}`}
      onClick={() => onChange(!on)}
    >
      <span className="z-knob" />
    </button>
  );
}

function Row({ icon, title, sub, right, onClick, danger }: {
  icon?: React.ReactNode; title: string; sub?: string;
  right?: React.ReactNode; onClick?: () => void; danger?: boolean;
}) {
  const Cmp: React.ElementType = onClick ? 'button' : 'div';
  return (
    <Cmp className={`z-set-row${danger ? ' danger' : ''}`} onClick={onClick}>
      {icon && <span className="z-set-ic">{icon}</span>}
      <span className="z-set-txt">
        <span className="z-set-title">{title}</span>
        {sub && <span className="z-set-sub">{sub}</span>}
      </span>
      {right}
    </Cmp>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <div className="z-section-label">{label}</div>
      <div className="z-set-group">{children}</div>
    </>
  );
}

/* ---------------- 1. Notifications ---------------- */

export function NotificationsScreen() {
  const { prefs, setPref, setToast, pushStatus, subscribePush } = useApp();
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>('default');

  useEffect(() => {
    setPerm(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
  }, []);

  const enable = async () => {
    if (typeof Notification === 'undefined') return;
    const p = await Notification.requestPermission();
    setPerm(p);
    setToast(p === 'granted' ? 'Browser notifications enabled' : 'Permission denied by browser');
    if (p === 'granted') setPref('notifications', true);
  };

  const test = () => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      setToast('Enable browser notifications first'); return;
    }
    new Notification('Hydro test 🔔', { body: 'Notifications are working on this device.' });
    if (prefs.sound) playMsg();
  };

  return (
    <div>
      <Section label="Push notifications">
        <Row
          icon={<Bell size={18} />} title="Desktop notifications"
          sub={perm === 'granted' ? 'Allowed by browser' : perm === 'denied' ? 'Blocked by browser settings' : 'Not enabled yet'}
          right={<Toggle on={prefs.notifications} onChange={(v) => setPref('notifications', v)} label="notifications" />}
        />
        <Row
          icon={<PhoneIncoming size={18} />} title="Ring when app is closed"
          sub={
            pushStatus === 'on'
              ? 'On — OS notification with Accept/Decline even with Hydro closed'
              : pushStatus === 'unsupported'
                ? 'Not supported by this browser'
                : 'Off — turn on to get calls while Hydro is fully closed'
          }
          right={(
            <Toggle
              on={pushStatus === 'on'}
              label="push-closed"
              onChange={(v) => {
                subscribePush(v).then((ok) => {
                  if (!ok && v) setToast('Could not enable push notifications');
                  else if (ok && !v) setToast('Push notifications off');
                });
              }}
            />
          )}
        />
        <Row
          icon={<MessageSquare size={18} />} title="Message previews"
          sub="Show message text in the notification body"
          right={<Toggle on={prefs.previews} onChange={(v) => setPref('previews', v)} label="previews" />}
        />
        <Row
          icon={<Volume2 size={18} />} title="Notification sound"
          sub="Play a sound for incoming messages"
          right={<Toggle on={prefs.sound} onChange={(v) => setPref('sound', v)} label="sound" />}
        />
      </Section>

      <Section label="Sound & vibration">
        <Row
          icon={<Phone size={18} />} title="Call ringtone"
          sub="Real ringtone while someone is calling you"
          right={<Toggle on={prefs.ringtone} onChange={(v) => setPref('ringtone', v)} label="ringtone" />}
        />
        <Row
          icon={<Zap size={18} />} title="Vibrate"
          sub="Buzz the device for new messages and incoming calls"
          right={<Toggle on={prefs.vibrate} onChange={(v) => setPref('vibrate', v)} label="vibrate" />}
        />
      </Section>

      <Section label="Browser permission">
        <Row
          icon={<Shield size={18} />}
          title={perm === 'granted' ? 'Permission granted' : 'Grant notification permission'}
          sub={perm === 'denied' ? 'Open your browser site settings to unblock' : 'Needed for alerts when the tab is in background'}
          right={perm !== 'granted' && perm !== 'unsupported' ? (
            <button className="z-btn primary sm" onClick={enable}>Enable</button>
          ) : <Check size={17} style={{ color: 'var(--z-accent-2)' }} />}
        />
        <Row
          icon={<Bell size={18} />} title="Send a test notification"
          sub="Verify alerts on this device"
          right={<button className="z-btn sm" onClick={test}>Test</button>}
        />
      </Section>
    </div>
  );
}

/* ---------------- 2. Privacy ---------------- */

export function PrivacyScreen() {
  const { prefs, setPref, openScreen } = useApp();
  return (
    <div>
      <Section label="Messaging">
        <Row
          icon={<Check size={18} />} title="Read receipts"
          sub="Let others see when you've read their messages (✓✓ turns blue)"
          right={<Toggle on={prefs.readReceipts} onChange={(v) => setPref('readReceipts', v)} label="read receipts" />}
        />
        <Row
          icon={<MessageSquare size={18} />} title="Typing indicator"
          sub="Show others when you're typing in a chat"
          right={<Toggle on={prefs.typing} onChange={(v) => setPref('typing', v)} label="typing" />}
        />
        <Row
          icon={<Clock size={18} />} title="Last seen & online"
          sub="Let people see when you were last active"
          right={<Toggle on={prefs.lastSeen} onChange={(v) => setPref('lastSeen', v)} label="last seen" />}
        />
      </Section>
      <Section label="Who can reach me">
        <Row
          icon={<Shield size={18} />} title="Hydro number hidden"
          sub="Your 10-digit number is never listed in any public directory"
        />
        <Row
          icon={<Users size={18} />} title="Blocked users"
          sub="Manage people who can't message you"
          onClick={() => openScreen('blocked')}
        />
      </Section>
      <Section label="Data">
        <Row
          icon={<Eye size={18} />} title="Local-only history"
          sub="Chats are end-to-end style — we never sell your data"
        />
      </Section>
    </div>
  );
}

/* ---------------- 3. Appearance ---------------- */

export function AppearanceScreen() {
  const { theme, setTheme, me, updateProfile, prefs, setPref } = useApp();
  const themes: { id: 'light' | 'dark' | 'system' | 'gold'; label: string; sub: string; css: string }[] = [
    { id: 'light', label: 'Light', sub: 'Classic white', css: 'linear-gradient(135deg,#ffffff,#f1f5f9)' },
    { id: 'dark', label: 'Dark', sub: 'Easy on the eyes', css: 'linear-gradient(135deg,#0f172a,#1e293b)' },
    { id: 'system', label: 'System', sub: 'Match your device', css: 'linear-gradient(135deg,#ffffff 50%,#0f172a 50%)' },
    { id: 'gold', label: 'Gold', sub: 'Warm golden', css: 'linear-gradient(135deg,#14100a,#4a3410)' },
  ];
  const wallpapers = [
    { key: 'default', label: 'Default', swatch: 'linear-gradient(135deg, #f0fdfa, #ecfeff)' },
    { key: 'dots', label: 'Dots', swatch: 'radial-gradient(#67e8f9 1.5px, #f0fdfa 1.5px)' },
    { key: 'ocean', label: 'Ocean', swatch: 'linear-gradient(135deg, #0ea5e9, #14b8a6)' },
    { key: 'sunset', label: 'Sunset', swatch: 'linear-gradient(135deg, #f97316, #ec4899)' },
    { key: 'dark', label: 'Midnight', swatch: 'linear-gradient(135deg, #0f172a, #1e293b)' },
  ];
  return (
    <div>
      <Section label="Theme">
        <div className="z-theme-grid">
          {themes.map((th) => (
            <button
              key={th.id}
              className={`z-theme-card${theme === th.id ? ' active' : ''}`}
              onClick={() => setTheme(th.id)}
            >
              <span className="z-theme-preview" style={{ background: th.css }} />
              <span className="z-theme-label">{th.label}</span>
              <span className="z-theme-sub">{th.sub}</span>
              {theme === th.id && <span className="z-theme-check"><Check size={13} /></span>}
            </button>
          ))}
        </div>
      </Section>
      <Section label="Text size">
        <div style={{ padding: '4px 14px 14px', display: 'flex', justifyContent: 'center' }}>
          <div className="z-seg">
            {([['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large']] as const).map(([id, label]) => (
              <button key={id} className={prefs.fontSize === id ? 'on' : ''} onClick={() => setPref('fontSize', id)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="z-hint" style={{ padding: '0 16px 14px' }}>
          Scales every screen, chat and menu instantly.
        </div>
      </Section>

      <Section label="Chat wallpaper">
        <div className="z-wall-grid">
          {wallpapers.map((w) => (
            <button
              key={w.key}
              title={w.label}
              className={`z-wall-swatch${(me?.wallpaper || 'default') === w.key ? ' active' : ''}`}
              style={{ background: w.swatch }}
              onClick={() => updateProfile({ wallpaper: w.key })}
            >
              {(me?.wallpaper || 'default') === w.key && <Check size={14} />}
            </button>
          ))}
        </div>
      </Section>
    </div>
  );
}

/* ---------------- 4. Language ---------------- */

export function LanguageScreen() {
  const { lang, setLang, t } = useApp();
  return (
    <div>
      <Section label="App language">
        {LANGS.map((l) => (
          <Row
            key={l.code}
            title={`${l.flag}  ${l.label}`}
            sub={l.native}
            onClick={() => setLang(l.code)}
            right={lang === l.code
              ? <span className="z-lang-check"><Check size={16} /></span>
              : <span style={{ width: 16 }} />}
          />
        ))}
      </Section>
      <Section label="Preview">
        <div className="z-lang-preview">
          <div><b>{t('chats')}</b> · {t('contacts')} · {t('settings')}</div>
          <div style={{ marginTop: 6, color: 'var(--z-muted)', fontSize: 13 }}>
            {t('search')}
          </div>
        </div>
      </Section>
    </div>
  );
}

/* ---------------- 5. Storage & data ---------------- */

export function StorageScreen() {
  const { me, setToast, prefs, setPref } = useApp();
  const [stats, setStats] = useState<{ sent: number; chats: number; media: number } | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!me) return;
    (async () => {
      const [{ count: sent }, { count: chats }, { count: media }] = await Promise.all([
        import('../../lib/supabase').then(({ supabase }) =>
          supabase.from('messages').select('*', { count: 'exact', head: true }).eq('sender_id', me.id)),
        import('../../lib/supabase').then(({ supabase }) =>
          supabase.from('chat_members').select('*', { count: 'exact', head: true }).eq('user_id', me.id)),
        import('../../lib/supabase').then(({ supabase }) =>
          supabase.from('messages').select('*', { count: 'exact', head: true })
            .eq('sender_id', me.id).in('type', ['image', 'file'])),
      ]);
      setStats({ sent: sent ?? 0, chats: chats ?? 0, media: media ?? 0 });
    })();
  }, [me]);

  const clearCache = () => {
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith('zangi-draft-') || k === 'zangi-dismissed-update')
        .forEach((k) => localStorage.removeItem(k));
      setToast('Local drafts and cache cleared');
    } catch { setToast('Could not clear cache'); }
  };

  const exportData = async () => {
    if (!me || exporting) return;
    setExporting(true);
    try {
      const { supabase } = await import('../../lib/supabase');
      const [{ data: members }, { data: chats }] = await Promise.all([
        supabase.from('chat_members').select('*').eq('user_id', me.id),
        supabase.from('chats').select('*'),
      ]);
      const myChatIds = (members || []).map((m: any) => m.chat_id);
      const { data: messages } = myChatIds.length
        ? await supabase.from('messages').select('*').in('chat_id', myChatIds)
            .order('created_at', { ascending: true }).limit(10000)
        : { data: [] };
      const payload = {
        exported_at: new Date().toISOString(),
        app: 'Hydro clone v' + (typeof window !== 'undefined' ? '3' : '3'),
        profile: me,
        chat_members: members || [],
        chats: (chats || []).filter((c: any) => myChatIds.includes(c.id)),
        messages: messages || [],
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `zangi-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setToast(`Export ready — ${(payload.messages as any[]).length} messages`);
    } catch {
      setToast('Export failed');
    }
    setExporting(false);
  };

  return (
    <div>
      <Section label="Your usage">
        <div className="z-stat-grid">
          <div className="z-stat"><b>{stats ? stats.sent : '…'}</b><span>messages sent</span></div>
          <div className="z-stat"><b>{stats ? stats.chats : '…'}</b><span>chats</span></div>
          <div className="z-stat"><b>{stats ? stats.media : '…'}</b><span>files & photos</span></div>
        </div>
      </Section>
      <Section label="Media & data">
        <Row
          icon={<Play size={18} />} title="Auto-download media"
          sub="Download photos, videos and files as they arrive"
          right={<Toggle on={prefs.autoDownload} onChange={(v) => setPref('autoDownload', v)} label="auto download" />}
        />
        <Row
          icon={<Eye size={18} />} title="Data saver"
          sub="Images load only when you tap them — saves mobile data"
          right={<Toggle on={prefs.saveData} onChange={(v) => setPref('saveData', v)} label="data saver" />}
        />
        <Row
          icon={<Download size={18} />} title="Export my data"
          sub="Download profile, chats and messages as JSON"
          onClick={exporting ? undefined : exportData}
          right={exporting ? <span className="z-spinner sm" /> : <button className="z-btn sm" onClick={exportData}>Export</button>}
        />
      </Section>
      <Section label="Local storage">
        <Row
          icon={<Database size={18} />} title="Clear local cache"
          sub="Removes drafts and dismissed popups from this device"
          right={<button className="z-btn sm" onClick={clearCache}>Clear</button>}
        />
        <Row
          icon={<Shield size={18} />} title="Media lives in the cloud"
          sub="Files are stored in encrypted storage buckets — delete a message to remove them"
        />
      </Section>
    </div>
  );
}

/* ---------------- 6. Keyboard shortcuts ---------------- */

const SHORTCUTS: { keys: string; what: string }[] = [
  { keys: 'Ctrl / ⌘ + K', what: 'Focus chat search' },
  { keys: 'Ctrl / ⌘ + /', what: 'Open this shortcuts list' },
  { keys: 'Esc', what: 'Close any popup, modal or screen' },
  { keys: 'Enter', what: 'Send message' },
  { keys: 'Shift + Enter', what: 'New line in a message' },
  { keys: 'Ctrl / ⌘ + Shift + N', what: 'Start a new chat' },
];

export function ShortcutsScreen() {
  return (
    <div>
      <Section label="Available shortcuts">
        {SHORTCUTS.map((s) => (
          <div key={s.keys} className="z-shortcut-row">
            <span>{s.what}</span>
            <kbd>{s.keys}</kbd>
          </div>
        ))}
      </Section>
      <div className="z-hint">Shortcuts work anywhere in the app — try pressing Ctrl + / right now.</div>
    </div>
  );
}

/* ---------------- 7. Sessions ---------------- */

export function SessionsScreen() {
  const { setToast, signOut, openScreen } = useApp();
  const [session, setSession] = useState<{ created_at?: string; id?: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    import('../../lib/supabase').then(({ supabase }) =>
      supabase.auth.getSession().then(({ data }) => {
        const s = data.session as unknown as { created_at?: string; id?: string } | null;
        setSession(s ? { created_at: s.created_at, id: s.id } : null);
      }));
  }, []);

  const signOutOthers = async () => {
    setBusy(true);
    try {
      await import('../../lib/supabase').then(({ supabase }) =>
        supabase.auth.signOut({ scope: 'others' }));
      setToast('Other sessions signed out');
    } catch { setToast('Could not sign out other sessions'); }
    setBusy(false);
  };

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const device = /Android/i.test(ua) ? 'Android device'
    : /iPhone|iPad/i.test(ua) ? 'iOS device'
    : /Mac/i.test(ua) ? 'Mac'
    : /Windows/i.test(ua) ? 'Windows PC'
    : 'This device';

  return (
    <div>
      <Section label="Current session">
        <Row
          icon={<Monitor size={18} />}
          title={device}
          sub={session?.created_at ? `Signed in ${new Date(session.created_at).toLocaleString()}` : 'Active now'}
          right={<span className="z-dot-online" />}
        />
      </Section>
      <Section label="Security">
        <Row
          icon={<LogOut size={18} />} title="Sign out other sessions"
          sub="Ends this account on every other device"
          onClick={busy ? undefined : signOutOthers}
          right={busy ? <span className="z-spinner sm" /> : undefined}
        />
        <Row
          icon={<KeyRound size={18} />} title="Change password"
          sub="Update your account password"
          onClick={() => openScreen('password')}
          right={<ChevronRight size={16} style={{ color: 'var(--z-muted)' }} />}
        />
      </Section>
      <div className="z-hint">Sessions are managed by Supabase Auth — one account, every device.</div>
    </div>
  );
}

/* ---------------- 8. Help & FAQ ---------------- */

const FAQ: { q: string; a: string }[] = [
  { q: 'How do I add someone?', a: 'Tap + → New chat, or search their @username or 10-digit Hydro number in the search bar. Hydro has no public phone directory — you connect only with people you know.' },
  { q: 'Are my messages private?', a: 'Yes. Chats are protected end-to-end style: only members of a chat can read it, enforced by row-level security in the database.' },
  { q: 'Why is my number hidden?', a: 'Your Hydro Private Number works like a nickname — it is never listed publicly, and only people you share it with can reach you.' },
  { q: 'How do groups work?', a: 'Tap + → New group, pick a name and members. Admins can add or remove members; anyone can leave from Group info.' },
  { q: 'How do calls work?', a: 'Voice and video calls use WebRTC directly between devices, with the app only carrying the ringing signals.' },
  { q: 'How do I get the update popup?', a: 'The app checks for a new version every 20 seconds and whenever you refocus the tab — a popup appears automatically after each release.' },
];

export function HelpScreen() {
  const [open, setOpen] = useState<number | null>(0);
  const { setToast } = useApp();
  return (
    <div>
      <Section label="Frequently asked questions">
        {FAQ.map((f, i) => (
          <div key={f.q} className={`z-faq${open === i ? ' open' : ''}`}>
            <button className="z-faq-q" onClick={() => setOpen(open === i ? null : i)}>
              <span>{f.q}</span>
              <span className="z-faq-caret">{open === i ? '−' : '+'}</span>
            </button>
            {open === i && <div className="z-faq-a">{f.a}</div>}
          </div>
        ))}
      </Section>
      <Section label="Still need help?">
        <Row
          icon={<HelpCircle size={18} />} title="Email support"
          sub="support@hydro-messenger.app"
          onClick={() => { copyText('support@hydro-messenger.app').then((ok) => setToast(ok ? 'Support email copied' : 'Could not copy')); }}
          right={<Copy size={16} style={{ color: 'var(--z-muted)' }} />}
        />
      </Section>
    </div>
  );
}

/* ---------------- 9. About ---------------- */

export function AboutScreen() {
  const { setToast } = useApp();
  const [showNotes, setShowNotes] = useState(false);
  return (
    <div>
      <div className="z-about-hero">
        <div className="z-about-logo">Z</div>
        <h3>Hydro — Private Messenger</h3>
        <div className="z-about-ver">Version {APP_VERSION}</div>
        <button
          className="z-btn sm"
          onClick={() => { copyText(APP_VERSION).then((ok) => setToast(ok ? 'Version copied' : 'Could not copy')); }}
        >
          <Copy size={14} style={{ marginRight: 6 }} /> Copy version
        </button>
      </div>
      <Section label="This release">
        <button className="z-set-row" onClick={() => setShowNotes(!showNotes)}>
          <span className="z-set-ic"><Info size={18} /></span>
          <span className="z-set-txt">
            <span className="z-set-title">What's new in v{APP_VERSION}</span>
            <span className="z-set-sub">{RELEASE_NOTES.length} improvements</span>
          </span>
          <span style={{ color: 'var(--z-muted)' }}>{showNotes ? '▾' : '▸'}</span>
        </button>
        {showNotes && (
          <ul className="z-about-notes">
            {RELEASE_NOTES.map((n) => <li key={n}>{n}</li>)}
          </ul>
        )}
      </Section>
      <Section label="Built with">
        <div className="z-about-stack">
          <span>Next.js 14</span><span>TypeScript</span><span>Supabase</span>
          <span>PostgreSQL + RLS</span><span>WebRTC</span><span>Vercel</span>
        </div>
      </Section>
      <div className="z-hint">
        A "same to same" Hydro-style private messenger. Not affiliated with Beint.
      </div>
    </div>
  );
}

/* ---------------- 10. Change password ---------------- */

export function ChangePasswordScreen() {
  const { setToast, closeScreen } = useApp();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const score = (pw.length >= 8 ? 1 : 0) + (/[A-Z]/.test(pw) ? 1 : 0) + (/\d/.test(pw) ? 1 : 0) + (/[^A-Za-z0-9]/.test(pw) ? 1 : 0);
  const canSave = pw.length >= 8 && pw === pw2 && !busy;

  const save = async () => {
    setBusy(true);
    try {
      const { supabase } = await import('../../lib/supabase');
      const { error } = await supabase.auth.updateUser({ password: pw });
      if (error) setToast(error.message);
      else { setDone(true); setToast('Password updated'); }
    } finally { setBusy(false); }
  };

  if (done) {
    return (
      <div className="z-center-state">
        <div className="z-big-check">✓</div>
        <h3>Password changed</h3>
        <p>Use your new password the next time you sign in.</p>
        <button className="z-btn primary" onClick={closeScreen}>Done</button>
      </div>
    );
  }

  return (
    <div>
      <Section label="New password">
        <div className="z-field">
          <label>Password</label>
          <div style={{ position: 'relative' }}>
            <input
              type={show ? 'text' : 'password'}
              value={pw}
              placeholder="At least 8 characters"
              onChange={(e) => setPw(e.target.value)}
            />
            <button
              className="z-input-eye"
              onClick={() => setShow(!show)}
              aria-label="Toggle password visibility"
            >
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>
        <div className="z-strength">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`z-strength-bar${score > i ? ` s${score}` : ''}`} />
          ))}
        </div>
        <div className="z-field">
          <label>Confirm password</label>
          <input
            type={show ? 'text' : 'password'}
            value={pw2}
            placeholder="Repeat the password"
            onChange={(e) => setPw2(e.target.value)}
          />
        </div>
        {pw2 && pw !== pw2 && <div className="z-form-error">Passwords don't match</div>}
      </Section>
      <div style={{ padding: '4px 16px', display: 'grid', gap: 8 }}>
        <button className="z-btn primary" disabled={!canSave} onClick={save}>
          {busy ? 'Updating…' : 'Update password'}
        </button>
        <button className="z-btn" onClick={closeScreen}>Cancel</button>
      </div>
    </div>
  );
}

/* ---------------- 11. Delete account ---------------- */

export function DeleteAccountScreen() {
  const { me, deleteAccount, setToast } = useApp();
  const [confirmName, setConfirmName] = useState('');
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);

  const ready = !!me?.username && confirmName.trim().toLowerCase() === me.username.toLowerCase() && ack && !busy;

  const doDelete = async () => {
    if (!ready) return;
    setBusy(true);
    const ok = await deleteAccount();
    if (!ok) setBusy(false);
  };

  return (
    <div className="z-danger-zone">
      <div className="z-danger-hero">
        <Trash2 size={30} />
        <h3>Delete this account</h3>
        <p>
          This permanently removes your profile, chats, messages and files.
          There is no undo — everything is erased immediately.
        </p>
      </div>
      <Section label="Step 1 — confirm your username">
        <div className="z-field">
          <label>Type <b>@{me?.username}</b> to confirm</label>
          <input
            value={confirmName}
            placeholder={me?.username || 'username'}
            onChange={(e) => setConfirmName(e.target.value)}
            autoComplete="off"
          />
        </div>
      </Section>
      <Section label="Step 2 — acknowledgement">
        <label className="z-check-row">
          <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
          <span>I understand this action is permanent and cannot be undone.</span>
        </label>
      </Section>
      <div style={{ padding: '4px 16px 24px' }}>
        <button
          className="z-btn danger big-btn"
          disabled={!ready}
          onClick={doDelete}
        >
          {busy ? 'Deleting account…' : 'Delete my account forever'}
        </button>
        {!ready && (
          <div className="z-hint" style={{ textAlign: 'center' }}>
            Both steps are required to enable the button.
          </div>
        )}
      </div>
    </div>
  );
}


/* ---------------- 12. Edit profile ---------------- */

export function EditProfileScreen() {
  const { me, updateProfile, setToast, closeScreen } = useApp();
  const [name, setName] = useState(me?.display_name || '');
  const [about, setAbout] = useState(me?.about || '');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!name.trim()) { setToast('Display name cannot be empty'); return; }
    setBusy(true);
    try {
      await updateProfile({ display_name: name.trim(), about: about.trim() });
      setToast('Profile updated');
      closeScreen();
    } finally { setBusy(false); }
  };

  return (
    <div>
      <Section label="Public profile">
        <div style={{ padding: '4px 16px' }}>
          <div className="z-field">
            <label>Display name</label>
            <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
          </div>
          <div className="z-field">
            <label>About</label>
            <textarea
              value={about}
              maxLength={140}
              rows={3}
              placeholder="Hey there! I am using Hydro."
              onChange={(e) => setAbout(e.target.value)}
              style={{ resize: 'none' }}
            />
            <small style={{ color: 'var(--z-muted)', fontSize: 11.5 }}>{about.length}/140</small>
          </div>
          <div className="z-field">
            <label>Hydro Private Number</label>
            <input value={me?.zangi_number || ''} readOnly style={{ background: 'var(--z-input)', color: 'var(--z-muted)' }} />
            <small style={{ color: 'var(--z-muted)', fontSize: 11.5 }}>Your number is permanent and can't be changed.</small>
          </div>
        </div>
      </Section>
      <div style={{ padding: '4px 16px', display: 'grid', gap: 8 }}>
        <button className="z-btn primary" disabled={busy} onClick={save}>
          {busy ? 'Saving…' : 'Save profile'}
        </button>
        <button className="z-btn" onClick={closeScreen}>Cancel</button>
      </div>
    </div>
  );
}

/* ---------------- 13. Premium ---------------- */

/* ---------------- 14. Voice & video ---------------- */

export function VoiceVideoScreen() {
  const { setToast } = useApp();
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [cams, setCams] = useState<MediaDeviceInfo[]>([]);
  const [mic, setMic] = useState(() => (typeof localStorage !== 'undefined' ? localStorage.getItem('zangi-mic') || '' : ''));
  const [cam, setCam] = useState(() => (typeof localStorage !== 'undefined' ? localStorage.getItem('zangi-cam') || '' : ''));
  const [echo, setEcho] = useState(() => typeof localStorage !== 'undefined' && localStorage.getItem('zangi-echo') !== '0');
  const [noise, setNoise] = useState(() => typeof localStorage !== 'undefined' && localStorage.getItem('zangi-noise') !== '0');
  const [level, setLevel] = useState<number | null>(null);
  const meterRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [relay, setRelay] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    fetch('/api/ice-servers', { cache: 'no-store' }).then((r) => r.json())
      .then((j) => { if (alive) setRelay(!!j?.relay); })
      .catch(() => { if (alive) setRelay(false); });
    return () => { alive = false; };
  }, []);

  const refreshDevices = async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setMics(devices.filter((d) => d.kind === 'audioinput'));
      setCams(devices.filter((d) => d.kind === 'videoinput'));
    } catch { /* devices unavailable */ }
  };

  useEffect(() => {
    refreshDevices();
    const h = () => refreshDevices();
    navigator.mediaDevices?.addEventListener?.('devicechange', h);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', h);
      if (meterRef.current) cancelAnimationFrame(meterRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const stopMeter = () => {
    if (meterRef.current) cancelAnimationFrame(meterRef.current);
    meterRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setLevel(null);
  };

  const testMic = async () => {
    if (level !== null) { stopMeter(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { deviceId: mic || undefined, echoCancellation: echo, noiseSuppression: noise },
      });
      streamRef.current = stream;
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteTimeDomainData(buf);
        let peak = 0;
        for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i] - 128) / 128);
        setLevel(peak);
        meterRef.current = requestAnimationFrame(tick);
      };
      tick();
      setTimeout(() => { if (streamRef.current) { stopMeter(); ctx.close(); } }, 6000);
    } catch {
      setToast('Microphone blocked — tap the lock icon in the address bar, allow it, then retry');
    }
  };

  const testSpeaker = () => {
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 660;
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
      setTimeout(() => ctx.close(), 800);
      setToast('Playing test tone 🔊');
    } catch { setToast('Speaker test failed'); }
  };

  const pickMic = (id: string, label: string) => {
    setMic(id);
    localStorage.setItem('zangi-mic', id);
    setToast(`Microphone: ${label}`);
  };
  const pickCam = (id: string, label: string) => {
    setCam(id);
    localStorage.setItem('zangi-cam', id);
    setToast(`Camera: ${label}`);
  };
  const setEchoPref = (v: boolean) => { setEcho(v); localStorage.setItem('zangi-echo', v ? '1' : '0'); };
  const setNoisePref = (v: boolean) => { setNoise(v); localStorage.setItem('zangi-noise', v ? '1' : '0'); };

  return (
    <div>
      <Section label="Input device">
        {mics.length === 0 && (
          <div className="z-hint" style={{ padding: '10px 16px' }}>
            No microphones found yet — allow access once and they will appear here.
          </div>
        )}
        {mics.map((d, i) => {
          const label = d.label || `Microphone ${i + 1}`;
          const active = mic === d.deviceId || (!mic && i === 0);
          return (
            <button key={d.deviceId || i} className={`z-dev-opt${active ? ' on' : ''}`} onClick={() => pickMic(d.deviceId, label)}>
              <Mic size={16} /> {label}
              {active && <Check size={15} style={{ marginLeft: 'auto' }} />}
            </button>
          );
        })}
      </Section>

      <Section label="Camera">
        {cams.length === 0 && (
          <div className="z-hint" style={{ padding: '10px 16px' }}>
            No cameras found yet — allow access once and they will appear here.
          </div>
        )}
        {cams.map((d, i) => {
          const label = d.label || `Camera ${i + 1}`;
          const active = cam === d.deviceId || (!cam && i === 0);
          return (
            <button key={d.deviceId || i} className={`z-dev-opt${active ? ' on' : ''}`} onClick={() => pickCam(d.deviceId, label)}>
              <Video size={16} /> {label}
              {active && <Check size={15} style={{ marginLeft: 'auto' }} />}
            </button>
          );
        })}
      </Section>

      <Section label="Audio processing">
        <Row
          icon={<Volume2 size={18} />} title="Echo cancellation"
          sub="Stop your speaker from feeding back into calls"
          right={<Toggle on={echo} onChange={setEchoPref} label="echo cancellation" />}
        />
        <Row
          icon={<Mic size={18} />} title="Noise suppression"
          sub="Cut keyboard clicks and background hum"
          right={<Toggle on={noise} onChange={setNoisePref} label="noise suppression" />}
        />
      </Section>

      <Section label="Test">
        <Row
          icon={<Mic size={18} />} title={level !== null ? 'Listening… tap to stop' : 'Test microphone'}
          sub={level !== null ? 'Speak normally — the bar reacts to your voice' : '6-second live level meter'}
          onClick={testMic}
          right={
            <span className="z-level-bar" aria-hidden>
              <i style={{ width: `${Math.round((level ?? 0) * 100)}%` }} />
            </span>
          }
        />
        <Row
          icon={<Play size={18} />} title="Test speaker"
          sub="Plays a short test tone"
          onClick={testSpeaker}
        />
      </Section>

      <Section label="Network">
        <Row
          icon={<Globe size={18} />} title="Call relay (TURN)"
          sub={relay === null ? 'Checking…' : relay
            ? 'On — calls connect on any network, including mobile data'
            : 'Off — direct peer-to-peer only (some mobile networks may fail)'}
          right={<span className={`z-relay-pill${relay ? ' on' : ''}`}>{relay === null ? '…' : relay ? 'ON' : 'OFF'}</span>}
        />
      </Section>

      <div className="z-hint" style={{ padding: '0 16px' }}>
        Devices are saved on this device and used for every call — same settings as the in-call gear menu.
      </div>
    </div>
  );
}
