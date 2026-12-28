'use client';
import React, { useState } from 'react';
import { useApp } from '../lib/store';
import { supabase } from '../lib/supabase';
import { copyText } from '../lib/utils';
import Modal from './Modal';
import Avatar from './Avatar';
import { Camera, Copy } from './Icons';

export default function EditProfileModal({ onClose }: { onClose: () => void }) {
  const { me, updateProfile, setToast } = useApp();
  const [name, setName] = useState(me?.display_name || '');
  const [about, setAbout] = useState(me?.about || me?.bio || '');
  const [busy, setBusy] = useState(false);

  const uploadAvatar = async (file: File) => {
    if (!me) return;
    setBusy(true);
    const path = `${me.id}/avatar-${Date.now()}.jpg`;
    const { error } = await supabase.storage.from('avatars').upload(path, file, { upsert: true });
    if (error) { setToast('Upload failed'); setBusy(false); return; }
    const { data } = supabase.storage.from('avatars').getPublicUrl(path);
    await updateProfile({ avatar_url: data.publicUrl });
    setBusy(false);
  };

  return (
    <Modal
      title="Edit profile"
      onClose={onClose}
      footer={
        <>
          <button className="z-btn" onClick={onClose}>Cancel</button>
          <button
            className="z-btn primary"
            disabled={busy || !name.trim()}
            onClick={async () => {
              setBusy(true);
              await updateProfile({ display_name: name.trim(), about: about.trim(), bio: about.trim() });
              setBusy(false);
              onClose();
            }}
          >
            Save
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, marginBottom: 18 }}>
        <div style={{ position: 'relative' }}>
          <Avatar profile={me} size="xl" />
          <label
            style={{
              position: 'absolute', right: -2, bottom: -2, width: 34, height: 34,
              borderRadius: '50%', background: 'var(--z-accent)', color: '#04211d',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', border: '3px solid #fff',
            }}
          >
            <Camera size={16} />
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadAvatar(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>
        <button
          className="z-btn"
          style={{ fontSize: 13, padding: '7px 14px', display: 'inline-flex', gap: 7, alignItems: 'center' }}
          onClick={() => {
            copyText(me?.zangi_number || '').then((ok) => setToast(ok ? 'Hydro number copied' : 'Could not copy — select it manually'));
          }}
        >
          <Copy size={14} />
          {me?.zangi_number.replace(/(\d{2})(\d{4})(\d{4})/, '$1-$2-$3')}
        </button>
        <div style={{ fontSize: 12, color: 'var(--z-muted)' }}>
          Your private number — share it only with people you trust.
        </div>
      </div>

      <div className="z-field">
        <label>Display name</label>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
      </div>
      <div className="z-field">
        <label>About</label>
        <textarea
          value={about}
          onChange={(e) => setAbout(e.target.value)}
          placeholder="Hey there! I am using Hydro."
          maxLength={140}
        />
      </div>
      <div className="z-field">
        <label>Username</label>
        <input value={me?.username || ''} disabled style={{ opacity: 0.6, background: 'var(--z-input)' }} />
      </div>
    </Modal>
  );
}
