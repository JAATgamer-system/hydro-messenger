'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { ConfirmDialog, MutePickerModal } from './dialogs';
import { Archive, Star, Clock, Palette, Download } from './Icons';
import { timeAgo, formatCallDuration, cx } from '../lib/utils';
import Avatar from './Avatar';
import MessageList from './MessageList';
import Composer from './Composer';
import ProfileView from './ProfileView';
import Modal from './Modal';
import {
  Phone, Video, MoreVertical, ArrowLeft, User, Users, Bell, BellOff,
  Search, Trash2, Info, Camera, Lock, Pin, VolumeX, Ban, PhoneMissed,
  PhoneIncoming, PhoneOutgoing, CheckCircle2, Crown,
} from './Icons';

const WALLPAPER_CSS: Record<string, React.CSSProperties> = {
  default: {},
  dots: { backgroundImage: 'radial-gradient(#99f6e4 1.5px, transparent 1.5px)', backgroundSize: '22px 22px', opacity: 0.55 },
  ocean: { backgroundImage: 'linear-gradient(135deg, #e0f2fe 0%, #ccfbf1 100%)', opacity: 0.85 },
  sunset: { backgroundImage: 'linear-gradient(135deg, #ffedd5 0%, #fce7f3 100%)', opacity: 0.85 },
  dark: { backgroundImage: 'linear-gradient(160deg, #0f172a 0%, #134e4a 120%)', opacity: 0.94 },
};

