import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarClock, CheckCircle2, RefreshCw, ShieldAlert, UserPlus } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { useApp } from '../context/AppContext';
import { AuthShell } from '../components/auth/AuthShell';
import { StatusBanner } from '../components/ui/StatusBanner';

type InviteRole = 'admin' | 'member';
type InviteUnavailableReason = 'invalid' | 'expired' | 'used' | 'revoked';

type InviteLoadState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'unavailable'; reason: InviteUnavailableReason; expiresAt?: string }
  | { kind: 'valid'; role: InviteRole; expiresAt?: string };

interface InspectInviteResponse {
  valid: boolean;
  status: string;
  role?: string;
  expiresAt?: string;
}

const UNAVAILABLE_COPY: Record<
  InviteUnavailableReason,
  { badge: string; tone: 'danger' | 'warning'; title: string; detail: string }
> = {
  invalid: {
    badge: 'Invalid link',
    tone: 'danger',
    title: 'Invitation not found',
    detail: 'This link does not match an active invitation. Check the URL or ask an admin for a fresh invite link.',
  },
  expired: {
    badge: 'Expired',
    tone: 'warning',
    title: 'Invitation expired',
    detail: 'This single-use link passed its expiry time and can no longer be redeemed. Ask an admin for a new invite.',
  },
  used: {
    badge: 'Already used',
    tone: 'warning',
    title: 'Invitation already redeemed',
    detail: 'This single-use invitation has already been claimed. Sign in with your account or request a new invite.',
  },
  revoked: {
    badge: 'Revoked',
    tone: 'danger',
    title: 'Invitation revoked',
    detail: 'An admin revoked this invitation before it was redeemed. Ask an admin for a new link if you still need access.',
  },
};

function parseUnavailableReason(status: unknown): InviteUnavailableReason {
  if (status === 'expired' || status === 'used' || status === 'revoked') {
    return status;
  }
  return 'invalid';
}

function formatExpiry(iso?: string): string | null {
  if (!iso) return null;
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return null;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(timestamp));
}

