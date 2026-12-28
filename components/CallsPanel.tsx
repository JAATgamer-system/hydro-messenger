'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../lib/store';
import { formatChatTime, formatCallDuration, cx } from '../lib/utils';
import Avatar from './Avatar';
import { Phone, Video, PhoneIncoming, PhoneOutgoing, PhoneMissed, Users, ChevronDown } from './Icons';
import type { Call, Profile } from '../lib/types';

export const CALLS_SEEN_KEY = 'zangi-calls-seen';

/** A call "missed by me": someone else rang and nobody (me) picked up. */
export function isMissedForMe(c: Call, meId: string | undefined): boolean {
  if (!meId || c.caller_id === meId) return false;
  return c.status === 'missed' || c.status === 'busy' || (c.status === 'cancelled' && c.callee_id === meId);
}

/** count of missed calls newer than the last time the Calls tab was opened */
export function useMissedCallBadge(): number {
  const { calls, me } = useApp();
  const [seen, setSeen] = useState<number>(0);
  useEffect(() => {
    const read = () => setSeen(Number(localStorage.getItem(CALLS_SEEN_KEY) || 0));
    read();
    window.addEventListener('zangi-calls-seen', read);
    return () => window.removeEventListener('zangi-calls-seen', read);
  }, []);
  return calls.filter((c) => isMissedForMe(c, me?.id) && new Date(c.created_at || c.started_at).getTime() > seen).length;
}

type Filter = 'all' | 'missed';

/** WhatsApp-style Calls tab: recent calls (missed in red), direction arrows,
 *  duration, tap a row to open the chat, tap the icon to call back. */
