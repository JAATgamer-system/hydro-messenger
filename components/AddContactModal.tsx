'use client';
import React, { useState } from 'react';
import { useApp } from '../lib/store';
import { supabase } from '../lib/supabase';
import Modal from './Modal';
import Avatar from './Avatar';
import { Search, UserPlus, Shield } from './Icons';

export default function AddContactModal({ onClose }: { onClose: () => void }) {
  const { searchResults, searchUsers, clearSearch, me, setToast, refreshMe } = useApp();
  const [query, setQuery] = useState('');
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const onSearch = (v: string) => {
    setQuery(v);
    if (v.trim()) searchUsers(v); else clearSearch();
  };

  const add = async (userId: string) => {
    if (!me || busy) return;
    setBusy(true);
    const { error } = await supabase.from('contacts').insert({
      user_id: me.id,
      contact_id: userId,
    });
    setBusy(false);
    if (error && error.code === '23505') {
      setToast('Already in your contacts');
      setAdded((s) => new Set(s).add(userId));
      return;
    }
    if (error) { setToast(error.message); return; }
    setAdded((s) => new Set(s).add(userId));
    setToast('Contact added');
  };

  return (
    <Modal
      title="New contact"
      onClose={onClose}
      footer={<button className="z-btn primary" onClick={onClose}>Done</button>}
    >
      <div className="z-search" style={{ marginBottom: 12 }}>
        <Search size={16} />
        <input
          value={query}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Search @username or Hydro number…"
          autoFocus
        />
      </div>

      <div style={{
        display: 'flex', gap: 10, alignItems: 'flex-start', background: '#f0fdfa',
        border: '1px solid #99f6e4', borderRadius: 12, padding: '10px 12px',
        fontSize: 12.5, color: '#0f766e', lineHeight: 1.5, marginBottom: 14,
      }}>
        <Shield size={16} />
        <span>
          Like real Hydro, there is <b>no public phone-number directory</b>. Find people by
          @username or by their 10-digit Hydro Private Number (XX-XXXX-XXXX), or share your
          number with them so they can add you.
        </span>
      </div>

      {query.trim() && searchResults.users.length === 0 && (
        <div style={{ padding: '20px 8px', textAlign: 'center', color: 'var(--z-muted)', fontSize: 13.5 }}>
          No users found for “{query.trim()}”.
        </div>
      )}

      {searchResults.users.map((p) => (
        <div key={p.id} className="z-check-row">
          <Avatar profile={p} size="sm" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14.5, fontWeight: 600 }}>{p.display_name}</div>
            <div style={{ fontSize: 12.5, color: 'var(--z-muted)' }}>
              {p.zangi_number.replace(/(\d{2})(\d{4})(\d{4})/, '$1-$2-$3')}
              {p.username ? ` · @${p.username}` : ''}
            </div>
          </div>
          <button
            className="z-btn primary"
            style={{ padding: '7px 14px', fontSize: 13 }}
            disabled={added.has(p.id) || busy}
            onClick={() => add(p.id)}
          >
            {added.has(p.id) ? 'Added' : 'Add'}
          </button>
        </div>
      ))}
    </Modal>
  );
}
