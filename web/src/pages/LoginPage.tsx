import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Lock, LogIn } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { useApp } from '../context/AppContext';
import { FacetLogo } from '../components/FacetLogo';

export function LoginPage() {
  const { refreshAuth, effectiveMotion } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password }),
      });
      await refreshAuth();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-4 facet-grid-bg relative overflow-hidden">
      <div
        className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 h-[380px] w-[620px] rounded-full opacity-20 blur-3xl"
        style={{ background: 'radial-gradient(circle, var(--facet-accent), transparent 65%)' }}
      />

      <motion.div
        initial={effectiveMotion === 'reduced' ? false : { opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="facet-glass relative z-10 w-full max-w-md rounded-3xl p-6 sm:p-8"
      >
        <div className="flex flex-col items-center text-center">
          <FacetLogo size="lg" />
          <p className="mt-3 text-sm text-[var(--facet-text-muted)]">
            Private, invite-only five-attribute character collection.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-7 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-user" className="block text-xs font-semibold">
              Username
            </label>
            <input
              id="login-user"
              type="text"
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="h-12 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)]/80 px-4 text-sm text-[var(--facet-text)] focus:border-[var(--facet-accent)]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="login-pass" className="block text-xs font-semibold">
              Password
            </label>
            <input
              id="login-pass"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-12 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)]/80 px-4 text-sm text-[var(--facet-text)] focus:border-[var(--facet-accent)]"
            />
          </div>

          {error && (
            <div role="alert" className="rounded-xl bg-red-500/12 border border-red-500/35 px-3.5 py-2.5 text-xs text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="facet-btn-primary w-full inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm min-h-[48px] disabled:opacity-50"
          >
            <LogIn className="h-4 w-4" />
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-[var(--facet-text-muted)]">
          <Lock className="h-3.5 w-3.5" />
          <span>Public sign-ups are closed. Ask an admin for a single-use invite link.</span>
        </div>
      </motion.div>
    </div>
  );
}
