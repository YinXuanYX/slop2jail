import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronUp, Plus, Search } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { useApp } from '../context/AppContext';
import { GENDERS } from '../lib/genders';
import { Avatar } from './Avatar';
import { GenderIcon } from './GenderIcon';
import { Dialog } from './ui/Dialog';
import { StatusBanner } from './ui/StatusBanner';

interface SimilarMatch {
  gender?: string;
  id: string;
  displayName: string;
  nickname: string;
  categoryName: string;
  avatarSeed: string;
  hasAvatar: boolean;
  ratingCount: number;
}

export function QuickAddModal() {
  const { quickAddOpen, setQuickAddOpen, categories, toast } = useApp();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState('');
  const [nickname, setNickname] = useState('');
  const [gender, setGender] = useState('unspecified');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [showOptional, setShowOptional] = useState(false);
  const [matches, setMatches] = useState<SimilarMatch[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (quickAddOpen) {
      setError(null);
      return;
    }
    setDisplayName('');
    setNickname('');
    setGender('unspecified');
    setCategoryId('');
    setDescription('');
    setTagsRaw('');
    setShowOptional(false);
    setMatches([]);
    setError(null);
  }, [quickAddOpen]);

  useEffect(() => {
    const q = displayName.trim();
    if (!quickAddOpen || q.length < 2) {
      setMatches([]);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiFetch<{ matches: SimilarMatch[] }>(
          `/api/profiles/similar?q=${encodeURIComponent(q)}`,
          { signal: controller.signal },
        );
        if (!controller.signal.aborted) {
          setMatches(res.matches || []);
        }
      } catch {
        if (!controller.signal.aborted) {
          setMatches([]);
        }
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [displayName, quickAddOpen]);

  const handleClose = () => {
    setQuickAddOpen(false);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = displayName.trim();
    if (!name) {
      setError('Enter a name or nickname to create a profile.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const tags = tagsRaw
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean);
      const res = await apiFetch<{ profile: { id: string; displayName: string } }>('/api/profiles', {
        method: 'POST',
        body: JSON.stringify({
          displayName: name,
          nickname: nickname.trim(),
          gender,
          categoryId: categoryId || '',
          description: description.trim(),
          tags,
        }),
      });
      setQuickAddOpen(false);
      toast(`Created ${res.profile.displayName}. Ready to rate.`, 'success');
      navigate(`/profiles/${res.profile.id}?rate=1`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={quickAddOpen}
      onClose={handleClose}
      size="md"
      dismissible={!submitting}
      title="Quick Add Profile"
      description="Type a name and press Enter to rate immediately. Never creates a login."
      initialFocusRef={inputRef}
      footer={(
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={handleClose}
            className="app-btn-secondary min-h-10 px-4 text-[15px]"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="quick-add-form"
            disabled={submitting || !displayName.trim()}
            className="app-btn-primary inline-flex min-h-10 items-center gap-2 px-4 text-[15px]"
          >
            <Plus aria-hidden="true" className="size-4" />
            {submitting
              ? 'Creating...'
              : matches.length > 0
                ? 'Create New Person & Rate'
                : 'Create & Rate Now'}
          </button>
        </div>
      )}
    >
      <form id="quick-add-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="quick-add-name" className="block text-sm font-semibold">
            Name or Nickname <span className="text-[var(--app-accent-fg)]">*</span>
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[var(--facet-text-muted)]"
            />
            <input
              ref={inputRef}
              id="quick-add-name"
              type="text"
              required
              maxLength={80}
              placeholder="e.g. Julian Reyes"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              className="app-input h-11 w-full pr-4 pl-10 text-[15px] placeholder:text-[var(--facet-text-muted)]"
            />
          </div>
        </div>

        {matches.length > 0 && (
          <div className="overflow-hidden rounded-xl border border-[var(--app-status-info-border)] bg-[var(--facet-bg)]">
            <div className="border-b border-[var(--app-status-info-border)] bg-[var(--app-status-info-bg)] px-3 py-2 text-sm font-medium text-[var(--app-status-info-fg)]">
              Similar profiles already exist. Open one or continue to create a new person.
            </div>
            <div className="max-h-40 divide-y divide-[var(--app-edge)] overflow-y-auto">
              {matches.map((match) => (
                <button
                  key={match.id}
                  type="button"
                  onClick={() => {
                    setQuickAddOpen(false);
                    navigate(`/profiles/${match.id}`);
                  }}
                  className="group flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-[var(--facet-surface-elevated)] focus-visible:bg-[var(--facet-surface-elevated)] focus-visible:ring-2 focus-visible:ring-[var(--app-accent-fg)] focus-visible:outline-none focus-visible:ring-inset"
                >
                  <Avatar decorative seed={match.avatarSeed} name={match.displayName} size="xs" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold text-[var(--facet-text)] transition-colors group-hover:text-[var(--app-accent-fg)]">
                      {match.displayName}{' '}<GenderIcon gender={match.gender} />
                    </div>
                    <div className="truncate text-sm text-[var(--facet-text-muted)]">
                      {match.categoryName || 'Uncategorized'} ·{' '}
                      <span className="font-mono-score">
                        {match.ratingCount} {match.ratingCount === 1 ? 'rating' : 'ratings'}
                      </span>
                    </div>
                  </div>
                  <span className="font-mono-score shrink-0 text-sm font-semibold text-[var(--app-accent-fg)]">
                    Open
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="qa-gender" className="block text-sm font-semibold">
            Gender
          </label>
          <select
            id="qa-gender"
            value={gender}
            onChange={(event) => setGender(event.target.value)}
            className="app-input h-11 w-full px-3 text-[15px]"
          >
            {GENDERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="border-t border-[var(--app-edge)] pt-3">
          <button
            type="button"
            aria-expanded={showOptional}
            aria-controls="quick-add-optional"
            onClick={() => setShowOptional((open) => !open)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded text-sm font-semibold text-[var(--facet-text-muted)] transition-colors hover:text-[var(--facet-text)] focus-visible:outline-[var(--app-accent-fg)]"
          >
            {showOptional ? (
              <ChevronUp aria-hidden="true" className="size-4" />
            ) : (
              <ChevronDown aria-hidden="true" className="size-4" />
            )}
            Optional details (nickname, category, tags, notes)
          </button>

          {showOptional && (
            <div id="quick-add-optional" className="mt-3.5 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="qa-nick" className="block text-sm font-medium text-[var(--facet-text-muted)]">
                    Nickname
                  </label>
                  <input
                    id="qa-nick"
                    type="text"
                    maxLength={60}
                    value={nickname}
                    onChange={(event) => setNickname(event.target.value)}
                    placeholder="Optional"
                    className="app-input h-11 w-full px-3 text-[15px]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="qa-cat" className="block text-sm font-medium text-[var(--facet-text-muted)]">
                    Category
                  </label>
                  <select
                    id="qa-cat"
                    value={categoryId}
                    onChange={(event) => setCategoryId(event.target.value)}
                    className="app-input h-11 w-full px-3 text-[15px]"
                  >
                    <option value="">None</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="qa-tags" className="block text-sm font-medium text-[var(--facet-text-muted)]">
                  Tags (comma-separated)
                </label>
                <input
                  id="qa-tags"
                  type="text"
                  value={tagsRaw}
                  onChange={(event) => setTagsRaw(event.target.value)}
                  placeholder="coffee, reliable, roadtrip"
                  className="app-input h-11 w-full px-3 text-[15px]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="qa-desc" className="block text-sm font-medium text-[var(--facet-text-muted)]">
                  Short Bio / Context
                </label>
                <textarea
                  id="qa-desc"
                  rows={2}
                  maxLength={1000}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="How the group knows them..."
                  className="app-input w-full p-2.5 text-[15px]"
                />
              </div>
            </div>
          )}
        </div>

        {error && (
          <StatusBanner tone="danger" compact>
            {error}
          </StatusBanner>
        )}
      </form>
    </Dialog>
  );
}
