import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, ChevronUp, Plus, Search, UserPlus, X } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Avatar } from './Avatar';
import { GENDERS } from '../lib/genders';

interface SimilarMatch {
  id: string;
  displayName: string;
  nickname: string;
  categoryName: string;
  avatarSeed: string;
  hasAvatar: boolean;
  ratingCount: number;
}

export function QuickAddModal() {
  const { quickAddOpen, setQuickAddOpen, categories, effectiveMotion, toast } = useApp();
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
      window.setTimeout(() => inputRef.current?.focus(), 60);
    } else {
      setDisplayName('');
      setNickname('');
      setGender('unspecified');
      setCategoryId('');
      setDescription('');
      setTagsRaw('');
      setShowOptional(false);
      setMatches([]);
      setError(null);
    }
  }, [quickAddOpen]);

  // Live similarity lookup as member types
  useEffect(() => {
    const q = displayName.trim();
    if (!quickAddOpen || q.length < 2) {
      setMatches([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiFetch<{ matches: SimilarMatch[] }>(
          `/api/profiles/similar?q=${encodeURIComponent(q)}`,
        );
        setMatches(res.matches || []);
      } catch {
        setMatches([]);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [displayName, quickAddOpen]);

  useEffect(() => {
    if (!quickAddOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQuickAddOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [quickAddOpen, setQuickAddOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
        .map((t) => t.trim())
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
      toast(`Created ${res.profile.displayName} — ready to rate!`, 'success');
      // Immediately open the rating editor on the new profile!
      navigate(`/profiles/${res.profile.id}?rate=1`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {quickAddOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-add-title"
        >
          <motion.div
            initial={effectiveMotion === 'reduced' ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setQuickAddOpen(false)}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />

          <motion.div
            initial={effectiveMotion === 'reduced' ? false : { opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="facet-glass relative z-10 w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[92dvh] overflow-y-auto safe-pb"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--facet-accent)]/15 text-[var(--facet-accent)]">
                  <UserPlus className="h-5 w-5" />
                </div>
                <div>
                  <h2 id="quick-add-title" className="font-display text-lg font-bold">
                    Quick Add Profile
                  </h2>
                  <p className="text-xs text-[var(--facet-text-muted)]">
                    Type a name and press Enter to start rating immediately. Never creates a login.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickAddOpen(false)}
                aria-label="Close quick add"
                className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-[var(--facet-surface-elevated)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="quick-add-name" className="block text-xs font-semibold">
                  Name or Nickname <span className="text-[var(--facet-accent)]">*</span>
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--facet-text-muted)]" />
                  <input
                    ref={inputRef}
                    id="quick-add-name"
                    type="text"
                    required
                    maxLength={80}
                    placeholder="e.g. Julian Reyes"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="h-12 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)]/80 pl-10 pr-4 text-base text-[var(--facet-text)] placeholder:text-[var(--facet-text-muted)]/60 focus:border-[var(--facet-accent)]"
                  />
                </div>
              </div>

              {/* Live similar matches */}
              {matches.length > 0 && (
                <div className="rounded-2xl border border-[var(--facet-secondary)]/30 bg-[var(--facet-secondary)]/8 p-3 space-y-2">
                  <p className="text-xs font-medium text-[var(--facet-secondary)]">
                    Similar profiles already exist — open one or continue to create a distinct person:
                  </p>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {matches.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setQuickAddOpen(false);
                          navigate(`/profiles/${m.id}`);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl bg-[var(--facet-surface)]/90 px-2.5 py-2 text-left hover:border-[var(--facet-accent)] border border-[var(--facet-border)] transition-colors"
                      >
                        <Avatar seed={m.avatarSeed} name={m.displayName} size="xs" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold">{m.displayName}</div>
                          <div className="truncate text-[11px] text-[var(--facet-text-muted)]">
                            {m.categoryName || 'Uncategorized'} · {m.ratingCount} ratings
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-[var(--facet-accent)]">Open</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="qa-gender" className="block text-xs font-semibold">Gender</label>
                <select
                  id="qa-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-surface)] px-3 text-sm"
                >
                  {GENDERS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>

              {/* Optional details accordion */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowOptional((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--facet-text-muted)] hover:text-[var(--facet-text)]"
                >
                  {showOptional ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  Optional details (nickname, category, tags, notes)
                </button>

                {showOptional && (
                  <div className="mt-3 space-y-3 rounded-2xl bg-[var(--facet-bg)]/45 p-3.5 border border-[var(--facet-border)]">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="qa-nick" className="block text-xs font-medium text-[var(--facet-text-muted)]">
                          Nickname
                        </label>
                        <input
                          id="qa-nick"
                          type="text"
                          maxLength={60}
                          value={nickname}
                          onChange={(e) => setNickname(e.target.value)}
                          placeholder="Optional"
                          className="h-10 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-surface)] px-3 text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="qa-cat" className="block text-xs font-medium text-[var(--facet-text-muted)]">
                          Category
                        </label>
                        <select
                          id="qa-cat"
                          value={categoryId}
                          onChange={(e) => setCategoryId(e.target.value)}
                          className="h-10 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-surface)] px-3 text-sm"
                        >
                          <option value="">None</option>
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="qa-tags" className="block text-xs font-medium text-[var(--facet-text-muted)]">
                        Tags (comma-separated)
                      </label>
                      <input
                        id="qa-tags"
                        type="text"
                        value={tagsRaw}
                        onChange={(e) => setTagsRaw(e.target.value)}
                        placeholder="coffee, reliable, roadtrip"
                        className="h-10 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-surface)] px-3 text-sm"
                      />
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="qa-desc" className="block text-xs font-medium text-[var(--facet-text-muted)]">
                        Short Bio / Context
                      </label>
                      <textarea
                        id="qa-desc"
                        rows={2}
                        maxLength={1000}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="How the group knows them..."
                        className="w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-surface)] p-2.5 text-sm"
                      />
                    </div>
                  </div>
                )}
              </div>

              {error && <p className="text-xs text-red-400">{error}</p>}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setQuickAddOpen(false)}
                  className="facet-btn-secondary rounded-xl px-4 py-2.5 text-sm min-h-[44px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !displayName.trim()}
                  className="facet-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm min-h-[44px] disabled:opacity-45"
                >
                  <Plus className="h-4 w-4" />
                  {submitting
                    ? 'Creating...'
                    : matches.length > 0
                      ? 'Create New Person & Rate'
                      : 'Create & Rate Now'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
