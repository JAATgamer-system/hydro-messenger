'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { APP_VERSION } from '../lib/version';
import { formatChatTime, timeAgo, cx, copyText } from '../lib/utils';
import {
  Search, Plus, MessageCircle, Settings, LogOut, User, Users, Lock, Shield,
  Copy, Camera, Play, History, HelpCircle, Info,
  ChevronDown, X, Pin, VolumeX, Archive, Star, Keyboard, Bell, Eye, Palette,
} from './Icons';
import Avatar from './Avatar';
import CallsPanel, { useMissedCallBadge } from './CallsPanel';
import Modal from './Modal';
import CreateGroupModal from './CreateGroupModal';
import AddContactModal from './AddContactModal';

type Tab = 'chats' | 'calls' | 'contacts' | 'settings';

// icon aliases for settings rows (kept local to avoid import churn)
const KeyRoundIcon = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 2l-2 2"/><path d="M11.4 9.6a5.5 5.5 0 1 0-7.8 7.8 5.5 5.5 0 0 0 7.8-7.8z"/><path d="M11.4 9.6 15.5 7.5"/></svg>;
const MonitorIcon = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>;
const PaletteIcon = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.6-.7 1.6-1.6 0-.4-.2-.8-.5-1.1-.3-.3-.4-.6-.4-1 0-.9.7-1.6 1.6-1.6H16c3.3 0 6-2.7 6-6 0-4.9-4.5-8.7-10-8.7z"/></svg>;
const GlobeIcon = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>;
const VideoIcon = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m22 8-6 4 6 4V8Z"/><rect x="2" y="6" width="14" height="12" rx="2"/></svg>;
const TrashIcon = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>;

export const WALLPAPERS = [
  { key: 'default', label: 'Default', swatch: 'linear-gradient(135deg, #f0fdfa, #ecfeff)' },
  { key: 'dots', label: 'Dots', swatch: 'radial-gradient(#67e8f9 1.5px, #f0fdfa 1.5px)', },
  { key: 'ocean', label: 'Ocean', swatch: 'linear-gradient(135deg, #0ea5e9, #14b8a6)' },
  { key: 'sunset', label: 'Sunset', swatch: 'linear-gradient(135deg, #f97316, #ec4899)' },
  { key: 'dark', label: 'Midnight', swatch: 'linear-gradient(135deg, #0f172a, #1e293b)' },
];

