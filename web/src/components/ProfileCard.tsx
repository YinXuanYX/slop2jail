import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'motion/react';
import { Check, ShieldAlert, Sparkles } from 'lucide-react';
import { Avatar } from './Avatar';
import { RadarChart } from './RadarChart';
import { ATTRIBUTES, formatScore } from '../lib/attributes';
import { genderLabel } from '../lib/genders';
import { useApp } from '../context/AppContext';
import type { ProfileSummary } from '../types/facet';

interface ProfileCardProps {
  profile: ProfileSummary;
  view?: 'grid' | 'list';
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
  onBeforeNavigate?: () => void;
  index?: number;
}

export function ProfileCard({
  profile,
  view = 'grid',
  selectable = false,
  selected = false,
  onToggleSelect,
  onBeforeNavigate,
  index = 0,
}: ProfileCardProps) {
  const { effectiveMotion } = useApp();
  const cardRef = useRef<HTMLDivElement>(null);

  // Pointer-responsive 3D tilt & holographic reflection using MotionValues (zero React re-renders!)
  const rxRaw = useMotionValue(0);
  const ryRaw = useMotionValue(0);
  const gx = useMotionValue(50);
  const gy = useMotionValue(50);
  const sheenOpacity = useMotionValue(0);

  const rotateX = useSpring(rxRaw, { stiffness: 260, damping: 24 });
  const rotateY = useSpring(ryRaw, { stiffness: 260, damping: 24 });
  const sheenBg = useMotionTemplate`radial-gradient(240px circle at ${gx}% ${gy}%, rgba(209,255,101,0.16), rgba(178,154,255,0.10) 45%, transparent 75%)`;

  const enableTilt = effectiveMotion === 'full' && view === 'grid';

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!enableTilt || e.pointerType !== 'mouse' || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    rxRaw.set((0.5 - py) * 9);
    ryRaw.set((px - 0.5) * 9);
    gx.set(px * 100);
    gy.set(py * 100);
    sheenOpacity.set(1);
  };

  const handlePointerLeave = () => {
    rxRaw.set(0);
    ryRaw.set(0);
    sheenOpacity.set(0);
  };

  const isRatedByMe = Boolean(profile.myRating);
  const count = profile.stats?.ratingCount ?? profile.ratingCount ?? 0;

  if (view === 'list') {
    return (
      <motion.div
        initial={effectiveMotion === 'reduced' ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, delay: Math.min(index * 0.025, 0.25) }}
        className={`facet-glass group relative flex items-center gap-3 sm:gap-4 rounded-2xl p-3 sm:p-4 transition-colors ${
          selected ? 'ring-2 ring-[var(--facet-accent)]' : 'hover:border-[var(--facet-accent)]/40'
        }`}
      >
        {selectable && (
          <button
            type="button"
            onClick={() => onToggleSelect?.(profile.id)}
            aria-label={selected ? `Deselect ${profile.displayName}` : `Select ${profile.displayName} for comparison`}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
              selected
                ? 'border-[var(--facet-accent)] bg-[var(--facet-accent)] text-[var(--facet-accent-ink)]'
                : 'border-[var(--facet-border)] bg-[var(--facet-surface-elevated)] text-[var(--facet-text-muted)]'
            }`}
          >
            {selected && <Check className="h-4 w-4 stroke-[2.5]" />}
          </button>
        )}

        <Link
          to={`/profiles/${profile.id}`}
          onClick={onBeforeNavigate}
          className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4"
        >
          <Avatar
            seed={profile.avatarSeed}
            name={profile.displayName}
            avatarUrl={profile.avatarUrl}
            hasAvatar={profile.hasAvatar}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate font-display text-sm sm:text-base font-semibold group-hover:text-[var(--facet-accent)] transition-colors">
                {profile.displayName}
              </span>
              {profile.nickname && (
                <span className="truncate text-xs text-[var(--facet-text-muted)]">"{profile.nickname}"</span>
              )}
              {profile.gender && profile.gender !== 'unspecified' && (
                <span className="rounded-full bg-[var(--facet-surface-elevated)] px-2 py-0.5 text-[11px] text-[var(--facet-text-muted)]">
                  {genderLabel(profile.gender)}
                </span>
              )}
              {profile.categoryName && (
                <span className="rounded-full bg-[var(--facet-surface-elevated)] px-2 py-0.5 text-[11px] text-[var(--facet-text-muted)]">
                  {profile.categoryName}
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--facet-text-muted)]">
              <span className="font-mono-score">
                {count === 0 ? 'Unrated' : `${count} ${count === 1 ? 'rater' : 'raters'}`}
              </span>
              {isRatedByMe && (
                <span className="inline-flex items-center gap-1 text-[var(--facet-accent)]">
                  <Sparkles className="h-3 w-3" /> Rated
                </span>
              )}
              {profile.isSelfLinked && (
                <span className="inline-flex items-center gap-1 text-[var(--facet-secondary)]">
                  <ShieldAlert className="h-3 w-3" /> Linked to you
                </span>
              )}
            </div>
          </div>

          <div className="hidden md:grid grid-cols-5 gap-2 text-center shrink-0">
            {ATTRIBUTES.map((a) => (
              <div key={a.key} className="w-12 rounded-lg bg-[var(--facet-surface-elevated)]/70 py-1">
                <div className="text-[10px] text-[var(--facet-text-muted)]">{a.shortLabel}</div>
                <div className="font-mono-score text-xs font-semibold">
                  {formatScore(profile.stats?.[a.key], 0)}
                </div>
              </div>
            ))}
          </div>
        </Link>
      </motion.div>
    );
  }

  return (
    <motion.div
      ref={cardRef}
      initial={effectiveMotion === 'reduced' ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.035, 0.35) }}
      style={enableTilt ? { rotateX, rotateY, transformPerspective: 900 } : undefined}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`facet-glass group relative flex flex-col overflow-hidden rounded-2xl transition-colors ${
        selected ? 'ring-2 ring-[var(--facet-accent)]' : 'hover:border-[var(--facet-accent)]/45'
      }`}
    >
      {/* Holographic reflection overlay */}
      {enableTilt && (
        <motion.div
          className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-200"
          style={{ background: sheenBg, opacity: sheenOpacity }}
        />
      )}

      {selectable && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleSelect?.(profile.id);
          }}
          aria-label={selected ? `Deselect ${profile.displayName}` : `Select ${profile.displayName}`}
          className={`absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-xl border transition-all ${
            selected
              ? 'border-[var(--facet-accent)] bg-[var(--facet-accent)] text-[var(--facet-accent-ink)]'
              : 'border-[var(--facet-border)] bg-[var(--facet-bg)]/80 text-[var(--facet-text-muted)] hover:border-[var(--facet-accent)]'
          }`}
        >
          {selected ? <Check className="h-4 w-4 stroke-[2.5]" /> : <span className="text-xs font-mono-score">+</span>}
        </button>
      )}

      <Link
        to={`/profiles/${profile.id}`}
        onClick={onBeforeNavigate}
        className="relative z-10 flex flex-1 flex-col p-4"
      >
        <div className="flex items-start gap-3.5 pr-8">
          <Avatar
            seed={profile.avatarSeed}
            name={profile.displayName}
            avatarUrl={profile.avatarUrl}
            hasAvatar={profile.hasAvatar}
            size="md"
          />
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-display text-base font-bold leading-tight group-hover:text-[var(--facet-accent)] transition-colors">
              {profile.displayName}
            </h3>
            {profile.nickname && (
              <p className="truncate text-xs text-[var(--facet-text-muted)] mt-0.5">"{profile.nickname}"</p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {profile.gender && profile.gender !== 'unspecified' && (
                <span className="rounded-full bg-[var(--facet-surface-elevated)] px-2 py-0.5 text-[11px] text-[var(--facet-text-muted)]">
                  {genderLabel(profile.gender)}
                </span>
              )}
              {profile.categoryName && (
                <span className="rounded-full bg-[var(--facet-surface-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--facet-text-muted)]">
                  {profile.categoryName}
                </span>
              )}
              {isRatedByMe ? (
                <span className="rounded-full bg-[var(--facet-accent)]/15 px-2 py-0.5 text-[11px] font-medium text-[var(--facet-accent)]">
                  Rated
                </span>
              ) : profile.isSelfLinked ? (
                <span className="rounded-full bg-[var(--facet-secondary)]/15 px-2 py-0.5 text-[11px] font-medium text-[var(--facet-secondary)]">
                  Your Profile
                </span>
              ) : (
                <span className="rounded-full border border-[var(--facet-border)] px-2 py-0.5 text-[11px] text-[var(--facet-text-muted)]">
                  Unrated by you
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Mini Radar + 5 Attribute Chips */}
        <div className="mt-4 flex items-center gap-3 rounded-xl bg-[var(--facet-bg)]/55 p-2.5 facet-grid-bg border border-[var(--facet-border)]">
          <RadarChart
            compact
            size={84}
            groupScores={count > 0 ? profile.stats : null}
            draftScores={profile.myRating ?? null}
          />
          <div className="grid flex-1 grid-cols-1 gap-1 text-xs">
            {ATTRIBUTES.map((a) => {
              const v = profile.stats?.[a.key];
              return (
                <div key={a.key} className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[var(--facet-text-muted)]">{a.label}</span>
                  <div className="flex items-center gap-1.5">
                    <div className="h-1.5 w-12 overflow-hidden rounded-full bg-[var(--facet-surface-elevated)]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: v !== null && v !== undefined ? `${Math.max(2, v)}%` : '0%',
                          backgroundColor: v !== null && v !== undefined ? '#B29AFF' : 'transparent',
                        }}
                      />
                    </div>
                    <span className="w-7 text-right font-mono-score text-[11px] font-semibold">
                      {formatScore(v, 0)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between text-xs text-[var(--facet-text-muted)]">
          <span className="font-mono-score">
            {count === 0 ? 'No ratings yet' : `${count} ${count === 1 ? 'rating' : 'ratings'}`}
          </span>
          {profile.tags && profile.tags.length > 0 && (
            <span className="truncate max-w-[55%]">
              {profile.tags.slice(0, 2).map((t) => `#${t}`).join(' ')}
            </span>
          )}
        </div>
      </Link>
    </motion.div>
  );
}
