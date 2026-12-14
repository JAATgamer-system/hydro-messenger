'use client';
import React from 'react';
import { Profile } from '../lib/types';
import { initials, avatarColor } from '../lib/utils';

interface Props {
  profile?: Profile | null;
  name?: string;
  url?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  online?: boolean;
  onClick?: () => void;
  style?: React.CSSProperties;
}

export default function Avatar({ profile, name, url, size = 'md', online, onClick, style }: Props) {
  const display = name ?? profile?.display_name ?? 'Hydro User';
  const src = url !== undefined ? url : profile?.avatar_url;
  const cls = `z-avatar${size !== 'md' ? ` ${size}` : ''}`;
  const inner = (
    <>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={display}
          style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }}
        />
      ) : (
        <span style={{ position: 'relative', zIndex: 1 }}>{initials(display)}</span>
      )}
      {online !== undefined && online && <i className="z-online" />}
    </>
  );

  const bg = src ? '#e2e8f0' : avatarColor(display);

  if (onClick) {
    return (
      <button className={cls} style={{ background: bg, border: 'none', cursor: 'pointer', ...style }} onClick={onClick}>
        {inner}
      </button>
    );
  }
  return (
    <div className={cls} style={{ background: bg, ...style }}>
      {inner}
    </div>
  );
}
