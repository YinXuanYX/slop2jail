import { useState, type FormEvent } from 'react';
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
      title="Take a seat"
      subtitle="Your friends, on cards. Sign in to open the desk."
      footer="Invite only. If you need a way in, ask an admin for a link."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="login-user" className="block text-sm font-semibold text-[var(--facet-text)]">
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
            className="app-input h-12 w-full px-3.5 text-base"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="login-pass" className="block text-sm font-semibold text-[var(--facet-text)]">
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
            className="app-input h-12 w-full px-3.5 text-base"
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
          className="app-btn-primary inline-flex min-h-[52px] w-full items-center justify-center gap-2 px-4 text-lg"
        >
          {loading ? 'Signing in…' : 'Sign In'}
        </button>
      </form>
    </AuthShell>
  );
}