export function InviteAcceptPage() {
  const { token = '' } = useParams();
  const { refreshAuth, effectiveMotion } = useApp();
  const navigate = useNavigate();

  const [retryTick, setRetryTick] = useState(0);
  const [loadState, setLoadState] = useState<InviteLoadState>({ kind: 'loading' });
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const trimmedToken = token.trim();
    if (!trimmedToken) {
      setLoadState({ kind: 'unavailable', reason: 'invalid' });
      return;
    }

    const controller = new AbortController();
    setLoadState({ kind: 'loading' });
    setError(null);

    (async () => {
      try {
        const res = await apiFetch<InspectInviteResponse>(
          `/api/invites/${encodeURIComponent(trimmedToken)}`,
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;

        if (res.valid && res.status === 'valid') {
          setLoadState({
            kind: 'valid',
            role: res.role === 'admin' ? 'admin' : 'member',
            expiresAt: res.expiresAt,
          });
          return;
        }

        setLoadState({
          kind: 'unavailable',
          reason: parseUnavailableReason(res.status),
          expiresAt: res.expiresAt,
        });
      } catch (err) {
        if (controller.signal.aborted) return;

        if (err instanceof ApiError) {
          if (err.status === 404 || err.status === 400) {
            setLoadState({
              kind: 'unavailable',
              reason: parseUnavailableReason(err.data?.status),
            });
            return;
          }
          setLoadState({
            kind: 'error',
            message: err.isOffline
              ? 'Unable to reach the server to verify this invitation. Check your connection and retry.'
              : err.message || 'Could not verify this invitation right now.',
          });
          return;
        }

        setLoadState({
          kind: 'error',
          message: 'Could not verify this invitation right now. Please try again.',
        });
      }
    })();

    return () => controller.abort();
  }, [token, retryTick]);

  const handleRetry = () => {
    setRetryTick((tick) => tick + 1);
  };

  const handleAccept = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/api/invites/${encodeURIComponent(token.trim())}/accept`, {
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

  const reducedMotion = effectiveMotion === 'reduced';
  const heading =
    loadState.kind === 'valid'
      ? 'Accept invitation'
      : loadState.kind === 'unavailable'
        ? UNAVAILABLE_COPY[loadState.reason].title
        : loadState.kind === 'error'
          ? 'Connection issue'
          : 'Checking invitation';

  const subtitle =
    loadState.kind === 'valid'
      ? 'Create your member credentials to join this private studio.'
      : loadState.kind === 'loading'
        ? 'Verifying your single-use invitation link.'
        : 'Private group invitation.';

  return (
    <AuthShell
      title={heading}
      subtitle={subtitle}
      footer={(
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>Single-use invitation. Already have an account?</span>
          <Link
            to="/"
            className="font-semibold text-[var(--app-accent-fg)] underline-offset-4 hover:underline focus-visible:outline-[var(--app-accent-fg)]"
          >
            Sign in
          </Link>
        </div>
      )}
    >
      {loadState.kind === 'loading' && (
        <div
          aria-busy="true"
          aria-label="Validating invitation"
          className={`space-y-4 ${reducedMotion ? '' : 'animate-pulse'}`}
        >
          <div className="h-14 rounded-xl border border-[var(--app-edge)] bg-[var(--facet-surface-elevated)]/60" />
          <div className="space-y-2">
            <div className="h-3 w-20 rounded bg-[var(--facet-surface-elevated)]" />
            <div className="h-11 rounded-[10px] bg-[var(--facet-surface-elevated)]/70" />
          </div>
          <div className="space-y-2">
            <div className="h-3 w-24 rounded bg-[var(--facet-surface-elevated)]" />
            <div className="h-11 rounded-[10px] bg-[var(--facet-surface-elevated)]/70" />
          </div>
          <div className="h-11 rounded-[10px] bg-[var(--facet-surface-elevated)]" />
        </div>
      )}

      {loadState.kind === 'error' && (
        <div className="space-y-4">
          <StatusBanner
            tone="danger"
            title="Could not verify invitation"
            action={(
              <button
                type="button"
                onClick={handleRetry}
                className="app-btn-secondary inline-flex min-h-9 shrink-0 items-center gap-1.5 px-3 text-sm"
              >
                <RefreshCw aria-hidden="true" className="size-3.5" />
                Retry
              </button>
            )}
          >
            {loadState.message}
          </StatusBanner>

          <Link
            to="/"
            className="app-btn-secondary inline-flex min-h-10 items-center gap-2 px-3.5 text-sm"
          >
            <ArrowLeft aria-hidden="true" className="size-3.5" />
            Back to Sign In
          </Link>
        </div>
      )}

      {loadState.kind === 'unavailable' && (() => {
        const copy = UNAVAILABLE_COPY[loadState.reason];
        const formattedExpiry = formatExpiry(loadState.expiresAt);
        return (
          <div className="space-y-4">
            <div className="app-panel-subtle space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <ShieldAlert aria-hidden="true" className="size-4 shrink-0 text-[var(--app-status-danger-fg)]" />
                <span
                  data-tone={copy.tone}
                  className="app-status-colors font-mono-score inline-flex items-center rounded-md border px-2 py-0.5 text-sm font-semibold uppercase"
                >
                  {copy.badge}
                </span>
                {loadState.reason === 'expired' && formattedExpiry && (
                  <span className="font-mono-score text-sm text-[var(--facet-text-muted)]">
                    Ended {formattedExpiry}
                  </span>
                )}
              </div>
              <p className="text-[15px] leading-relaxed text-[var(--facet-text-muted)]">
                {copy.detail}
              </p>
            </div>

            <Link
              to="/"
              className="app-btn-secondary inline-flex min-h-10 items-center gap-2 px-4 text-sm"
            >
              <ArrowLeft aria-hidden="true" className="size-3.5" />
              Back to Sign In
            </Link>
          </div>
        );
      })()}

      {loadState.kind === 'valid' && (() => {
        const formattedExpiry = formatExpiry(loadState.expiresAt);
        return (
          <form onSubmit={handleAccept} className="space-y-4">
            <div className="app-panel-subtle flex flex-col gap-2 px-3.5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--facet-text)]">
                  <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-[var(--app-accent-fg)]" />
                  Valid single-use invite
                </span>
                <span
                  data-tone={loadState.role === 'admin' ? 'info' : 'success'}
                  className="app-status-colors font-mono-score rounded-md border px-2 py-0.5 text-sm font-semibold uppercase"
                >
                  Role: {loadState.role}
                </span>
              </div>
              {formattedExpiry && (
                <div className="font-mono-score flex items-center gap-1.5 text-sm text-[var(--facet-text-muted)]">
                  <CalendarClock aria-hidden="true" className="size-3.5 shrink-0" />
                  <span>Expires {formattedExpiry}</span>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="inv-user" className="block text-sm font-semibold text-[var(--facet-text)]">
                Username
              </label>
              <input
                id="inv-user"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                minLength={3}
                maxLength={32}
                aria-describedby="inv-user-hint"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                className="app-input h-11 w-full px-3.5 text-[15px]"
              />
              <p id="inv-user-hint" className="text-sm leading-relaxed text-[var(--facet-text-muted)]">
                3–32 characters using letters, numbers, underscores (_), hyphens (-), and periods (.). Must start and end with a letter or number.
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="inv-name" className="block text-sm font-semibold text-[var(--facet-text)]">
                Display Name
              </label>
              <input
                id="inv-name"
                name="displayName"
                type="text"
                autoComplete="name"
                required
                maxLength={60}
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="How friends see you"
                className="app-input h-11 w-full px-3.5 text-[15px]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="inv-pw" className="block text-sm font-semibold text-[var(--facet-text)]">
                Password
              </label>
              <input
                id="inv-pw"
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                aria-describedby="inv-pw-hint"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="app-input h-11 w-full px-3.5 text-[15px]"
              />
              <p id="inv-pw-hint" className="text-sm text-[var(--facet-text-muted)]">
                At least 8 characters.
              </p>
            </div>

            {error && (
              <StatusBanner tone="danger" compact>
                {error}
              </StatusBanner>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="app-btn-primary inline-flex min-h-[52px] w-full items-center justify-center gap-2 px-4 text-[15px]"
            >
              <UserPlus aria-hidden="true" className="size-4 shrink-0" />
              {submitting ? 'Creating Account...' : 'Join Group'}
            </button>
          </form>
        );
      })()}
    </AuthShell>
  );
}
