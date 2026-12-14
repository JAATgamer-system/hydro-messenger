'use client';
import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { Message } from '../lib/types';
import { Send, Smile, Paperclip, X, Image as ImageIcon, FileText, Camera } from './Icons';

const EMOJIS = [
  '😀', '😂', '🤣', '😊', '😍', '😘', '😎', '🤔',
  '😅', '😢', '😭', '😡', '🥳', '😱', '😇', '🙃',
  '👍', '👎', '👌', '🙌', '👏', '🤝', '🙏', '💪',
  '❤️', '🔥', '✨', '🎉', '⭐', '💯', '🌹', '☕',
  '😀', '😃', '😄', '😁', '😆', '😉', '🥰', '🤯',
  '😴', '🤗', '🤭', '🤫', '🤐', '😶', '😏', '😒',
  '🤝', '✌️', '🤞', '🤙', '👋', '🖐️', '👀', '🧠',
  '🎵', '🎶', '🎬', '🏆', '🥇', '🎁', '🌹', '🌻',
];

export default function Composer({ chatId }: { chatId: string }) {
  const { sendMessage, sendFile, setToast, sendTyping } = useApp();
  const [text, setText] = useState('');
  const [showAttach, setShowAttach] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [reply, setReply] = useState<Message | null>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLInputElement>(null);
  const draftKey = `zangi-draft-${chatId}`;

  // persist the draft per chat: survives switching chats, closing, and reloads
  const saveDraft = (v: string) => {
    try {
      if (v) localStorage.setItem(draftKey, v);
      else localStorage.removeItem(draftKey);
    } catch { /* storage optional */ }
  };

  useEffect(() => {
    const handler = (e: Event) => setReply((e as CustomEvent<Message>).detail);
    window.addEventListener('zangi-reply', handler as EventListener);
    return () => window.removeEventListener('zangi-reply', handler as EventListener);
  }, []);

  useEffect(() => {
    setReply(null);
    let saved = '';
    try { saved = localStorage.getItem(`zangi-draft-${chatId}`) || ''; } catch { /* ignore */ }
    setText(saved);
    if (saved) {
      requestAnimationFrame(() => {
        const ta = taRef.current;
        if (ta) {
          ta.focus();
          ta.style.height = 'auto';
          ta.style.height = `${Math.min(ta.scrollHeight, 120)}px`;
        }
      });
    }
  }, [chatId]);

  const autoGrow = () => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight, 120)}px`;
  };

  const submit = async () => {
    const body = text.trim();
    if (!body) return;
    setText('');
    setReply(null);
    saveDraft('');
    if (taRef.current) taRef.current.style.height = 'auto';
    await sendMessage(chatId, body, { replyTo: reply?.id });
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 100 * 1024 * 1024) { setToast('Max file size 100 MB'); return; }
    setShowAttach(false);
    await sendFile(chatId, f, reply?.id || undefined);
  };

  return (
    <>
      {reply && (
        <div className="z-reply-bar">
          <div className="rb-body">
            <b>Replying to message</b>
            <span>{reply.content || 'Attachment'}</span>
          </div>
          <button className="z-icon-btn" onClick={() => setReply(null)}><X size={17} /></button>
        </div>
      )}

      <div className="z-composer">
        {showAttach && (
          <div className="z-attach-menu">
            <button className="z-attach-item" onClick={() => { setShowAttach(false); imgRef.current?.click(); }}>
              <ImageIcon size={18} /> Photo from gallery
            </button>
            <button className="z-attach-item" onClick={() => { setShowAttach(false); fileRef.current?.click(); }}>
              <FileText size={18} /> Document / file
            </button>
            <button className="z-attach-item" onClick={() => { setShowAttach(false); imgRef.current?.click(); }}>
              <Camera size={18} /> Camera image
            </button>
          </div>
        )}

        {showEmoji && (
          <div className="z-emoji-tray">
            {EMOJIS.map((e, i) => (
              <button
                key={`${e}-${i}`}
                onClick={() => {
                  setText((t) => {
                    const next = t + e;
                    saveDraft(next);
                    return next;
                  });
                  taRef.current?.focus();
                }}
              >
                {e}
              </button>
            ))}
          </div>
        )}

        <div className="z-composer-box">
          <button
            className="z-icon-btn z-attach-btn"
            title="Attach"
            onClick={() => { setShowAttach(!showAttach); setShowEmoji(false); }}
          >
            <Paperclip size={19} />
          </button>

          <textarea
            ref={taRef}
            value={text}
            rows={1}
            placeholder="Message"
            onChange={(e) => { setText(e.target.value); saveDraft(e.target.value); autoGrow(); sendTyping(chatId); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
          />

          <button
            className="z-icon-btn z-emoji-btn"
            title="Emoji"
            onClick={() => { setShowEmoji(!showEmoji); setShowAttach(false); }}
          >
            <Smile size={19} />
          </button>
        </div>

        <button className="z-send-btn" onClick={submit} disabled={!text.trim()} title="Send">
          <Send size={20} />
        </button>

        <input
          ref={fileRef}
          type="file"
          hidden
          onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }}
        />
        <input
          ref={imgRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }}
        />
      </div>
    </>
  );
}
