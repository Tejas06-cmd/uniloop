'use client';

import { useState } from 'react';
import { apiClient, ApiError } from '@/lib/api-client';
import { CAMPUSES } from '@/lib/constants';
import type { Campus, SessionUser } from '@/lib/types';

export function AuthModal({
  close,
  onSignedIn,
  demoAuthEnabled,
  supabaseConfigured,
}: {
  close: () => void;
  onSignedIn: (user: SessionUser, message: string) => void;
  demoAuthEnabled: boolean;
  supabaseConfigured: boolean;
}) {
  const [tab, setTab] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [campus, setCampus] = useState<Campus>('North Campus');
  const [magic, setMagic] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setInfo('');
    setBusy(true);
    try {
      if (tab === 'signin') {
        const res = await apiClient.signIn({
          email,
          password: magic ? undefined : password,
          mode: magic ? 'magic' : 'password',
        });
        if (res.user) {
          onSignedIn(res.user, `Welcome back, ${res.user.name}!`);
        } else if (res.message) {
          setInfo(res.message);
        }
      } else {
        const res = await apiClient.signUp({ email, password, name, campus });
        if (res.user) {
          onSignedIn(res.user, `Welcome to UniLoop, ${res.user.name}!`);
        } else if (res.message) {
          setInfo(res.message);
        }
      }
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : 'Sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleDemo = async (account: 'buyer' | 'seller') => {
    setErr('');
    setInfo('');
    setBusy(true);
    try {
      const res = await apiClient.signInDemo(account);
      onSignedIn(res.user, `Signed in as ${res.user.name} (demo mode).`);
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : 'Demo sign-in unavailable.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="modal" role="dialog" aria-label="Sign in to UniLoop">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2>{tab === 'signin' ? 'Sign in to UniLoop' : 'Create student account'}</h2>
          <button type="button" className="link" onClick={close}>
            Close
          </button>
        </div>

        <div className="tabs">
          <button
            type="button"
            className={tab === 'signin' ? 'on' : ''}
            onClick={() => {
              setTab('signin');
              setErr('');
              setInfo('');
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            className={tab === 'signup' ? 'on' : ''}
            onClick={() => {
              setTab('signup');
              setErr('');
              setInfo('');
            }}
          >
            Sign up
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12 }}>
          {tab === 'signup' && (
            <div className="two">
              <label>
                Full name
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Aarav S."
                />
              </label>
              <label>
                Campus
                <select value={campus} onChange={(e) => setCampus(e.target.value as Campus)}>
                  {CAMPUSES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
          )}

          <label>
            Campus email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@university.edu"
            />
          </label>

          {!(tab === 'signin' && magic) && (
            <label>
              Password
              <input
                type="password"
                required
                minLength={tab === 'signup' ? 8 : 6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={tab === 'signup' ? 'At least 8 characters' : 'Your password'}
              />
            </label>
          )}

          {tab === 'signin' && supabaseConfigured && (
            <label className="row" style={{ gap: 8, cursor: 'pointer', fontSize: 13 }}>
              <input
                type="checkbox"
                checked={magic}
                onChange={(e) => setMagic(e.target.checked)}
                style={{ width: 'auto' }}
              />
              Email me a one-time sign-in link instead
            </label>
          )}

          {err && <span className="err">{err}</span>}
          {info && (
            <span className="badge ok" role="status">
              {info}
            </span>
          )}

          <button type="submit" className="btn" disabled={busy || !supabaseConfigured}>
            {busy
              ? 'Please wait…'
              : tab === 'signin'
                ? magic
                  ? 'Send magic link'
                  : 'Sign in'
                : 'Create account'}
          </button>
        </form>

        {!supabaseConfigured && (
          <p className="mute" style={{ fontSize: 13 }}>
            Supabase Auth keys are not set yet. Use a local demo account below for testing.
          </p>
        )}

        {demoAuthEnabled && (
          <div className="panel" style={{ display: 'grid', gap: 10, padding: 16 }}>
            <span className="badge">Hackathon Local Demo Mode</span>
            <p className="mute" style={{ fontSize: 13 }}>
              Test buying and seller pickup confirmation with signed HttpOnly demo sessions.
              Disabled automatically on public production deployments.
            </p>
            <div className="row">
              <button type="button" className="btn alt" disabled={busy} onClick={() => handleDemo('buyer')}>
                Demo Buyer (Aarav S.)
              </button>
              <button type="button" className="btn alt" disabled={busy} onClick={() => handleDemo('seller')}>
                Demo Seller (Priya M.)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
