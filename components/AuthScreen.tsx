'use client';
import React, { useState } from 'react';
import { useApp } from '../lib/store';
import { Logo, Lock, Shield, Key } from './Icons';
import { generateHydroNumber } from '../lib/utils';

export default function AuthScreen() {
  const { signIn, signUp } = useApp();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [about, setAbout] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null); setOk(null);
    try {
      if (mode === 'signin') {
        const { error } = await signIn(username, password);
        if (error) setError(error);
      } else {
        const { error } = await signUp({ username, displayName, password, about });
        if (error) setError(error);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="z-auth">
      <div className="z-auth-card">
        <div className="z-auth-logo">
          <Logo size={42} />
          <div>
            <h1 className="z-auth-title">Hydro</h1>
            <div style={{ fontSize: 12, color: 'var(--z-muted)', fontWeight: 600, letterSpacing: '0.08em' }}>
              PRIVATE MESSENGER
            </div>
          </div>
        </div>
        <p className="z-auth-sub">
          {mode === 'signin'
            ? 'Sign in with your username — no phone number, no email needed.'
            : 'Create your account with a unique Hydro Private Number. No phone or email required.'}
        </p>

        {error && <div className="z-auth-error">{error}</div>}
        {ok && <div className="z-auth-ok">{ok}</div>}

        <form onSubmit={submit}>
          <div className="z-field">
            <label>Username</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. dark_knight"
              autoCapitalize="none"
              autoComplete="username"
            />
          </div>
          {mode === 'signup' && (
            <>
              <div className="z-field">
                <label>Display name</label>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                />
              </div>
              <div className="z-field">
                <label>About (optional)</label>
                <textarea
                  value={about}
                  onChange={(e) => setAbout(e.target.value)}
                  placeholder="Hey there! I am using Hydro."
                  maxLength={140}
                />
              </div>
            </>
          )}
          <div className="z-field">
            <label>Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            />
          </div>

          <button className="z-btn-primary" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'signin' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="z-auth-alt">
          {mode === 'signin' ? (
            <>New to Hydro? <button onClick={() => { setMode('signup'); setError(null); }}>Create account</button></>
          ) : (
            <>Already have an account? <button onClick={() => { setMode('signin'); setError(null); }}>Sign in</button></>
          )}
        </div>

        <div className="z-privnote">
          <Shield size={16} />
          <div>
            <b>Your Hydro Private Number</b> — like real Hydro, your account is identified by a
            10-digit private number (format XX-XXXX-XXXX). It is generated automatically after
            registration and shared only with people you chat with. Your number stays hidden from
            the public directory.
          </div>
        </div>
      </div>
    </div>
  );
}
