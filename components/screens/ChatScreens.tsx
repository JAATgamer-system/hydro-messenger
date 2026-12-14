'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../lib/store';
import { supabase } from '../../lib/supabase';
import { Message, Profile, Contact } from '../../lib/types';
import Avatar from '../Avatar';
import { Archive, ArchiveRestore, Star, Trash2, Ban, UserPlus, Search, Users, MessageCircle, X, ChevronRight } from '../Icons';

function Empty({ icon, title, sub }: { icon: React.ReactNode; title: string; sub: string }) {
  return (
    <div className="z-center-state">
      <div className="z-empty-ic">{icon}</div>
      <h3>{title}</h3>
      <p>{sub}</p>
    </div>
  );
}

/* ---------------- Archived chats ---------------- */

export function ArchivedScreen() {
  const { chats, setActiveChat, archiveChat, closeScreen, t } = useApp();
  const archived = useMemo(() => chats.filter((c) => c.archived), [chats]);

  if (!archived.length) {
    return <Empty icon={<Archive size={30} />} title="No archived chats" sub="Archive a chat from its right-click menu and it will wait for you here — out of sight, never deleted." />;
  }

  return (
    <div>
      <div className="z-hint" style={{ padding: '10px 16px 0' }}>
        Archived chats stay silent and hidden from your main list.
      </div>
      {archived.map((it) => {
        const title = it.chat.type === 'group'
          ? (it.chat.name || 'Group chat')
          : (it.otherUser?.display_name || 'Unknown');
        return (
          <div key={it.chat.id} className="z-arch-row">
            <button
              className="z-arch-open"
              onClick={() => { setActiveChat(it.chat.id); closeScreen(); }}
            >
              <Avatar profile={it.chat.type === 'direct' ? it.otherUser : null} name={title} url={it.chat.avatar_url} size="sm" />
              <span className="z-arch-txt">
                <b>{title}</b>
                <span>{it.lastMessage?.content || 'Say hi 👋'}</span>
              </span>
            </button>
            <button
              className="z-icon-btn"
              title={t('unpin') === 'unpin' ? 'Unarchive' : 'Unarchive'}
              onClick={() => archiveChat(it.chat.id, false)}
            >
              <ArchiveRestore size={17} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- Starred messages ---------------- */

export function StarredScreen() {
  const { me, chats, setActiveChat, closeScreen, toggleStarMessage, profilesCache } = useApp();
  const [rows, setRows] = useState<Message[] | null>(null);

  useEffect(() => {
    if (!me) return;
    let alive = true;
    (async () => {
      const { data } = await supabase
        .from('messages')
        .select('*')
        .contains('starred_by', [me.id])
        .order('created_at', { ascending: false })
        .limit(200);
      if (alive) setRows((data as Message[]) || []);
    })();
    return () => { alive = false; };
  }, [me]);

  if (rows === null) return <div className="z-msg-loading"><div className="z-spinner" style={{ margin: '40px auto' }} /></div>;
  if (!rows.length) {
    return <Empty icon={<Star size={30} />} title="No starred messages" sub="Tap the ★ on any message hover menu to keep it here for later." />;
  }

  const chatName = (id: string) => {
    const it = chats.find((c) => c.chat.id === id);
    if (!it) return 'Chat';
    return it.chat.type === 'group' ? (it.chat.name || 'Group chat') : (it.otherUser?.display_name || 'Direct chat');
  };

  return (
    <div>
      {rows.map((m) => (
        <div key={m.id} className="z-star-row">
          <button
            className="z-star-open"
            onClick={() => {
              setActiveChat(m.chat_id);
              window.dispatchEvent(new CustomEvent('zangi-goto-message', { detail: m.id }));
              closeScreen();
            }}
          >
            <span className="z-star-chatname">
              <MessageCircle size={13} /> {chatName(m.chat_id)}
            </span>
            <span className="z-star-body">
              <b>{m.sender_id === me?.id ? 'You' : (profilesCache[m.sender_id]?.display_name || 'Member')}:</b>{' '}
              {m.content || (m.type === 'image' ? '📷 Photo' : m.type === 'file' ? `📎 ${m.file_name || 'File'}` : 'Message')}
            </span>
            <span className="z-star-time">{new Date(m.created_at).toLocaleDateString()}</span>
          </button>
          <button className="z-icon-btn" title="Unstar" onClick={async () => {
            await toggleStarMessage(m);
            setRows((prev) => prev?.filter((x) => x.id !== m.id) || prev);
          }}>
            <Star size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}

/* ---------------- Blocked users ---------------- */

export function BlockedScreen() {
  const { contacts, contactProfiles, blockContact, openScreen } = useApp();
  const blocked = contacts.filter((c) => c.blocked);

  if (!blocked.length) {
    return <Empty icon={<Ban size={30} />} title="Nobody is blocked" sub="Block a contact from their profile and they'll appear here, unable to reach you." />;
  }

  return (
    <div>
      {blocked.map((c: Contact) => {
        const p = contactProfiles[c.contact_id];
        return (
          <div key={c.id} className="z-block-row">
            <Avatar profile={p || null} size="sm" />
            <span className="z-arch-txt">
              <b>{p?.display_name || 'Unknown'}</b>
              <span>{p?.username ? `@${p.username}` : p?.zangi_number || ''}</span>
            </span>
            <button className="z-btn sm" onClick={() => blockContact(c.id, false)}>Unblock</button>
          </div>
        );
      })}
      <div className="z-hint" style={{ padding: '12px 16px' }}>
        Unblocking restores their ability to message you. Their old chats stay hidden until you open them.
      </div>
    </div>
  );
}

/* ---------------- New chat picker ---------------- */

export function NewChatScreen() {
  const { contacts, contactProfiles, searchUsers, searchResults, openChatWith, closeScreen, setToast } = useApp();
  const [q, setQ] = useState('');

  useEffect(() => {
    const h = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      openChatWith(id).then((chatId) => { if (chatId) closeScreen(); });
    };
    window.addEventListener('zangi-open-chat-with', h as EventListener);
    return () => window.removeEventListener('zangi-open-chat-with', h as EventListener);
  }, [openChatWith, closeScreen]);

  const recent = contacts.filter((c) => !c.blocked).slice(0, 8);
  const results = q.trim() ? (searchResults?.users || []) : [];

  return (
    <div>
      <div className="z-newchat-search">
        <Search size={17} />
        <input
          autoFocus
          value={q}
          placeholder="Search by @username or Hydro number…"
          onChange={(e) => {
            setQ(e.target.value);
            if (e.target.value.trim()) searchUsers(e.target.value);
          }}
        />
        {q && <button onClick={() => { setQ(''); }} aria-label="Clear"><X size={15} /></button>}
      </div>

      <div style={{ padding: '6px 16px' }}>
        <button className="z-newchat-group" onClick={() => { closeScreen(); window.dispatchEvent(new Event('zangi-new-group')); }}>
          <span className="z-newchat-ic green"><Users size={18} /></span>
          <span><b>New group</b><small>Create a group chat</small></span>
          <ChevronRight size={16} style={{ marginLeft: 'auto', color: 'var(--z-muted)' }} />
        </button>
      </div>

      {results.length > 0 && (
        <>
          <div className="z-section-label">Results</div>
          {results.map((p: Profile) => (
            <button
              key={p.id}
              className="z-result-row"
              onClick={async () => {
                const chatId = await openChatWith(p.id);
                if (chatId) closeScreen();
                else setToast('Could not start chat');
              }}
            >
              <Avatar profile={p} size="sm" />
              <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                <b style={{ display: 'block', fontSize: 14.5 }}>{p.display_name}</b>
                <small style={{ color: 'var(--z-muted)' }}>
                  {p.username ? `@${p.username} · ` : ''}{p.zangi_number}
                </small>
              </span>
              <MessageCircle size={16} style={{ color: 'var(--z-accent-2)' }} />
            </button>
          ))}
        </>
      )}

      <div className="z-section-label">Recent contacts</div>
      {recent.length === 0 && (
        <div className="z-hint" style={{ padding: '4px 16px' }}>
          No contacts yet — search above by username or Hydro number.
        </div>
      )}
      {recent.map((c) => {
        const p = contactProfiles[c.contact_id];
        if (!p) return null;
        return (
          <button
            key={c.id}
            className="z-result-row"
            onClick={async () => {
              const chatId = await openChatWith(p.id);
              if (chatId) closeScreen();
            }}
          >
            <Avatar profile={p} size="sm" />
            <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
              <b style={{ display: 'block', fontSize: 14.5 }}>{p.display_name}</b>
              <small style={{ color: 'var(--z-muted)' }}>{p.username ? `@${p.username}` : p.zangi_number}</small>
            </span>
            <ChevronRight size={16} style={{ color: 'var(--z-muted)' }} />
          </button>
        );
      })}
      <div style={{ height: 24 }} />
    </div>
  );
}
