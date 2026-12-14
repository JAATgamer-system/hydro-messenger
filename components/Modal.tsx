'use client';
import React, { useEffect } from 'react';
import { X } from './Icons';

interface Props {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}

export default function Modal({ title, onClose, children, footer, wide }: Props) {
  // Esc closes any modal — standard UX expectation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="z-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`z-modal${wide ? ' wide' : ''}`}>
        <div className="z-modal-head">
          <h3>{title}</h3>
          <button className="z-icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button>
        </div>
        <div className="z-modal-body">{children}</div>
        {footer && <div className="z-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}
