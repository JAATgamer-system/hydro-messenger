'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { Message } from '../lib/types';
import {
  formatDateSeparator, formatTime, escapeRegExp, formatFileSize,
  fileIcon, cx,
} from '../lib/utils';
import Avatar from './Avatar';
import { Check, CheckCheck, Clock, Reply, Forward, Smile, Trash2, Download, Pencil, Star, Pin } from './Icons';
import { ConfirmDialog } from './dialogs';

const QUICK_EMOJI = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

interface Props {
  chatId: string;
  highlight?: string;
}

export default function MessageList({ chatId, highlight }: Props) {
  const {
    me, messages, messagesChatId, profilesCache, chats, markRead,
    loadMoreMessages, toggleReaction, deleteMessage, activeChatId,
    messageReads, messageDeliveries, queuedIds, setPendingForward, editMessage, toggleStarMessage, togglePinMessage, prefs,
  } = useApp();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [emojiFor, setEmojiFor] = useState<string | null>(null);
  const [replyFor, setReplyFor] = useState<Message | null>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [showJump, setShowJump] = useState(false);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const lastLenRef = useRef(0);
  const [confirmDel, setConfirmDel] = useState<Message | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [loadedImages, setLoadedImages] = useState<Set<string>>(new Set()); // data-saver taps

  // jump-to-message (from reply quotes, starred list, search)
  useEffect(() => {
    const onGoto = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (!id) return;
      // wait a tick so the target exists after any re-render
      requestAnimationFrame(() => {
        const el = document.querySelector(`[data-mid="${id}"]`);
        if (!el) return;
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setFlashId(id);
        window.setTimeout(() => setFlashId((cur) => (cur === id ? null : cur)), 1800);
      });
    };
    window.addEventListener('zangi-goto-message', onGoto);
    return () => window.removeEventListener('zangi-goto-message', onGoto);
  }, []);

  const chatMeta = chats.find((c) => c.chat.id === chatId);
  const clearedAt = chatMeta?.clearedAt || null;
  const rawList = messagesChatId === chatId ? messages : null;
  const list = rawList
    ? (clearedAt
        ? rawList.filter((m) => new Date(m.created_at).getTime() > new Date(clearedAt).getTime())
        : rawList)
    : null;
  const isGroup = chatMeta?.chat.type === 'group';

  // reset scroll bookkeeping when the chat changes
  useEffect(() => {
    lastLenRef.current = 0;
    setAtBottom(true);
    setShowJump(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId]);

  // autoscroll on new messages / open; offer "jump to latest" when scrolled up
  useEffect(() => {
    const el = scrollRef.current;
    const len = list?.length ?? 0;
    if (el && atBottom) el.scrollTop = el.scrollHeight;
    if (atBottom) {
      setShowJump(false);
    } else if (len > lastLenRef.current && lastLenRef.current !== 0) {
      setShowJump(true);
    }
    lastLenRef.current = len;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list?.length, chatId, atBottom]);

  useEffect(() => {
    markRead(chatId);
    setEditingId(null);
  }, [chatId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setLightbox(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 120);
    if (el.scrollTop < 80) loadMoreMessages();
  };

  const replyTarget = useMemo(() => {
    if (!replyFor) return null;
    return (list || []).find((m) => m.id === replyFor.id) || replyFor;
  }, [replyFor, list]);
  void replyTarget;

  // expose reply state up via simple custom event for composer
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<Message>).detail;
      setReplyFor(detail);
    };
    window.addEventListener('zangi-reply' as any, handler as any);
    return () => window.removeEventListener('zangi-reply' as any, handler as any);
  }, []);

  if (!list) {
    return (
      <div className="z-msg-area" ref={scrollRef}>
        <div className="z-msg-loading"><div className="z-spinner" style={{ margin: '40px auto' }} /></div>
      </div>
    );
  }

  const hl = highlight && highlight.trim()
    ? new RegExp(`(${escapeRegExp(highlight.trim())})`, 'ig')
    : null;

  const renderContent = (m: Message) => {
    if (m.deleted_for_everyone) {
      return <span style={{ fontStyle: 'italic', color: 'var(--z-muted)' }}>This message was deleted</span>;
    }
    if (m.type === 'image' && m.file_url) {
      if (prefs.saveData && !loadedImages.has(m.id)) {
        return (
          <button
            className="z-img-offer"
            onClick={() => setLoadedImages((prev) => new Set(prev).add(m.id))}
            title="Data saver is on — tap to load this photo"
          >
            📷 Photo · tap to load
          </button>
        );
      }
      return (
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="z-img-msg"
            src={m.file_url}
            alt={m.file_name || 'image'}
            onClick={() => setLightbox(m.file_url!)}
          />
          {m.content && m.content !== m.file_name && <span>{hl ? highlightText(m.content, hl) : m.content}</span>}
        </div>
      );
    }
    if (m.type === 'file' && m.file_url) {
      return (
        <a className="z-file-msg" href={m.file_url} target="_blank" rel="noreferrer" download>
          <span className="z-file-ic">{fileIcon(m.file_name || 'file')}</span>
          <span style={{ minWidth: 0, flex: 1 }}>
            <span className="z-file-name" style={{ display: 'block' }}>{m.file_name}</span>
            <span className="z-file-size">{formatFileSize(m.file_size)}</span>
          </span>
          <Download size={17} />
        </a>
      );
    }
    if (hl) return <>{highlightText(m.content, hl)}</>;
    return <>{m.content}</>;
  };

  let prevDate = '';
  let prevSender = '';

  return (
    <div className="z-msg-area" ref={scrollRef} onScroll={onScroll}>
      {list.length === 0 && (
        <div className="z-empty z-chat-empty">
          <span style={{ fontSize: 40 }}>👋</span>
          <h3>No messages yet</h3>
          <p>Say hi — messages in this chat are private between the members.</p>
        </div>
      )}

      {list.some((m) => m.pinned && !m.deleted_for_everyone) && (
        <div className="z-pinned-bar">
          <span className="z-pinned-ic"><Pin size={13} /></span>
          {list.filter((m) => m.pinned && !m.deleted_for_everyone).slice(0, 3).map((m) => (
            <button
              key={m.id}
              className="z-pinned-chip"
              onClick={() => window.dispatchEvent(new CustomEvent('zangi-goto-message', { detail: m.id }))}
              title={m.content || 'Pinned message'}
            >
              <Star size={11} /> {m.content || (m.type === 'image' ? '📷 Photo' : m.type === 'file' ? '📎 File' : 'Message')}
            </button>
          ))}
        </div>
      )}

      {list.map((m, i) => {
        const d = new Date(m.created_at);
        const dateKey = d.toDateString();
        const showDate = dateKey !== prevDate;
        prevDate = dateKey;

        if (m.type === 'system') {
          return (
            <div key={m.id} className="z-msg-row system">
              <div className="z-system-msg">{m.content}</div>
            </div>
          );
        }

        const mine = m.sender_id === me?.id;
        const sender = profilesCache[m.sender_id];
        const showAuthor = isGroup && !mine && m.sender_id !== prevSender;
        const isCont = m.sender_id === prevSender && !showDate;
        prevSender = m.sender_id;

        // last message of a same-sender / same-day run → tail (bubble corner + avatar slot)
        const next = list[i + 1];
        const nextDate = next ? new Date(next.created_at).toDateString() : null;
        const isTail = !next
          || next.type === 'system'
          || next.sender_id !== m.sender_id
          || nextDate !== dateKey;

        const replyMsg = m.reply_to ? list.find((x) => x.id === m.reply_to) : null;
        const reactions = Object.entries(m.reactions || {});
        const readByOther = (messageReads[m.id] || []).some((u) => u !== me?.id);
        const deliveredByOther = (messageDeliveries[m.id] || []).some((u) => u !== me?.id);
        const isQueued = queuedIds.includes(m.id);

        return (
          <React.Fragment key={m.id}>
            {showDate && <div className="z-date-sep">{formatDateSeparator(m.created_at)}</div>}
            <div
              data-mid={m.id}
              className={cx(
                'z-msg-row', mine ? 'out' : 'in', isCont && 'cont', isTail && 'tail',
                m.pinned && 'is-pinned', m.starred_by?.includes(me?.id || '') && 'is-starred',
                flashId === m.id && 'z-msg-flash',
              )}
            >
              {/* group avatars: shown on the last message of an incoming run */}
              {isGroup && !mine && (
                isTail ? (
                  <div className="z-msg-ava">
                    <Avatar profile={sender || null} name={sender?.display_name} size="sm" />
                  </div>
                ) : (
                  <div className="z-msg-ava-spacer" />
                )
              )}

              <div className="z-msg-wrap">
                <div className="z-msg-hover-actions">
                  <button className="z-hover-btn" title="React" onClick={() => setEmojiFor(emojiFor === m.id ? null : m.id)}>
                    <Smile size={14} />
                  </button>
                  <button
                    className="z-hover-btn"
                    title="Reply"
                    onClick={() => {
                      window.dispatchEvent(new CustomEvent('zangi-reply', { detail: m }));
                    }}
                  >
                    <Reply size={14} />
                  </button>
                  {!m.deleted_for_everyone && (
                    <button className="z-hover-btn" title="Forward" onClick={() => setPendingForward(m)}>
                      <Forward size={14} />
                    </button>
                  )}
                  {mine && !m.deleted_for_everyone && m.type === 'text' && (
                    <button
                      className="z-hover-btn"
                      title="Edit"
                      onClick={() => { setEditingId(m.id); setEditText(m.content); }}
                    >
                      <Pencil size={14} />
                    </button>
                  )}
                  <button
                    className="z-hover-btn"
                    title={m.starred_by?.includes(me?.id || '') ? 'Unstar' : 'Star'}
                    onClick={() => toggleStarMessage(m)}
                  >
                    <Star size={14} />
                  </button>
                  <button
                    className="z-hover-btn"
                    title={m.pinned ? 'Unpin' : 'Pin'}
                    onClick={() => togglePinMessage(m)}
                  >
                    <Pin size={14} />
                  </button>
                  {mine && (
                    <button className="z-hover-btn" title="Delete" onClick={() => setConfirmDel(m)}>
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>

                {emojiFor === m.id && (
                  <div className="z-emoji-pop">
                    {QUICK_EMOJI.map((e) => (
                      <button key={e} onClick={() => { toggleReaction(chatId, m.id, e); setEmojiFor(null); }}>{e}</button>
                    ))}
                  </div>
                )}

                <div className="z-bubble">
                  {showAuthor && (
                    <div className="z-msg-author" style={{ color: `hsl(${(m.sender_id.charCodeAt(0) * 37) % 360} 55% 42%)` }}>
                      {sender?.display_name || 'Member'}
                    </div>
                  )}
                  {m.forwarded_from && (
                    <div className="z-msg-author z-msg-fwd">
                      ↪ Forwarded from {profilesCache[m.forwarded_from]?.display_name || 'member'}
                    </div>
                  )}
                  {replyMsg && (
                    <div className="z-reply-quote">
                      <b>{replyMsg.sender_id === me?.id ? 'You' : (profilesCache[replyMsg.sender_id]?.display_name || 'Member')}</b>
                      <span>{replyMsg.content || 'Message'}</span>
                    </div>
                  )}
                  <div className="z-msg-content">
                    {editingId === m.id ? (
                      <span style={{ display: 'block' }}>
                        <textarea
                          value={editText}
                          onChange={(e) => setEditText(e.target.value)}
                          rows={2}
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              editMessage(m.id, editText).then(() => setEditingId(null));
                            }
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          style={{
                            width: '100%', border: '1.5px solid var(--z-accent)', borderRadius: 10,
                            padding: '6px 8px', fontSize: 14.5, fontFamily: 'inherit', outline: 'none',
                            resize: 'none', background: '#fff', color: '#0f172a',
                          }}
                        />
                        <span style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', marginTop: 6 }}>
                          <button className="z-btn" style={{ padding: '3px 10px', fontSize: 12 }} onClick={() => setEditingId(null)}>Cancel</button>
                          <button
                            className="z-btn primary"
                            style={{ padding: '3px 10px', fontSize: 12 }}
                            onClick={() => { editMessage(m.id, editText).then(() => setEditingId(null)); }}
                          >
                            Save
                          </button>
                        </span>
                      </span>
                    ) : renderContent(m)}
                    <span className="z-msg-meta">
                      {m.edited && <span className="z-edited">edited</span>}
                      {formatTime(m.created_at)}
                      {mine && (m.deleted_for_everyone
                        ? <Trash2 size={12} />
                        : isQueued ? (
                            <span title="Queued — sends when you're back online"><Clock size={13} className="z-tick queued" /></span>
                          ) : readByOther ? (
                            <CheckCheck size={13} className="z-tick read" />
                          ) : deliveredByOther ? (
                            <span title="Delivered"><CheckCheck size={13} className="z-tick delivered" /></span>
                          ) : isGroup ? (
                            <CheckCheck size={13} className="z-tick unread" />
                          ) : (
                            <Check size={13} className="z-tick unread" />
                          ))}
                    </span>
                  </div>
                </div>

                {reactions.length > 0 && (
                  <div className="z-reactions">
                    {reactions.map(([emoji, users]) => (
                      <button
                        key={emoji}
                        className={cx('z-reaction-chip', users.includes(me!.id) && 'mine')}
                        onClick={() => toggleReaction(chatId, m.id, emoji)}
                      >
                        {emoji} {users.length > 1 ? users.length : ''}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </React.Fragment>
        );
      })}

      {list.length > 0 && (
        <div className="z-msg-loading" style={{ marginTop: 10 }}>
          <span className="z-privacy-note">🔒 End-to-end private · messages are yours</span>
        </div>
      )}

      {showJump && (
        <button
          className="z-jump-latest"
          onClick={() => {
            const el = scrollRef.current;
            if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
            setAtBottom(true);
            setShowJump(false);
          }}
        >
          ↓ New messages
        </button>
      )}

      {lightbox && (
        <div className="z-lightbox" onClick={() => setLightbox(null)}>
          <button className="z-lightbox-close" aria-label="Close" onClick={() => setLightbox(null)}>×</button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lightbox} alt="preview" onClick={(e) => e.stopPropagation()} />
        </div>
      )}

      {confirmDel && (
        <ConfirmDialog
          title="🗑 Delete message?"
          message="This message will be deleted for everyone in this chat. This can't be undone."
          confirmLabel="Delete"
          danger
          onConfirm={() => { deleteMessage(confirmDel.id); setConfirmDel(null); }}
          onCancel={() => setConfirmDel(null)}
        />
      )}
    </div>
  );
}

function highlightText(text: string, re: RegExp) {
  const parts = text.split(re);
  return parts.map((part, i) =>
    (i % 2 === 1 ? (
      <mark key={i} style={{ background: '#fde68a', borderRadius: 3, padding: '0 2px' }}>{part}</mark>
    ) : <span key={i}>{part}</span>));
}
