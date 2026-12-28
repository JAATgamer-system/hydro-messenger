'use client';
import React, { useMemo, useState } from 'react';
import { useApp } from '../lib/store';
import { timeAgo, formatFileSize, copyText } from '../lib/utils';
import Avatar from './Avatar';
import Modal from './Modal';
import { ConfirmDialog } from './dialogs';
import {
  Phone, Video, X, Shield, Bell, BellOff, Ban, Trash2, Copy,
  Users, Lock, Image as ImageIcon, CheckCircle2, LogOut,
} from './Icons';

interface Props {
  onClose: () => void;
  chatId: string;
  onAddMembers?: (ids: string[]) => void;
}

export default function ProfileView({ onClose, chatId, onAddMembers }: Props) {
  const [confirmBox, setConfirmBox] = useState<{ title: string; message: string; onConfirm: () => void } | null>(null);
  const app = useApp();
  const {
    me, chats, messages, profilesCache, onlineMap, lastSeenMap,
    startCall, setToast, toggleMute, contacts, blockContact, removeContact,
    leaveGroup, removeGroupMember,
  } = app;

  const item = chats.find((c) => c.chat.id === chatId);
  const [showAdd, setShowAdd] = React.useState(false);

  const media = useMemo(
    () => (messages || []).filter((m) => m.type === 'image' && m.file_url && !m.deleted_for_everyone).slice(-30).reverse(),
    [messages],
  );

  const members = item?.members || [];
  const candidates = useMemo(() => {
    const memberIds = new Set(members.map((m) => m.id));
    return Object.values(profilesCache).filter(
      (p) => p.id !== me?.id && !memberIds.has(p.id),
    ).slice(0, 50);
  }, [members, profilesCache, me]);

  if (!item) return null;
  const { chat, otherUser, muted, myRole } = item;
  const isGroup = chat.type === 'group';
  const iAmManager = !!me && (chat.created_by === me.id || myRole === 'admin');

  const contact = otherUser ? contacts.find((c) => c.contact_id === otherUser.id) : null;
  const lastSeen = otherUser ? lastSeenMap[otherUser.id] || otherUser.last_seen : null;

  const copyNumber = (num: string) => {
    copyText(num).then((ok) => setToast(ok ? 'Hydro number copied' : 'Could not copy — select it manually'));
  };

  return (
    <div className="z-overlay z-profile-overlay" style={{ zIndex: 60 }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="z-profile-view z-profile-card">
        <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '10px 12px 0' }}>
          <button className="z-icon-btn" onClick={onClose}><X size={20} /></button>
        </div>

        <div className="z-profile-cover" style={{ paddingTop: 8, paddingBottom: 60 }}>
          <Avatar
            profile={isGroup ? null : otherUser}
            name={isGroup ? chat.name || 'Group' : undefined}
            url={chat.avatar_url}
            size="xl"
            style={{ border: '4px solid rgba(255,255,255,0.85)' }}
          />
          <h2>{isGroup ? (chat.name || 'Group chat') : otherUser?.display_name}</h2>
          <div className="pn">
            {isGroup
              ? `${members.length} members`
              : otherUser?.zangi_number.replace(/(\d{2})(\d{4})(\d{4})/, '$1-$2-$3')}
          </div>
          <div className="ps">
            {isGroup
              ? `Created by ${profilesCache[chat.created_by || '']?.display_name || 'member'}`
              : (otherUser && onlineMap[otherUser.id] ? 'online' : lastSeen ? `last seen ${timeAgo(lastSeen)}` : 'offline')}
          </div>

          {!isGroup && otherUser && (
            <div className="z-profile-actions">
              <button className="z-profile-action" onClick={() => { onClose(); startCall(otherUser.id, 'voice'); }}>
                <span className="pac"><Phone size={20} /></span> Audio call
              </button>
              <button className="z-profile-action" onClick={() => { onClose(); startCall(otherUser.id, 'video'); }}>
                <span className="pac"><Video size={20} /></span> Video call
              </button>
              <button className="z-profile-action" onClick={() => copyNumber(otherUser.zangi_number)}>
                <span className="pac"><Copy size={20} /></span> Copy number
              </button>
            </div>
          )}
          {isGroup && (
            <div className="z-profile-actions">
              {iAmManager && (
                <button className="z-profile-action" onClick={() => setShowAdd(true)}>
                  <span className="pac"><Users size={20} /></span> Add members
                </button>
              )}
              <button
                className="z-profile-action"
                onClick={() => setConfirmBox({
                  title: 'Leave this group?',
                  message: 'You will stop receiving messages from this group. An admin can add you back later.',
                  onConfirm: () => leaveGroup(chat.id),
                })}
              >
                <span className="pac" style={{ background: 'rgba(239,68,68,0.35)' }}>
                  <LogOut size={20} />
                </span>
                Leave
              </button>
            </div>
          )}
        </div>

        <div className="z-profile-body">
          {!isGroup && otherUser?.about && (
            <div className="z-info-card">
              <div className="lbl">About</div>
              <div className="val">{otherUser.about}</div>
            </div>
          )}

          {!isGroup && otherUser && (
            <div className="z-info-card">
              <div className="lbl">Hydro Private Number</div>
              <div className="val" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Lock size={14} style={{ color: 'var(--z-accent-2)' }} />
                {otherUser.zangi_number.replace(/(\d{2})(\d{4})(\d{4})/, '$1-$2-$3')}
                <button className="z-btn" style={{ padding: '4px 10px', fontSize: 12, marginLeft: 'auto' }} onClick={() => copyNumber(otherUser.zangi_number)}>
                  Copy
                </button>
              </div>
              <div style={{ fontSize: 12, color: 'var(--z-muted)', marginTop: 8, display: 'flex', gap: 6 }}>
                <Shield size={13} /> Hidden from any public directory — shared only with you.
              </div>
            </div>
          )}

          {isGroup && (
            <div className="z-info-card">
              <div className="lbl">Members ({members.length})</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {members.map((m) => (
                  <div key={m.id} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <Avatar profile={m} size="sm" online={onlineMap[m.id]} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>
                        {m.id === me?.id ? `${m.display_name} (you)` : m.display_name}
                        {m.id === chat.created_by && (
                          <span style={{ fontSize: 10.5, marginLeft: 6, color: 'var(--z-accent-2)', fontWeight: 700 }}>ADMIN</span>
                        )}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--z-muted)' }}>
                        {m.zangi_number.replace(/(\d{2})(\d{4})(\d{4})/, '$1-$2-$3')}
                      </div>
                    </div>
                    {iAmManager && m.id !== me?.id && (
                      <button
                        className="z-icon-btn"
                        title="Remove from group"
                        style={{ color: 'var(--z-danger)', width: 30, height: 30 }}
                        onClick={() => setConfirmBox({
                          title: `Remove ${m.display_name}?`,
                          message: 'They will be removed from this group and lose access to its messages.',
                          onConfirm: () => removeGroupMember(chat.id, m.id),
                        })}
                      >
                        <X size={16} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="z-info-card">
            <div className="lbl">
              <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                <ImageIcon size={13} /> Shared media
              </span>
            </div>
            {media.length === 0 ? (
              <div className="z-media-empty">No shared photos yet.</div>
            ) : (
              <div className="z-media-grid">
                {media.map((m) => (
                  <a key={m.id} href={m.file_url!} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.file_url!} alt="" />
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="z-info-card" style={{ padding: 8 }}>
            <SettingLine
              icon={muted ? <Bell size={17} /> : <BellOff size={17} />}
              label={muted ? 'Unmute notifications' : 'Mute notifications'}
              onClick={() => toggleMute(chat.id)}
            />
            {!isGroup && contact && (
              <SettingLine
                icon={<Ban size={17} />}
                label={contact.blocked ? 'Unblock contact' : 'Block contact'}
                danger={!contact.blocked}
                onClick={() => {
                  if (contact.blocked) { blockContact(contact.id, false); return; }
                  setConfirmBox({
                    title: `Block ${profilesCache[contact.id]?.display_name || 'this contact'}?`,
                    message: "They won't be able to message or call you, and they won't be notified.",
                    onConfirm: () => blockContact(contact.id, true),
                  });
                }}
              />
            )}
            {!isGroup && contact && (
              <SettingLine
                icon={<Trash2 size={17} />}
                label="Remove from contacts"
                danger
                onClick={() => { removeContact(contact.id); onClose(); }}
              />
            )}
            <SettingLine
              icon={<Lock size={17} />}
              label="Encryption: chats are private"
              sub="Only chat members can read messages"
              onClick={() => setToast('Messages are protected')}
            />
          </div>
        </div>

        {showAdd && onAddMembers && (
          <Modal title="Add members" onClose={() => setShowAdd(false)}>
            <AddMembersBody candidates={candidates} onAdd={(ids) => { onAddMembers(ids); setShowAdd(false); }} />
          </Modal>
        )}

        {confirmBox && (
          <ConfirmDialog
            title={confirmBox.title}
            message={confirmBox.message}
            confirmLabel="Confirm"
            danger
            onConfirm={() => { confirmBox.onConfirm(); setConfirmBox(null); }}
            onCancel={() => setConfirmBox(null)}
          />
        )}
      </div>
    </div>
  );
}

function SettingLine({ icon, label, sub, onClick, danger }: {
  icon: React.ReactNode; label: string; sub?: string; onClick?: () => void; danger?: boolean;
}) {
  return (
    <button
      className="z-menu-item"
      style={{ width: '100%', padding: '11px 10px', color: danger ? 'var(--z-danger)' : 'var(--z-text)' }}
      onClick={onClick}
    >
      {icon}
      <span style={{ flex: 1, textAlign: 'left' }}>
        {label}
        {sub && <span style={{ display: 'block', fontSize: 11.5, color: 'var(--z-muted)', fontWeight: 400 }}>{sub}</span>}
      </span>
    </button>
  );
}

function AddMembersBody({ candidates, onAdd }: { candidates: any[]; onAdd: (ids: string[]) => void }) {
  const [sel, setSel] = React.useState<Set<string>>(new Set());
  const toggle = (id: string) => setSel((prev) => {
    const n = new Set(prev);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });

  if (candidates.length === 0) {
    return <div style={{ color: 'var(--z-muted)', fontSize: 13.5, padding: 14, textAlign: 'center' }}>
      Everyone you know is already in this group. Add new contacts to invite more people.
    </div>;
  }

  return (
    <>
      {candidates.map((p) => (
        <div key={p.id} className="z-check-row" onClick={() => toggle(p.id)}>
          <Avatar profile={p} size="sm" />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 14.5, fontWeight: 600 }}>{p.display_name}</div>
            <div style={{ fontSize: 12.5, color: 'var(--z-muted)' }}>{p.zangi_number}</div>
          </div>
          <span className={`z-check${sel.has(p.id) ? ' on' : ''}`}>
            {sel.has(p.id) && <CheckCircle2 size={13} />}
          </span>
        </div>
      ))}
      <div style={{ textAlign: 'right', marginTop: 12 }}>
        <button className="z-btn primary" disabled={sel.size === 0} onClick={() => onAdd(Array.from(sel))}>
          Add {sel.size > 0 ? `(${sel.size})` : ''}
        </button>
      </div>
    </>
  );
}