export default function CallsPanel() {
  const {
    calls, me, chats, contacts, contactProfiles, onlineMap, fetchProfile,
    startCall, startGroupCall, setActiveChat, refreshCalls, activeCall,
  } = useApp();
  const [filter, setFilter] = useState<Filter>('all');
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [showNew, setShowNew] = useState(false);

  // opening the tab clears the missed badge
  useEffect(() => {
    refreshCalls().catch(() => {});
    localStorage.setItem(CALLS_SEEN_KEY, String(Date.now()));
    window.dispatchEvent(new Event('zangi-calls-seen'));
  }, [refreshCalls]);
  useEffect(() => {
    localStorage.setItem(CALLS_SEEN_KEY, String(Date.now()));
    window.dispatchEvent(new Event('zangi-calls-seen'));
  }, [calls.length]);

  const known = useMemo(() => {
    const m: Record<string, Profile> = { ...contactProfiles, ...profiles };
    chats.forEach((it) => { if (it.otherUser) m[it.otherUser.id] = it.otherUser; it.members?.forEach((p) => { m[p.id] = p; }); });
    return m;
  }, [chats, contactProfiles, profiles]);

  // fetch any profile we have not seen yet (old calls with people no longer in a chat)
  useEffect(() => {
    const missing = new Set<string>();
    calls.forEach((c) => {
      const other = c.caller_id === me?.id ? c.callee_id : c.caller_id;
      if (other && !known[other]) missing.add(other);
    });
    if (!missing.size) return;
    let alive = true;
    Promise.all(Array.from(missing).slice(0, 20).map((id) => fetchProfile(id))).then((list) => {
      if (!alive) return;
      const add: Record<string, Profile> = {};
      list.forEach((p) => { if (p) add[p.id] = p; });
      if (Object.keys(add).length) setProfiles((prev) => ({ ...prev, ...add }));
    });
    return () => { alive = false; };
  }, [calls, me?.id, known, fetchProfile]);

  const rows = useMemo(() => calls
    .filter((c) => c.status !== 'ringing' || c.caller_id === me?.id)
    .filter((c) => filter === 'all' || isMissedForMe(c, me?.id)), [calls, filter, me?.id]);

  const missedCount = calls.filter((c) => isMissedForMe(c, me?.id)).length;
  const contactList = contacts
    .map((c) => contactProfiles[c.contact_id])
    .filter((p): p is Profile => !!p)
    .sort((a, b) => a.display_name.localeCompare(b.display_name));

  const callBack = (c: Call) => {
    if (activeCall) return;
    if (!c.callee_id && c.chat_id) { startGroupCall(c.chat_id, c.type).catch(() => {}); return; }
    const other = c.caller_id === me?.id ? c.callee_id : c.caller_id;
    if (other) startCall(other, c.type).catch(() => {});
  };

  return (
    <div className="z-scroll z-calls-panel">
      <div className="z-calls-head">
        <div className="z-filter-chips" style={{ padding: 0, margin: 0 }}>
          <button className={cx('z-fchip', filter === 'all' && 'active')} onClick={() => setFilter('all')}>All</button>
          <button className={cx('z-fchip', filter === 'missed' && 'active')} onClick={() => setFilter('missed')}>
            Missed{missedCount ? ` ${missedCount}` : ''}
          </button>
        </div>
        <button className={cx('z-btn primary z-calls-new', showNew && 'open')} onClick={() => setShowNew((v) => !v)} title="New call">
          <Phone size={15} /> New call
          <ChevronDown size={14} style={{ transform: showNew ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }} />
        </button>
      </div>

      {showNew && (
        <div className="z-calls-new-list">
          <div className="z-section-label">Call a contact</div>
          {contactList.length === 0 && (
            <div className="z-calls-hint">No contacts yet — add people from the Contacts tab, then call them here.</div>
          )}
          {contactList.map((p) => (
            <div key={p.id} className="z-call-log-row">
              <Avatar profile={p} size="sm" online={onlineMap[p.id]} />
              <div className="z-call-log-main">
                <div className="z-chat-name">{p.display_name}</div>
                <div className="z-call-log-sub">{onlineMap[p.id] ? 'online' : p.username ? `@${p.username}` : 'Hydro user'}</div>
              </div>
              <button className="z-icon-btn z-call-log-act" title={`Voice call ${p.display_name}`} disabled={!!activeCall}
                onClick={() => startCall(p.id, 'voice').catch(() => {})}><Phone size={18} /></button>
              <button className="z-icon-btn z-call-log-act" title={`Video call ${p.display_name}`} disabled={!!activeCall}
                onClick={() => startCall(p.id, 'video').catch(() => {})}><Video size={18} /></button>
            </div>
          ))}
          <div className="z-menu-sep" style={{ margin: '6px 0' }} />
        </div>
      )}

      {rows.length === 0 && (
        <div className="z-empty z-calls-empty">
          <div className="z-calls-empty-ic">{filter === 'missed' ? <PhoneMissed size={30} /> : <Phone size={30} />}</div>
          <h3>{filter === 'missed' ? 'No missed calls' : 'No calls yet'}</h3>
          <p>{filter === 'missed' ? 'You’re all caught up.' : 'Tap “New call” or the phone icon in any chat to start a free, encrypted voice or video call.'}</p>
        </div>
      )}

      {rows.length > 0 && <div className="z-section-label">Recent</div>}
      {rows.map((c) => {
        const outgoing = c.caller_id === me?.id;
        const group = !c.callee_id;
        const chatIt = c.chat_id ? chats.find((it) => it.chat.id === c.chat_id) : undefined;
        const otherId = outgoing ? c.callee_id : c.caller_id;
        const other = otherId ? known[otherId] : null;
        const name = group ? (chatIt?.chat.name || 'Group call') : (other?.display_name || 'Hydro user');
        const missed = isMissedForMe(c, me?.id);
        const Arrow = missed ? PhoneMissed : outgoing ? PhoneOutgoing : PhoneIncoming;
        const statusLabel =
          missed ? (c.status === 'busy' ? 'Missed · you were busy' : 'Missed')
          : c.status === 'declined' ? (outgoing ? 'Declined' : 'You declined')
          : c.status === 'cancelled' ? (outgoing ? 'Cancelled' : 'Missed')
          : c.status === 'missed' ? 'No answer'
          : c.status === 'ringing' ? 'Ringing…'
          : c.duration > 0 ? formatCallDuration(c.duration)
          : outgoing ? 'Outgoing' : 'Incoming';
        return (
          <div key={c.id} className={cx('z-call-log-row', missed && 'missed')} data-call-row={c.id}>
            <button className="z-call-log-open" onClick={() => { if (c.chat_id) setActiveChat(c.chat_id); }} title={`Open chat with ${name}`}>
              {group
                ? <span className="z-call-log-group"><Users size={18} /></span>
                : <Avatar profile={other} name={name} size="sm" online={other ? onlineMap[other.id] : false} />}
              <div className="z-call-log-main">
                <div className="z-chat-name">{name}</div>
                <div className="z-call-log-sub">
                  <Arrow size={13} />
                  <span>{c.type === 'video' ? 'Video' : 'Voice'} · {statusLabel}</span>
                </div>
              </div>
              <span className="z-chat-time">{formatChatTime(c.created_at || c.started_at)}</span>
            </button>
            <button
              className="z-icon-btn z-call-log-act"
              title={c.type === 'video' ? 'Video call back' : 'Call back'}
              disabled={!!activeCall}
              onClick={() => callBack(c)}
            >
              {c.type === 'video' ? <Video size={18} /> : <Phone size={18} />}
            </button>
          </div>
        );
      })}
      <div style={{ height: 20 }} />
    </div>
  );
}
