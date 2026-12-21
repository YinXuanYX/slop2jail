import { useState, type FormEvent } from 'react';
import { Lock, LogIn } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { useApp } from '../context/AppContext';
import { AuthShell } from '../components/auth/AuthShell';
import { StatusBanner } from '../components/ui/StatusBanner';

export function LoginPage() {
  const { refreshAuth } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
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
    <AuthShell
      title="Sign in"
      subtitle="Invite-only five-attribute character collection."
      footer={(
        <div className="flex items-start gap-2">
          <Lock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-[var(--facet-text-muted)]" />
          <span>Public sign-ups are closed. Ask an admin for a single-use invite link.</span>
        </div>
      )}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="login-user" className="block text-xs font-semibold text-[var(--facet-text)]">
            Username
          </label>
          <input
            id="login-user"
            name="username"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            className="app-input h-11 w-full px-3.5 text-sm"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="login-pass" className="block text-xs font-semibold text-[var(--facet-text)]">
            Password
          </label>
          <input
            id="login-pass"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="app-input h-11 w-full px-3.5 text-sm"
          />
        </div>

        {error && (
          <StatusBanner tone="danger" compact>
            {error}
          </StatusBanner>
        )}

        <button
          type="submit"
          disabled={loading}
          className="app-btn-primary inline-flex min-h-[46px] w-full items-center justify-center gap-2 px-4 text-sm"
        >
          <LogIn aria-hidden="true" className="size-4 shrink-0" />
          {loading ? 'Signing in...' : 'Sign In'}
        </button>
      </form>
    </AuthShell>
  );
}
