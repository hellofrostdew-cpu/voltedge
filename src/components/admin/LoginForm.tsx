'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Loader2, ShieldCheck } from 'lucide-react';
import { Banner } from './ui';

export function LoginForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!password) {
      setError('Enter the admin password.');
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;

      if (!response.ok) {
        setError(payload?.error ?? 'Sign-in failed.');
        setBusy(false);
        return;
      }

      router.replace(nextPath);
      router.refresh();
    } catch {
      setError('Network error. Is the dev server running?');
      setBusy(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {error && <Banner tone="error">{error}</Banner>}

      <label className="block space-y-1.5">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
          Admin password
        </span>
        <div className="relative">
          <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoFocus
            autoComplete="current-password"
            placeholder="••••••••••••"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 py-3 pl-10 pr-4 text-sm text-white placeholder-slate-600 focus:border-sky-400 focus:outline-none focus:ring-1 focus:ring-sky-400"
          />
        </div>
      </label>

      <button
        type="submit"
        disabled={busy}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 py-3 text-sm font-extrabold text-slate-950 shadow-electric-glow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
        {busy ? 'Verifying…' : 'Unlock console'}
      </button>

      <p className="text-center text-[11px] leading-relaxed text-slate-500">
        Sessions last 8 hours and are stored in a signed, HTTP-only cookie.
        <br />
        In development the fallback password is <code className="text-slate-300">voltedge-dev</code>{' '}
        unless <code className="text-slate-300">ADMIN_PASSWORD</code> is set.
      </p>
    </form>
  );
}
