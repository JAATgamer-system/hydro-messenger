'use client';
import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { ChatListItem } from '../lib/types';
import {
  Pin, PinOff, VolumeX, Bell, Archive, ArchiveRestore, Trash2,
  Info, Star,
} from './Icons';

interface MenuState { x: number; y: number; item: ChatListItem }

export default function ChatContextMenu() {
  const app = useApp();
  const [menu, setMenu] = useState<MenuState | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = (e.target as HTMLElement).closest?.('[data-chat-row]');
      if (!target) return;
      e.preventDefault();
      const chatId = target.getAttribute('data-chat-row');
      const item = app.chats.find((c) => c.chat.id === chatId);
      if (!item) return;
      const w = 220, h = 260;
      setMenu({
        x: Math.min(e.clientX, window.innerWidth - w - 8),
        y: Math.min(e.clientY, window.innerHeight - h - 8),
        item,
      });
    };
    const close = () => setMenu(null);
    window.addEventListener('contextmenu', handler);
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('contextmenu', handler);
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [app.chats]);

  if (!menu) return null;
  const { item } = menu;
  const chatId = item.chat.id;

  const act = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    setMenu(null);
    fn();
  };

  return (
    <div
      ref={ref}
      className="z-context-menu"
      style={{ left: menu.x, top: menu.y }}
      onClick={(e) => e.stopPropagation()}
    >
      <button className="z-menu-item" onClick={act(() => app.togglePin(chatId))}>
        {item.pinned ? <PinOff size={16} /> : <Pin size={16} />}
        {item.pinned ? 'Unpin chat' : 'Pin chat'}
      </button>
      <button
        className="z-menu-item"
        onClick={act(() => window.dispatchEvent(new CustomEvent('zangi-mute-picker', { detail: chatId })))}
      >
        {item.muted ? <Bell size={16} /> : <VolumeX size={16} />}
        {item.muted ? 'Unmute' : 'Mute for…'}
      </button>
      <button className="z-menu-item" onClick={act(() => app.archiveChat(chatId, !item.archived))}>
        {item.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
        {item.archived ? 'Unarchive' : 'Archive chat'}
      </button>
      <button className="z-menu-item" onClick={act(() => app.openScreen('starred'))}>
        <Star size={16} /> Starred messages
      </button>
      <button className="z-menu-item" onClick={act(() => app.setActiveChat(chatId))}>
        <Info size={16} /> Open chat info
      </button>
      <div className="z-menu-sep" />
      <button
        className="z-menu-item danger"
        onClick={act(() => {
          window.dispatchEvent(new CustomEvent('zangi-clear-chat', { detail: chatId }));
        })}
      >
        <Trash2 size={16} /> Clear chat
      </button>
    </div>
  );
}
