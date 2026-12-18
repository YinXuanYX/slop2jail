import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ExternalLink, FastForward, RotateCcw, Shuffle, SkipForward, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Avatar } from '../components/Avatar';
import { RatingEditor } from '../components/RatingEditor';
import type { ProfileSummary } from '../types/facet';

interface DrawResp {
  exhausted: boolean;
  remainingCount: number;
  totalEligibleCount: number;
  profile: ProfileSummary | null;
}

export function RandomPage() {
  const { categories, preferences, effectiveMotion } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const [filter, setFilter] = useState<'all' | 'unrated' | 'category' | 'recent'>('unrated');
  const [categoryId, setCategoryId] = useState('');
  const [excludeSeen, setExcludeSeen] = useState(true);
  const [seenIds, setSeenIds] = useState<string[]>([]);

  const [phase, setPhase] = useState<'idle' | 'shuffling' | 'revealed' | 'exhausted'>('idle');
  const [drawn, setDrawn] = useState<ProfileSummary | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [totalEligible, setTotalEligible] = useState<number | null>(null);
  const [blindMode, setBlindMode] = useState(preferences.defaultBlindMode);
  const [draftDirty, setDraftDirty] = useState(false);

  const revealTimerRef = useRef<number | null>(null);

  const guardDirty = () => {
    if (!draftDirty) return true;
    return window.confirm('You have unsaved rating edits on this card. Discard them and draw another person?');
  };

  const skipRevealAnimation = () => {
    if (revealTimerRef.current) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    if (drawn) setPhase('revealed');
  };

  const drawNext = useCallback(
    async (overrideSeen?: string[], bypassGuard = false) => {
      if (!bypassGuard && !guardDirty()) return;
      if (revealTimerRef.current) {
        window.clearTimeout(revealTimerRef.current);
        revealTimerRef.current = null;
      }

      const activeSeen = overrideSeen ?? seenIds;
      setDraftDirty(false);
      setPhase(effectiveMotion === 'reduced' ? 'idle' : 'shuffling');

      try {
        const p = new URLSearchParams({ filter });
        if (filter === 'category' && categoryId) p.set('categoryId', categoryId);
        if (excludeSeen && activeSeen.length > 0) p.set('exclude', activeSeen.join(','));

        const res = await apiFetch<DrawResp>(`/api/random?${p.toString()}`);
        setRemaining(res.remainingCount);
        setTotalEligible(res.totalEligibleCount);

        if (res.exhausted || !res.profile) {
          setDrawn(null);
          setPhase('exhausted');
          return;
        }

        const picked = res.profile;
        setDrawn(picked);
        setBlindMode(preferences.defaultBlindMode);
        if (excludeSeen) {
          setSeenIds((prev) => (prev.includes(picked.id) ? prev : [...prev, picked.id]));
        }

        const animDelay = effectiveMotion === 'reduced' ? 0 : effectiveMotion === 'balanced' ? 420 : 750;
        if (animDelay === 0) {
          setPhase('revealed');
        } else {
          revealTimerRef.current = window.setTimeout(() => {
            setPhase('revealed');
            revealTimerRef.current = null;
          }, animDelay);
        }
      } catch {
        setPhase('idle');
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filter, categoryId, excludeSeen, seenIds, effectiveMotion, preferences.defaultBlindMode, draftDirty],
  );

  // Auto-draw when arriving from "Save & Draw Next"
  useEffect(() => {
    if (searchParams.get('autostart') === '1') {
      setSearchParams({}, { replace: true });
      void drawNext([], true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      if (revealTimerRef.current) window.clearTimeout(revealTimerRef.current);
    };
  }, []);

  const resetPool = () => {
    if (!guardDirty()) return;
    setSeenIds([]);
    setDrawn(null);
    setPhase('idle');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
            <Shuffle className="h-7 w-7 text-[var(--facet-accent)]" />
            Random Pack Draw
          </h1>
          <p className="text-xs sm:text-sm text-[var(--facet-text-muted)]">
            Draw an eligible character card, score all five attributes, and chain straight into the next draw.
          </p>
        </div>
        {remaining !== null && totalEligible !== null && (
          <div className="rounded-xl border border-[var(--facet-border)] bg-[var(--facet-surface)] px-3.5 py-2 text-xs font-mono-score">
            Pool: <span className="text-[var(--facet-accent)] font-bold">{remaining}</span> / {totalEligible}
          </div>
        )}
      </div>

      {/* Filter Controls */}
      <div className="facet-glass rounded-2xl p-4 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['unrated', 'Unrated by Me'],
              ['all', 'All Eligible'],
              ['recent', 'Recently Added'],
              ['category', 'By Category'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => {
                if (!guardDirty()) return;
                setFilter(val);
                setSeenIds([]);
                setPhase('idle');
                setDrawn(null);
              }}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold min-h-[40px] border ${
                filter === val
                  ? 'border-[var(--facet-accent)] bg-[var(--facet-accent)] text-[var(--facet-accent-ink)]'
                  : 'border-[var(--facet-border)] text-[var(--facet-text-muted)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {filter === 'category' && (
          <select
            aria-label="Choose category"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setSeenIds([]);
            }}
            className="h-10 rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] px-3 text-xs"
          >
            <option value="">Any Category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        )}

        <label className="ml-auto inline-flex items-center gap-2 text-xs text-[var(--facet-text-muted)] cursor-pointer">
          <input
            type="checkbox"
            checked={excludeSeen}
            onChange={(e) => setExcludeSeen(e.target.checked)}
          />
          Exclude earlier draws ({seenIds.length})
        </label>
      </div>

      {/* Draw Stage */}
      <AnimatePresence mode="wait">
        {phase === 'idle' && (
          <motion.div
            key="idle"
            initial={effectiveMotion === 'reduced' ? false : { opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="facet-glass facet-grid-bg rounded-3xl p-10 sm:p-14 flex flex-col items-center text-center space-y-5"
          >
            <div className="relative h-44 w-32 flex items-center justify-center">
              <div className="absolute inset-0 -rotate-6 rounded-2xl border border-[var(--facet-secondary)]/30 bg-[var(--facet-surface-elevated)]" />
              <div className="absolute inset-0 rotate-6 rounded-2xl border border-[var(--facet-accent)]/30 bg-[var(--facet-surface-elevated)]" />
              <div className="relative flex h-full w-full flex-col items-center justify-center rounded-2xl border-2 border-[var(--facet-accent)]/60 bg-[var(--facet-surface)] shadow-2xl">
                <Sparkles className="h-9 w-9 text-[var(--facet-accent)]" />
                <span className="mt-2 font-display text-xs tracking-[0.2em] uppercase text-[var(--facet-text-muted)]">
                  FACET PACK
                </span>
              </div>
            </div>
            <div className="space-y-1 max-w-md">
              <h2 className="font-display text-xl font-bold">Ready to Draw</h2>
              <p className="text-sm text-[var(--facet-text-muted)]">
                Self-linked profiles are automatically excluded. Open a card and rate immediately.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void drawNext()}
              className="facet-btn-primary inline-flex items-center gap-2 rounded-2xl px-7 py-3.5 text-base min-h-[50px]"
            >
              <Shuffle className="h-5 w-5" />
              Draw a Card
            </button>
          </motion.div>
        )}

        {phase === 'shuffling' && (
          <motion.div
            key="shuffling"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="facet-glass facet-grid-bg rounded-3xl p-12 flex flex-col items-center justify-center space-y-6 min-h-[340px]"
          >
            <div className="relative h-48 w-36 flex items-center justify-center">
              {[-1, 0, 1].map((offset) => (
                <motion.div
                  key={offset}
                  animate={{
                    x: [offset * 38, -offset * 22, 0],
                    rotate: [offset * 14, -offset * 8, 0],
                    scale: [0.92, 1.03, 1],
                  }}
                  transition={{ duration: 0.65, ease: 'easeInOut' }}
                  className="absolute inset-0 rounded-2xl border-2 border-[var(--facet-accent)]/65 bg-gradient-to-br from-[var(--facet-surface-elevated)] to-[var(--facet-bg)] flex items-center justify-center shadow-2xl"
                >
                  <Sparkles className="h-8 w-8 text-[var(--facet-accent)]" />
                </motion.div>
              ))}
            </div>
            <button
              type="button"
              onClick={skipRevealAnimation}
              className="facet-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
            >
              <FastForward className="h-3.5 w-3.5" /> Skip Reveal
            </button>
          </motion.div>
        )}

        {phase === 'exhausted' && (
          <motion.div
            key="exhausted"
            initial={effectiveMotion === 'reduced' ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="facet-glass rounded-3xl p-10 text-center space-y-4"
          >
            <h2 className="font-display text-xl font-bold">Pool Exhausted</h2>
            <p className="text-sm text-[var(--facet-text-muted)] max-w-md mx-auto">
              You've gone through every eligible card matching this filter in the current session.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={resetPool}
                className="facet-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm min-h-[44px]"
              >
                <RotateCcw className="h-4 w-4" />
                Reset Session Pool
              </button>
              {filter !== 'all' && (
                <button
                  type="button"
                  onClick={() => {
                    setFilter('all');
                    setSeenIds([]);
                    setPhase('idle');
                  }}
                  className="facet-btn-secondary rounded-xl px-4 py-2.5 text-sm min-h-[44px]"
                >
                  Switch to All Eligible
                </button>
              )}
            </div>
          </motion.div>
        )}

        {phase === 'revealed' && drawn && (
          <motion.div
            key={drawn.id}
            initial={effectiveMotion === 'reduced' ? false : { opacity: 0, rotateY: 75, scale: 0.92 }}
            animate={{ opacity: 1, rotateY: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 220, damping: 22 }}
            style={{ transformPerspective: 1000 }}
            className="space-y-5"
          >
            {/* Revealed Collectible Card Header */}
            <div className="facet-glass rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center gap-4 border-[var(--facet-accent)]/40">
              <Avatar
                seed={drawn.avatarSeed}
                name={drawn.displayName}
                avatarUrl={drawn.avatarUrl}
                hasAvatar={drawn.hasAvatar}
                size="lg"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-2xl font-bold">{drawn.displayName}</h2>
                  {drawn.nickname && (
                    <span className="text-sm text-[var(--facet-text-muted)]">"{drawn.nickname}"</span>
                  )}
                  {drawn.categoryName && (
                    <span className="rounded-full bg-[var(--facet-surface-elevated)] px-2.5 py-0.5 text-xs">
                      {drawn.categoryName}
                    </span>
                  )}
                </div>
                {drawn.description && (
                  <p className="text-xs sm:text-sm text-[var(--facet-text-muted)]">{drawn.description}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link
                  to={`/profiles/${drawn.id}`}
                  className="facet-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold min-h-[42px]"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open Profile
                </Link>
                <button
                  type="button"
                  onClick={() => void drawNext()}
                  className="facet-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold min-h-[42px]"
                >
                  <SkipForward className="h-3.5 w-3.5" /> Skip / Draw Again
                </button>
              </div>
            </div>

            {/* Inline Rapid Rating Editor with Save & Draw Next */}
            <RatingEditor
              profileId={drawn.id}
              profileName={drawn.displayName}
              initialRating={drawn.myRating ?? null}
              groupStats={drawn.stats}
              blindMode={blindMode}
              onToggleBlindMode={setBlindMode}
              onDirtyChange={setDraftDirty}
              onSaveAndDrawNext={() => void drawNext(undefined, true)}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
