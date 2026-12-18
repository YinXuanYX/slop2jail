import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, ShieldAlert, UserPlus } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { useApp } from '../context/AppContext';
import { FacetLogo } from '../components/FacetLogo';

export function InviteAcceptPage() {
  const { token = '' } = useParams();
  const { refreshAuth } = useApp();
  const navigate = useNavigate();

  const [checking, setChecking] = useState(true);
  const [inviteStatus, setInviteStatus] = useState<{ valid: boolean; status: string; role?: string }>({
    valid: false,
    status: 'invalid',
  });
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiFetch<{ valid: boolean; status: string; role?: string }>(
          `/api/invites/${encodeURIComponent(token)}`,
        );
        setInviteStatus(res);
      } catch {
        setInviteStatus({ valid: false, status: 'invalid' });
      } finally {
        setChecking(false);
      }
    })();
  }, [token]);

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/api/invites/${encodeURIComponent(token)}/accept`, {
        method: 'POST',
        body: JSON.stringify({
          username: username.trim(),
          displayName: displayName.trim(),
          password,
        }),
      });
      await refreshAuth();
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not complete registration.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-4 facet-grid-bg">
      <div className="facet-glass w-full max-w-md rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col items-center text-center">
          <FacetLogo size="lg" />
          <p className="mt-2 text-sm text-[var(--facet-text-muted)]">Private Group Invitation</p>
        </div>

        {checking ? (
          <div className="mt-8 text-center text-sm text-[var(--facet-text-muted)]">Validating invitation...</div>
        ) : !inviteStatus.valid ? (
          <div className="mt-6 rounded-2xl bg-red-500/10 border border-red-500/35 p-5 text-center space-y-3">
            <ShieldAlert className="h-8 w-8 text-red-400 mx-auto" />
            <h2 className="font-display text-lg font-bold">Invitation unavailable</h2>
            <p className="text-xs text-[var(--facet-text-muted)]">
              Status: <span className="font-semibold text-red-300 uppercase">{inviteStatus.status}</span>. Single-use
              invitations cannot be reused after expiry, revocation, or registration.
            </p>
            <Link to="/" className="facet-btn-secondary inline-flex rounded-xl px-4 py-2 text-xs font-semibold">
              Back to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleAccept} className="mt-6 space-y-4">
            <div className="flex items-center gap-2 rounded-xl bg-[var(--facet-accent)]/12 border border-[var(--facet-accent)]/30 px-3.5 py-2.5 text-xs text-[var(--facet-accent)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Valid single-use invite ({inviteStatus.role}). Create your account below.</span>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="inv-user" className="block text-xs font-semibold">
                Username
              </label>
              <input
                id="inv-user"
                required
                minLength={3}
                maxLength={32}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="letters, numbers, _, -"
                className="h-11 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)]/80 px-3.5 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="inv-name" className="block text-xs font-semibold">
                Display Name
              </label>
              <input
                id="inv-name"
                required
                maxLength={60}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="How friends see you"
                className="h-11 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)]/80 px-3.5 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="inv-pw" className="block text-xs font-semibold">
                Password (min 8 characters)
              </label>
              <input
                id="inv-pw"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)]/80 px-3.5 text-sm"
              />
            </div>

            {error && <p className="text-xs text-red-400">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="facet-btn-primary w-full inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm min-h-[46px]"
            >
              <UserPlus className="h-4 w-4" />
              {submitting ? 'Creating Account...' : 'Join Group'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