export default function ChatArea() {
  const app = useApp();
  const {
    me, chats, activeChatId, setActiveChat, onlineMap, lastSeenMap,
    profilesCache, startCall, startGroupCall, togglePin, toggleMute, refreshChats, calls,
    setToast, addGroupMembers, clearSearch,
    typingMap, pendingForward, setPendingForward, forwardMessage, clearChat,
    openScreen, archiveChat, t, setChatMute,
    sendFile,
  } = app;

  const [showMenu, setShowMenu] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [showCalls, setShowCalls] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [msgSearch, setMsgSearch] = useState('');
  const [confirmClear, setConfirmClear] = useState<string | null>(null);
  const [mutePicker, setMutePicker] = useState<string | null>(null);
  // drag & drop (hooks live here so the empty-state early return can't change hook order)
  const dragDepth = useRef(0);
  const [dropping, setDropping] = useState(false);

  // events from context menu + chat header
  useEffect(() => {
    const onClear = (e: Event) => setConfirmClear((e as CustomEvent<string>).detail);
    const onMute = (e: Event) => setMutePicker((e as CustomEvent<string>).detail);
    window.addEventListener('zangi-clear-chat', onClear);
    window.addEventListener('zangi-mute-picker', onMute);
    return () => {
      window.removeEventListener('zangi-clear-chat', onClear);
      window.removeEventListener('zangi-mute-picker', onMute);
    };
  }, []);

  const item = useMemo(
    () => chats.find((c) => c.chat.id === activeChatId) || null,
    [chats, activeChatId],
  );

  if (!activeChatId) {
    return (
      <section className="z-chat">
        <div className="z-chat-bg" />
        <div className="z-chat-placeholder">
          <img src="/icon.svg" alt="" width={72} height={72} style={{ opacity: 0.9 }} />
          <h2>Welcome to Hydro</h2>
          <p>
            Select a chat to start messaging. Hydro keeps your conversations private —
            messages, calls and files are protected end-to-end style, and your identity is
            only your 10-digit Hydro Private Number.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginTop: 6 }}>
            <span className="z-reaction-chip">🔒 Private number</span>
            <span className="z-reaction-chip">📞 Voice & video calls</span>
            <span className="z-reaction-chip">👥 Groups</span>
            <span className="z-reaction-chip">🖼 Status</span>
          </div>
        </div>
      </section>
    );
  }

  const { chat, otherUser, members } = item!;
  const title = chat.type === 'group' ? (chat.name || 'Group chat') : (otherUser?.display_name || 'Unknown');
  const isOnline = chat.type === 'direct' && otherUser ? !!onlineMap[otherUser.id] : false;
  const lastSeen = otherUser ? lastSeenMap[otherUser.id] || otherUser.last_seen : null;

  const directCallHistory = calls
    .filter((c) => (c.caller_id === me?.id && c.callee_id === otherUser?.id)
      || (c.callee_id === me?.id && c.caller_id === otherUser?.id))
    .slice(0, 30);

  const callIcon = (status: string, incoming: boolean) => {
    if (status === 'missed') return <PhoneMissed size={15} style={{ color: 'var(--z-danger)' }} />;
    if (incoming) return <PhoneIncoming size={15} style={{ color: 'var(--z-accent-2)' }} />;
    return <PhoneOutgoing size={15} style={{ color: 'var(--z-accent-2)' }} />;
  };

  const headerStatus = chat.type === 'group'
    ? `${members.length} member${members.length > 1 ? 's' : ''}`
    : isOnline
      ? 'online'
      : lastSeen
        ? `last seen ${timeAgo(lastSeen)}`
        : 'offline';

  // plain computation (NOT a hook — this sits after an early return)
  const memberCandidates = chat.type !== 'group' ? [] : (() => {
    const memberIds = new Set(members.map((m) => m.id));
    return Object.values(profilesCache).filter(
      (p) => p.id !== me?.id && !memberIds.has(p.id),
    ).slice(0, 40);
  })();

  const typers = Object.entries(typingMap[activeChatId] || {})
    .filter(([uid, exp]) => uid !== me?.id && exp > Date.now())
    .map(([uid]) => uid);
  const typingText = typers.length === 0
    ? null
    : chat.type === 'group'
      ? `${(profilesCache[typers[0]]?.display_name || 'Someone').split(' ')[0]} is typing…`
      : 'typing…';

  const wallStyle = WALLPAPER_CSS[me?.wallpaper || 'default'];
  const headerStatusFinal = typingText || headerStatus;

  // ---- drag & drop: drop images/files straight into the chat ----
  const handleDragEnter = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragDepth.current += 1;
    setDropping(true);
  };
  const handleDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes('Files')) e.preventDefault();
  };
  const handleDragLeave = () => {
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDropping(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepth.current = 0;
    setDropping(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (!files.length || !activeChatId) return;
    files.slice(0, 5).forEach((f) => { sendFile(activeChatId, f).catch(() => {}); });
  };

  return (
    <section
      className="z-chat"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="z-chat-bg" style={wallStyle} />
      {dropping && (
        <div className="z-drop-overlay">
          <div className="z-drop-card">
            <Download size={28} />
            <span>Drop files to send</span>
          </div>
        </div>
      )}

      {/* header */}
      <header className="z-chat-head">
        <button className="z-icon-btn z-back-btn" onClick={() => { setActiveChat(null); clearSearch(); }}>
          <ArrowLeft size={22} />
        </button>
        <Avatar
          profile={chat.type === 'direct' ? otherUser : null}
          name={chat.type === 'group' ? title : undefined}
          url={chat.avatar_url}
          online={chat.type === 'direct' ? isOnline || undefined : undefined}
          onClick={() => setShowProfile(true)}
        />
        <div className="z-head-info" onClick={() => setShowProfile(true)}>
          <div className="z-head-name">{title}</div>
          <div className={cx('z-head-status', chat.type === 'direct' && (isOnline || typingText) && 'online')}>
            {chat.type === 'direct' && (isOnline || typingText) && <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#22c55e', display: 'inline-block' }} />}
            {typingText && <span className="z-tdots" aria-hidden="true"><i /><i /><i /></span>}
            {headerStatusFinal}
          </div>
        </div>
        <div className="z-head-actions">
          {chat.type === 'direct' && otherUser && (
            <>
              <button className="z-icon-btn" title="Voice call" onClick={() => startCall(otherUser.id, 'voice')}>
                <Phone size={19} />
              </button>
              <button className="z-icon-btn" title="Video call" onClick={() => startCall(otherUser.id, 'video')}>
                <Video size={19} />
              </button>
            </>
          )}
          {chat.type === 'group' && (
            <>
              <button className="z-icon-btn" title="Voice call" onClick={() => startGroupCall(chat.id, 'voice')}>
                <Phone size={19} />
              </button>
              <button className="z-icon-btn" title="Video call" onClick={() => startGroupCall(chat.id, 'video')}>
                <Video size={19} />
              </button>
            </>
          )}
          <button className="z-icon-btn" title="Search in chat" onClick={() => setShowSearch(true)}>
            <Search size={19} />
          </button>
          <button className="z-icon-btn" title="More" onClick={() => setShowMenu(!showMenu)} style={{ position: 'relative' }}>
            <MoreVertical size={19} />
          </button>
          {showMenu && (
            <div className="z-menu" style={{ top: 54, right: 10 }} onMouseLeave={() => setShowMenu(false)}>
              {chat.type === 'direct' && (
                <button className="z-menu-item" onClick={() => { setShowMenu(false); setShowInfo(true); }}>
                  <Info size={16} /> Contact info
                </button>
              )}
              {chat.type === 'group' && (
                <button className="z-menu-item" onClick={() => { setShowMenu(false); setShowProfile(true); }}>
                  <Users size={16} /> Group info
                </button>
              )}
              <button className="z-menu-item" onClick={() => { setShowMenu(false); setShowCalls(true); }}>
                <Phone size={16} /> Call history
              </button>
              <button className="z-menu-item" onClick={() => { setShowMenu(false); togglePin(chat.id); }}>
                <Pin size={16} /> {item!.pinned ? 'Unpin chat' : 'Pin chat'}
              </button>
              <button className="z-menu-item" onClick={() => { setShowMenu(false); toggleMute(chat.id); }}>
                {item!.muted ? <Bell size={16} /> : <BellOff size={16} />} {item!.muted ? 'Unmute' : 'Mute'}
              </button>
              <button className="z-menu-item" onClick={() => { setShowMenu(false); setMutePicker(chat.id); }}>
                <Clock size={16} /> {t('muteFor')}
              </button>
              <button className="z-menu-item" onClick={() => { setShowMenu(false); openScreen('appearance'); }}>
                <Palette size={16} /> {t('wallpaper')}
              </button>
              <button className="z-menu-item" onClick={() => { setShowMenu(false); openScreen('starred'); }}>
                <Star size={16} /> {t('starred')}
              </button>
              <div className="z-menu-sep" />
              <button
                className="z-menu-item"
                onClick={() => {
                  setShowMenu(false);
                  archiveChat(chat.id, !item!.archived);
                }}
              >
                <Archive size={16} /> {item!.archived ? t('unarchive') : t('archive')}
              </button>
              <button
                className="z-menu-item danger"
                onClick={() => { setShowMenu(false); setConfirmClear(chat.id); }}
              >
                <Trash2 size={16} /> {t('clearChat')}
              </button>
            </div>
          )}
        </div>
      </header>

      {/* messages */}
      <MessageList
        chatId={activeChatId}
        highlight={showSearch ? msgSearch.trim() : ''}
      />

      {/* composer */}
      <Composer chatId={activeChatId} />

      {/* modals / panels */}
      {showProfile && (
        <ProfileView
          onClose={() => setShowProfile(false)}
          chatId={activeChatId}
          onAddMembers={memberCandidates.length ? (ids) => addGroupMembers(activeChatId, ids) : undefined}
        />
      )}

      {showInfo && otherUser && (
        <Modal title="Contact info" onClose={() => setShowInfo(false)}
          footer={
            <>
              <button className="z-btn" onClick={() => { setShowInfo(false); startCall(otherUser.id, 'voice'); }}>Voice call</button>
              <button className="z-btn" onClick={() => { setShowInfo(false); startCall(otherUser.id, 'video'); }}>Video call</button>
              <button className="z-btn primary" onClick={() => setShowInfo(false)}>Close</button>
            </>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Avatar profile={otherUser} size="xl" online={isOnline} />
            <div style={{ fontWeight: 700, fontSize: 18 }}>{otherUser.display_name}</div>
            <div style={{ color: 'var(--z-muted)', fontSize: 14 }}>
              {otherUser.zangi_number.replace(/(\d{2})(\d{4})(\d{4})/, '$1-$2-$3')}
            </div>
            {otherUser.username && (
              <div style={{ color: 'var(--z-accent-2)', fontWeight: 600, fontSize: 13.5 }}>@{otherUser.username}</div>
            )}
            <div style={{ fontSize: 13, color: isOnline ? 'var(--z-accent-2)' : 'var(--z-muted)' }}>{headerStatus}</div>
          </div>
          <div className="z-info-card">
            <div className="lbl">About</div>
            <div className="val">{otherUser.about || otherUser.bio || 'No about set'}</div>
          </div>
          <div className="z-info-card" style={{ marginTop: 10 }}>
            <div className="lbl">Privacy</div>
            <div className="val" style={{ fontSize: 13, color: 'var(--z-muted)' }}>
              <Lock size={13} style={{ verticalAlign: -2 }} /> This user’s number is visible only
              to contacts they have shared it with.
            </div>
          </div>
        </Modal>
      )}

      {showCalls && (
        <Modal title="Call history" onClose={() => setShowCalls(false)}>
          {directCallHistory.length === 0 && (
            <div className="z-empty" style={{ padding: 30 }}>
              <Phone size={30} />
              <p>No calls yet with this contact.</p>
            </div>
          )}
          {directCallHistory.map((c) => {
            const incoming = c.callee_id === me?.id;
            return (
              <div key={c.id} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '10px 4px', borderBottom: '1px solid var(--z-border)' }}>
                <span style={{
                  width: 38, height: 38, borderRadius: '50%', background: 'var(--z-input)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {callIcon(c.status, incoming)}
                </span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>
                    {incoming ? 'Incoming' : 'Outgoing'} {c.type} call
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--z-muted)' }}>
                    {new Date(c.started_at || c.created_at || c.ended_at || Date.now()).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                    {c.duration > 0 && ` · ${formatCallDuration(c.duration)}`}
                    {c.status === 'missed' && <span style={{ color: 'var(--z-danger)' }}> · missed</span>}
                    {c.status === 'declined' && ' · declined'}
                    {c.status === 'busy' && ' · busy'}
                  </div>
                </div>
                {otherUser && (
                  <button className="z-icon-btn" onClick={() => { setShowCalls(false); startCall(otherUser.id, c.type); }}>
                    <Phone size={17} />
                  </button>
                )}
              </div>
            );
          })}
        </Modal>
      )}

      {pendingForward && (
        <Modal title="Forward message" onClose={() => setPendingForward(null)}>
          <div style={{ fontSize: 13, color: 'var(--z-muted)', marginBottom: 10 }}>
            Choose a chat to forward “{(pendingForward.content || pendingForward.file_name || 'attachment').slice(0, 50)}”
          </div>
          {chats.map((it) => {
            const title = it.chat.type === 'group'
              ? (it.chat.name || 'Group chat')
              : (it.otherUser?.display_name || 'Unknown');
            return (
              <button
                key={it.chat.id}
                className="z-result-row"
                style={{ width: '100%', borderRadius: 10 }}
                onClick={() => {
                  const src = pendingForward;
                  const target = it.chat.id;
                  setPendingForward(null);
                  forwardMessage(target, src);
                }}
              >
                <Avatar
                  profile={it.chat.type === 'direct' ? it.otherUser : null}
                  name={it.chat.type === 'group' ? title : undefined}
                  url={it.chat.avatar_url}
                  size="sm"
                />
                <span style={{ flex: 1, textAlign: 'left', fontSize: 14.5, fontWeight: 600 }}>{title}</span>
              </button>
            );
          })}
        </Modal>
      )}

      {showSearch && (
        <Modal title="Search in chat" onClose={() => { setShowSearch(false); setMsgSearch(''); }}>
          <div className="z-search">
            <Search size={16} />
            <input value={msgSearch} onChange={(e) => setMsgSearch(e.target.value)} placeholder="Type to highlight messages…" autoFocus />
          </div>
          <div style={{ padding: '12px 2px', fontSize: 12.5, color: 'var(--z-muted)' }}>
            Matching messages are highlighted in the conversation. Press Close to clear.
          </div>
          <div style={{ textAlign: 'right' }}>
            <button className="z-btn" onClick={() => { setShowSearch(false); setMsgSearch(''); }}>Close</button>
          </div>
        </Modal>
      )}

      {confirmClear && (
        <ConfirmDialog
          title="🗑 Clear this chat?"
          message="All messages in this conversation will be removed for you. This can't be undone."
          confirmLabel="Clear"
          danger
          onConfirm={() => { clearChat(confirmClear); setConfirmClear(null); }}
          onCancel={() => setConfirmClear(null)}
        />
      )}

      {mutePicker && (
        <MutePickerModal
          chatId={mutePicker}
          current={chats.find((c) => c.chat.id === mutePicker)?.muteExpiresAt || null}
          onClose={() => setMutePicker(null)}
        />
      )}
    </section>
  );
}
