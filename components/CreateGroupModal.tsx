'use client';
import React, { useMemo, useState } from 'react';
import { useApp } from '../lib/store';
import Modal from './Modal';
import Avatar from './Avatar';
import { Search, Check, Users } from './Icons';

export default function CreateGroupModal({ onClose }: { onClose: () => void }) {
  const { contacts, contactProfiles, onlineMap, createGroup, searchResults, searchUsers, clearSearch, me } = useApp();
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);

  const searching = query.trim().length > 0;

  const list = useMemo(() => {
    if (searching) return searchResults.users;
    return contacts
      .map((c) => contactProfiles[c.contact_id])
      .filter(Boolean);
  }, [searching, searchResults.users, contacts, contactProfiles]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const submit = async () => {
    if (!name.trim() || selected.size === 0 || busy) return;
    setBusy(true);
    const id = await createGroup(name.trim(), Array.from(selected));
    setBusy(false);
    if (id) onClose();
  };

  return (
    <Modal
      title="New group"
      onClose={onClose}
      footer={
        <>
          <button className="z-btn" onClick={onClose}>Cancel</button>
          <button className="z-btn primary" onClick={submit} disabled={!name.trim() || selected.size === 0 || busy}>
            {busy ? 'Creating…' : `Create group (${selected.size + 1})`}
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 16 }}>
        <div style={{
          width: 64, height: 64, borderRadius: '50%', background: 'var(--z-accent-soft)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--z-accent-2)',
        }}>
          <Users size={28} />
        </div>
        <div className="z-field" style={{ flex: 1, marginBottom: 0 }}>
          <label>Group name</label>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Weekend Plans" maxLength={60} />
        </div>
      </div>

      <div className="z-search" style={{ marginBottom: 10 }}>
        <Search size={16} />
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (e.target.value.trim()) searchUsers(e.target.value); else clearSearch();
          }}
          placeholder="Search people…"
        />
      </div>

      <div className="z-section-label" style={{ paddingLeft: 0 }}>
        {searching ? 'Results' : 'Your contacts'} — pick members
      </div>

      {list.length === 0 && (
        <div style={{ padding: '18px 6px', color: 'var(--z-muted)', fontSize: 13.5, textAlign: 'center' }}>
          No people found. Add contacts first, or search by @username / Hydro number.
        </div>
      )}

      {list.map((p) => {
        const on = selected.has(p.id) || p.id === me?.id;
        const isMe = p.id === me?.id;
        return (
          <div key={p.id} className="z-check-row" onClick={() => !isMe && toggle(p.id)}>
            <Avatar profile={p} size="sm" online={onlineMap[p.id]} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14.5, fontWeight: 600 }}>
                {p.display_name}{isMe && <span style={{ color: 'var(--z-muted)', fontWeight: 400 }}> (you)</span>}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--z-muted)' }}>
                {p.zangi_number.replace(/(\d{2})(\d{4})(\d{4})/, '$1-$2-$3')}
                {p.username ? ` · @${p.username}` : ''}
              </div>
            </div>
            <span className={`z-check${on ? ' on' : ''}`}>{on && <Check size={13} />}</span>
          </div>
        );
      })}
    </Modal>
  );
}