export default function Sidebar() {
  const app = useApp();
  const {
    me, chats, contacts, contactProfiles, statuses, searchResults,
    onlineMap, setActiveChat, activeChatId, searchUsers, clearSearch,
    setToast, signOut, addStatus, refreshStatuses, t, openScreen, prefs,
  } = app;

  const [tab, setTab] = useState<Tab>('chats');
  const missedCalls = useMissedCallBadge();
  const [query, setQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [showGroup, setShowGroup] = useState(false);
  const [showAddContact, setShowAddContact] = useState(false);
  const [statusViewerIdx, setStatusViewerIdx] = useState<number | null>(null);
  const [myStatus, setMyStatus] = useState<{ text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [listFilter, setListFilter] = useState<'all' | 'unread' | 'groups'>('all');

  // global shortcuts + cross-component events
  useEffect(() => {
    const onNewGroup = () => setShowGroup(true);
    const onFocusSearch = () => { searchRef.current?.focus(); searchRef.current?.select(); };
    window.addEventListener('zangi-new-group', onNewGroup);
    window.addEventListener('zangi-focus-search', onFocusSearch);
    return () => {
      window.removeEventListener('zangi-new-group', onNewGroup);
      window.removeEventListener('zangi-focus-search', onFocusSearch);
    };
  }, []);

  const searching = query.trim().length > 0;
  const visibleChats = chats
    .filter((c) => !c.archived)
    .filter((c) => (listFilter === 'all' ? true : listFilter === 'unread' ? c.unread > 0 : c.chat.type === 'group'));
  const archivedCount = chats.filter((c) => c.archived).length;

  const handleQuery = (v: string) => {
    setQuery(v);
    if (v.trim()) searchUsers(v); else clearSearch();
  };

  const statusGroups = useMemo(() => {
    const map = new Map<string, typeof statuses>();
    statuses.forEach((s) => {
      if (!map.has(s.user_id)) map.set(s.user_id, []);
      map.get(s.user_id)!.push(s);
    });
    return Array.from(map.entries());
  }, [statuses]);

  const myStatusItems = me ? statuses.filter((s) => s.user_id === me.id) : [];
  const others = statusGroups.filter(([uid]) => uid !== me?.id);

  const uploadStatusImage = async (file: File) => {
    if (!me) return;
    const path = `${me.id}/status-${Date.now()}-${file.name.replace(/[^\w.\-]+/g, '_')}`;
    const { error } = await supabaseStorageUpload(path, file);
    if (error) { setToast('Upload failed'); return; }
    const url = supabaseStorageUrl(path);
    await addStatus({ mediaUrl: url, caption: '', type: 'image' });
  };

  const openChat = (chatId: string) => {
    clearSearch(); setQuery('');
    setActiveChat(activeChatId === chatId ? null : chatId);
  };

  const filteredContacts = useMemo(() => {
    if (!searching) return null;
    const q = query.trim().toLowerCase();
    return contacts
      .map((c) => ({ c, p: contactProfiles[c.contact_id] }))
      .filter(({ p }) => p && (
        p.display_name.toLowerCase().includes(q)
        || (p.username || '').toLowerCase().includes(q)
        || p.zangi_number.includes(q.replace(/\D/g, ''))
      ));
  }, [contacts, contactProfiles, searching, query]);

  return (
    <aside className="z-sidebar">
      {/* header */}
      <div className="z-side-head">
        <div className="z-side-top">
          <div className="z-brand">
            <img src="/icon.svg" alt="" width={30} height={30} style={{ borderRadius: 8 }} />
            Hydro
          </div>
          <button className="z-icon-btn accent" title="New chat / New group" onClick={() => setMenuOpen(!menuOpen)} style={{ position: 'relative' }} ref={menuRef as any}>
            <Plus size={20} />
          </button>
          {menuOpen && (
            <div className="z-menu" style={{ top: 56, right: 16 }} onMouseLeave={() => setMenuOpen(false)}>
              <button className="z-menu-item" onClick={() => { setMenuOpen(false); openScreen('new-chat'); }}>
                <MessageCircle size={17} /> {t('newChat')}
              </button>
              <button className="z-menu-item" onClick={() => { setMenuOpen(false); setShowGroup(true); }}>
                <Users size={17} /> New group
              </button>
              <button className="z-menu-item" onClick={() => { setMenuOpen(false); setShowAddContact(true); }}>
                <User size={17} /> New contact
              </button>
              <div className="z-menu-sep" />
              <button className="z-menu-item" onClick={() => { setMenuOpen(false); setTab('settings'); }}>
                <Settings size={17} /> Settings
              </button>
            </div>
          )}
        </div>
        <div className="z-search">
          <Search size={17} />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => handleQuery(e.target.value)}
            placeholder="Search chats, contacts or Hydro number…"
          />
          {searching && (
            <button className="z-icon-btn" style={{ width: 24, height: 24 }} onClick={() => handleQuery('')}>
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* tabs */}
      <div className="z-tabs">
        <button className={cx('z-tab', tab === 'chats' && 'active')} onClick={() => setTab('chats')}>{t('chats')}</button>
        <button className={cx('z-tab', tab === 'calls' && 'active')} onClick={() => setTab('calls')}>
          {t('calls')}
          {missedCalls > 0 && tab !== 'calls' && <span className="z-tab-badge" title={`${missedCalls} missed`}>{missedCalls}</span>}
        </button>
        <button className={cx('z-tab', tab === 'contacts' && 'active')} onClick={() => setTab('contacts')}>{t('contacts')}</button>
        <button className={cx('z-tab', tab === 'settings' && 'active')} onClick={() => setTab('settings')}>{t('settings')}</button>
      </div>

      {/* search results override content */}
      {searching ? (
        <div className="z-scroll">
          {filteredContacts && filteredContacts.length > 0 && (
            <>
              <div className="z-section-label">Contacts</div>
              {filteredContacts.map(({ c, p }) => (
                <button key={c.id} className="z-result-row" onClick={() => { clearSearch(); setQuery(''); app.openChatWith(p!.id); }}>
                  <Avatar profile={p} size="sm" online={onlineMap[p!.id]} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="z-chat-name">{p!.display_name}</div>
                    <div className="z-result-sub">@{p!.username || 'no_username'} · {p!.zangi_number.replace(/(\d{2})(\d{4})(\d{4})/, '$1-$2-$3')}</div>
                  </div>
                </button>
              ))}
            </>
          )}
          <div className="z-section-label">People on Hydro</div>
          {searchResults.users.length === 0 && (
            <div className="z-empty" style={{ padding: 30 }}>
              <Search size={28} />
              <p>No users found. Try a display name, @username or 10-digit Hydro number.</p>
            </div>
          )}
          {searchResults.users.map((p) => (
            <button key={p.id} className="z-result-row" onClick={() => { clearSearch(); setQuery(''); app.openChatWith(p.id); }}>
              <Avatar profile={p} size="sm" online={onlineMap[p.id]} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="z-chat-name">{p.display_name}</div>
                <div className="z-result-sub">
                  {p.username ? `@${p.username} · ` : ''}
                  {p.zangi_number.replace(/(\d{2})(\d{4})(\d{4})/, '$1-$2-$3')}
                </div>
              </div>
              <ChevronDown size={16} style={{ transform: 'rotate(-90deg)', color: 'var(--z-muted)' }} />
            </button>
          ))}
          <div style={{ padding: '14px 16px', fontSize: 12, color: 'var(--z-muted)', lineHeight: 1.5 }}>
            <Lock size={12} /> Hydro doesn’t have a public directory — people are reachable only
            by their private number, username, or once you share chats.
          </div>
        </div>
      ) : tab === 'chats' ? (
        <div className="z-scroll">
          {/* status row */}
          <div className="z-status-row">
            <button className="z-status-item" onClick={() => setMyStatus({ text: '' })}>
              <div style={{ position: 'relative' }}>
                <div className="z-status-ring self">
                  <div className="z-status-inner">
                    <Avatar profile={me} size="sm" style={{ width: '100%', height: '100%', borderRadius: '50%' }} />
                  </div>
                </div>
                <span className="z-status-add"><Plus size={12} /></span>
              </div>
              <span className="z-status-name">My status</span>
            </button>
            {others.map(([uid, items], idx) => {
              const p = app.profilesCache[uid];
              if (!p) return null;
              return (
                <button key={uid} className="z-status-item" onClick={() => setStatusViewerIdx(idx)}>
                  <div className="z-status-ring">
                    <div className="z-status-inner">
                      <Avatar profile={p} size="sm" style={{ width: '100%', height: '100%', borderRadius: '50%' }} />
                    </div>
                  </div>
                  <span className="z-status-name">{p.display_name.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>

          <div className="z-filter-chips">
            <button className={cx('z-fchip', listFilter === 'all' && 'active')} onClick={() => setListFilter('all')}>{t('all')}</button>
            <button className={cx('z-fchip', listFilter === 'unread' && 'active')} onClick={() => setListFilter('unread')}>
              {t('unread')}
              {chats.filter((c) => !c.archived && c.unread > 0).length > 0 && (
                <span className="z-fchip-badge">{chats.filter((c) => !c.archived && c.unread > 0).length}</span>
              )}
            </button>
            <button className={cx('z-fchip', listFilter === 'groups' && 'active')} onClick={() => setListFilter('groups')}>{t('groups')}</button>
            <button className="z-fchip archived" onClick={() => openScreen('archived')} title={t('archived')}>
              <Archive size={13} /> {t('archived')}{archivedCount > 0 && <span className="z-fchip-badge">{archivedCount}</span>}
            </button>
          </div>

          {chats.length === 0 && (
            <div className="z-empty">
              <MessageCircle size={34} />
              <h3>No chats yet</h3>
              <p>Search for someone by name, @username or their 10-digit Hydro number to start a private chat.</p>
              <button className="z-btn primary" onClick={() => setShowAddContact(true)}>New contact</button>
            </div>
          )}

          {chats.length > 0 && visibleChats.length === 0 && (
            <div className="z-hint" style={{ padding: '22px 16px', textAlign: 'center' }}>
              No chats match this filter.
            </div>
          )}

          {visibleChats.map((item) => {
            const { chat, otherUser, lastMessage, unread, pinned, muted } = item;
            const title = chat.type === 'group'
              ? (chat.name || 'Group chat')
              : (otherUser?.display_name || 'Unknown');
            const cleared = item.clearedAt && (!lastMessage
              || new Date(lastMessage.created_at).getTime() <= new Date(item.clearedAt).getTime());
            const preview = cleared
              ? 'Chat cleared'
              : !lastMessage
                ? 'Say hi 👋'
                : lastMessage.deleted_for_everyone
                  ? 'This message was deleted'
                  : lastMessage.sender_id === me?.id
                    ? `You: ${lastMessage.content}`
                    : chat.type === 'group'
                      ? `${(app.profilesCache[lastMessage.sender_id]?.display_name || '').split(' ')[0]}: ${lastMessage.content}`
                      : lastMessage.content;
            const isOnline = chat.type === 'direct' && otherUser && onlineMap[otherUser.id];
            return (
              <button
                key={chat.id}
                data-chat-row={chat.id}
                className={cx('z-chat-row', activeChatId === chat.id && 'active')}
                onClick={() => openChat(chat.id)}
              >
                <Avatar
                  profile={chat.type === 'direct' ? otherUser : null}
                  name={chat.type === 'group' ? title : undefined}
                  url={chat.avatar_url}
                  online={isOnline || undefined}
                />
                <div className="z-chat-main">
                  <div className="z-chat-line1">
                    <span className="z-chat-name">{title}</span>
                    <span className="z-chat-time">
                      {pinned && <span className="z-pin"><Pin size={11} /></span>}
                      {lastMessage ? formatChatTime(lastMessage.created_at) : ''}
                    </span>
                  </div>
                  <div className="z-chat-line2">
                    <span className="z-chat-preview">
                      {lastMessage?.type === 'image' ? '📷 Photo' : lastMessage?.type === 'file' ? '📎 File' : preview}
                    </span>
                    {muted && <span className="z-muted-ic"><VolumeX size={13} /></span>}
                    {unread > 0 && <span className="z-badge">{unread > 99 ? '99+' : unread}</span>}
                  </div>
                </div>
              </button>
            );
          })}
          <div style={{ height: 20 }} />
        </div>
      ) : tab === 'calls' ? (
        <CallsPanel />
      ) : tab === 'contacts' ? (
        <div className="z-scroll">
          <div style={{ padding: '12px 16px' }}>
            <button className="z-btn primary" style={{ width: '100%' }} onClick={() => setShowAddContact(true)}>
              + Add contact
            </button>
          </div>
          {contacts.length === 0 && (
            <div className="z-empty">
              <User size={34} />
              <h3>No contacts</h3>
              <p>Add people by their @username or 10-digit Hydro number.</p>
            </div>
          )}
          {contacts
            .map((c) => ({ c, p: contactProfiles[c.contact_id] }))
            .filter(({ p }) => p)
            .sort((a, b) => a.p!.display_name.localeCompare(b.p!.display_name))
            .map(({ c, p }) => (
              <button key={c.id} className="z-chat-row" onClick={() => app.openChatWith(p!.id)}>
                <Avatar profile={p} online={onlineMap[p!.id]} />
                <div className="z-chat-main">
                  <div className="z-chat-line1">
                    <span className="z-chat-name">
                      {p!.display_name}
                      {c.blocked && <span style={{ color: 'var(--z-danger)', fontSize: 12, marginLeft: 6 }}>blocked</span>}
                    </span>
                    <span className="z-chat-time">{timeAgo(c.created_at)}</span>
                  </div>
                  <div className="z-chat-line2">
                    <span className="z-chat-preview">
                      {p!.zangi_number.replace(/(\d{2})(\d{4})(\d{4})/, '$1-$2-$3')}
                      {p!.username ? ` · @${p!.username}` : ''}
                    </span>
                    {c.muted && <span className="z-muted-ic"><VolumeX size={13} /></span>}
                  </div>
                </div>
              </button>
            ))}
          <div style={{ height: 20 }} />
        </div>
      ) : (
        <div className="z-scroll">
          {/* profile card */}
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', padding: '18px 16px' }}>
            <Avatar profile={me} size="lg" />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 16.5, display: 'flex', alignItems: 'center', gap: 7 }}>
                {me?.display_name}
              </div>
              <div style={{ fontSize: 13, color: 'var(--z-muted)' }}>
                {me?.zangi_number.replace(/(\d{2})(\d{4})(\d{4})/, '$1-$2-$3')}
              </div>
              {me?.username && (
                <div style={{ fontSize: 13, color: 'var(--z-accent-2)', fontWeight: 600 }}>@{me.username}</div>
              )}
            </div>
          </div>

          <div className="z-section-label">Account</div>
          <SettingRow icon={<User size={18} />} label="Edit profile" sub="Name, about, avatar" onClick={() => openScreen('edit-profile')} />
          <SettingRow
            icon={<Copy size={18} />}
            label="Copy Hydro number"
            onClick={() => {
              copyText(me?.zangi_number || '').then((ok) => setToast(ok ? 'Hydro number copied' : 'Could not copy — select it manually'));
            }}
          />
          <SettingRow icon={<KeyRoundIcon />} label={t('changePassword')} sub="Update your password" onClick={() => openScreen('password')} />
          <SettingRow icon={<MonitorIcon />} label={t('sessions')} sub="Devices signed in to this account" onClick={() => openScreen('sessions')} />

          <div className="z-section-label">Preferences</div>
          <SettingRow icon={<Bell size={18} />} label={t('notifications')} sub="Previews, sounds, permission" onClick={() => openScreen('notifications')} />
          <SettingRow icon={<Eye size={18} />} label={t('privacy')} sub="Read receipts, typing, last seen" onClick={() => openScreen('privacy')} />
          <SettingRow icon={<PaletteIcon />} label={t('appearance')} sub="Theme and wallpaper" onClick={() => openScreen('appearance')} />
          <SettingRow icon={<GlobeIcon />} label={t('language')} sub="English · हिन्दी" onClick={() => openScreen('language')} />
          <SettingRow icon={<VideoIcon />} label="Voice and video" sub="Devices, echo cancellation, mic test" onClick={() => openScreen('voice-video')} />
          <SettingRow icon={<Keyboard size={18} />} label={t('shortcuts')} onClick={() => openScreen('shortcuts')} />
          <SettingRow icon={<History size={18} />} label={t('storage')} sub="Usage and local cache" onClick={() => openScreen('storage')} />
          <SettingRow icon={<Star size={18} />} label={t('starred')} onClick={() => openScreen('starred')} />
          <SettingRow icon={<Shield size={18} />} label={t('blocked')} onClick={() => openScreen('blocked')} />

          <div className="z-section-label">Support</div>
          <SettingRow icon={<HelpCircle size={18} />} label={t('help')} onClick={() => openScreen('help')} />
          <SettingRow icon={<Info size={18} />} label={t('about')} sub={`Version ${APP_VERSION}`} onClick={() => openScreen('about')} />

          <div className="z-section-label" style={{ color: 'var(--z-danger)' }}>Danger zone</div>
          <SettingRow icon={<TrashIcon />} label={t('deleteAccount')} sub="Permanently erase everything" onClick={() => openScreen('delete-account')} danger />

          <div style={{ padding: '18px 16px 30px' }}>
            <button className="z-btn danger" style={{ width: '100%' }} onClick={() => signOut()}>
              <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
                <LogOut size={16} /> {t('signOut')}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* v5.4 WhatsApp-style floating action button */}
      {!searching && (tab === 'chats' || tab === 'contacts') && (
        <button
          className="z-fab"
          title={tab === 'chats' ? 'New chat' : 'Add contact'}
          aria-label={tab === 'chats' ? 'New chat' : 'Add contact'}
          onClick={() => (tab === 'chats' ? openScreen('new-chat') : setShowAddContact(true))}
        >
          {tab === 'chats' ? <MessageCircle size={22} /> : <Plus size={22} />}
        </button>
      )}
      {showGroup && <CreateGroupModal onClose={() => setShowGroup(false)} />}
      {showAddContact && <AddContactModal onClose={() => setShowAddContact(false)} />}
      {statusViewerIdx !== null && others[statusViewerIdx] && (
        <StatusViewerModal
          group={others[statusViewerIdx]}
          onClose={() => setStatusViewerIdx(null)}
          onNavigate={(dir) => {
            const next = statusViewerIdx + dir;
            if (next < 0 || next >= others.length) setStatusViewerIdx(null);
            else setStatusViewerIdx(next);
          }}
        />
      )}
      {myStatus && (
        <MyStatusModal
          existing={myStatusItems}
          onClose={() => setMyStatus(null)}
          onImage={(f) => { uploadStatusImage(f); setMyStatus(null); }}
        />
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) uploadStatusImage(f);
          e.target.value = '';
        }}
      />
    </aside>
  );
}

function SettingRow({ icon, label, sub, onClick, danger }: { icon: React.ReactNode; label: string; sub?: string; onClick?: () => void; danger?: boolean }) {
  return (
    <button className="z-chat-row" style={{ padding: '12px 16px', ...(danger ? { color: 'var(--z-danger)' } : {}) }} onClick={onClick}>
      <span style={{
        width: 38, height: 38, borderRadius: 10, background: 'var(--z-input)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--z-accent-2)', flexShrink: 0,
      }}>
        {icon}
      </span>
      <span className="z-chat-main">
        <span className="z-chat-name" style={{ display: 'block', fontSize: 14.5 }}>{label}</span>
        {sub && <span style={{ fontSize: 12.5, color: 'var(--z-muted)' }}>{sub}</span>}
      </span>
    </button>
  );
}

/* ------------------------------------------------------------ status modals */
function StatusViewerModal({
  group, onClose, onNavigate,
}: {
  group: [string, import('../lib/types').Status[]];
  onClose: () => void;
  onNavigate: (dir: 1 | -1) => void;
}) {
  const [uid, items] = group;
  const { profilesCache, markStatusViewed } = useApp();
  const [idx, setIdx] = useState(0);
  const p = profilesCache[uid];
  const item = items[idx];

  React.useEffect(() => {
    if (item) markStatusViewed(item.id);
    const t = setTimeout(() => {
      if (idx < items.length - 1) setIdx(idx + 1);
      else onNavigate(1);
    }, 5000);
    return () => clearTimeout(t);
  }, [idx, item?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!item) return null;

  return (
    <div className="z-status-viewer" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="z-status-card">
        <div className="z-status-progress">
          {items.map((_, i) => (
            <span key={i} className="seg">
              <i style={{ width: i < idx ? '100%' : i === idx ? '100%' : '0%', transition: 'width 4.8s linear' }} />
            </span>
          ))}
        </div>
        <div className="z-status-head">
          <Avatar profile={p} size="sm" />
          <div>
            <div className="zh-name">{p?.display_name || 'Status'}</div>
            <div className="zh-time">{timeAgo(item.created_at)}</div>
          </div>
        </div>
        <button className="z-icon-btn z-status-close" onClick={onClose}><X size={22} /></button>
        <button className="z-status-nav prev" onClick={() => (idx > 0 ? setIdx(idx - 1) : onNavigate(-1))} />
        <button className="z-status-nav next" onClick={() => (idx < items.length - 1 ? setIdx(idx + 1) : onNavigate(1))} />
        <div className="z-status-content">
          {item.type === 'image' && item.media_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.media_url} alt="" />
          ) : (
            <div style={{ padding: 40, textAlign: 'center', color: '#fff', fontSize: 22, fontWeight: 700 }}>
              {item.caption || '📷'}
            </div>
          )}
        </div>
        {item.caption && item.type === 'image' && (
          <div className="z-status-caption">{item.caption}</div>
        )}
      </div>
    </div>
  );
}

function MyStatusModal({
  existing, onClose, onImage,
}: {
  existing: import('../lib/types').Status[];
  onClose: () => void;
  onImage: (f: File) => void;
}) {
  const { addStatus, setToast } = useApp();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const post = async () => {
    if (!text.trim() && !busy) { setBusy(false); return; }
    setBusy(true);
    await addStatus({ mediaUrl: null, caption: text.trim(), type: 'text' });
    setBusy(false);
    onClose();
  };

  return (
    <Modal title="My status" onClose={onClose}
      footer={
        <>
          <button className="z-btn" onClick={() => fileRef.current?.click()}>
            <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><Camera size={15} /> Photo</span>
          </button>
          <button className="z-btn primary" onClick={post} disabled={busy || !text.trim()}>Post text status</button>
        </>
      }
    >
      <div className="z-field">
        <label>Write a status</label>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="What's on your mind?"
          maxLength={200}
          style={{ minHeight: 90 }}
        />
      </div>
      {existing.length > 0 && (
        <>
          <div className="z-section-label" style={{ paddingLeft: 0 }}>Current status</div>
          {existing.map((s) => (
            <div key={s.id} style={{
              display: 'flex', gap: 10, alignItems: 'center', padding: '10px 12px',
              background: 'var(--z-input)', borderRadius: 10, marginBottom: 8, fontSize: 13.5,
            }}>
              {s.type === 'image' && s.media_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.media_url} alt="" style={{ width: 42, height: 42, borderRadius: 8, objectFit: 'cover' }} />
              ) : <Play size={16} />}
              <span style={{ flex: 1 }}>{s.caption || 'Photo status'}</span>
              <span style={{ color: 'var(--z-muted)', fontSize: 12 }}>{timeAgo(s.created_at)}</span>
            </div>
          ))}
        </>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => { const f = e.target.files?.[0]; if (f) { onImage(f); onClose(); } }}
      />
    </Modal>
  );
}

/* storage helpers (kept local to avoid circular imports) */
async function supabaseStorageUpload(path: string, file: File) {
  const { supabase } = await import('../lib/supabase');
  return supabase.storage.from('statuses').upload(path, file, { upsert: true });
}
function supabaseStorageUrl(path: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return `${url}/storage/v1/object/public/statuses/${path}`;
}
