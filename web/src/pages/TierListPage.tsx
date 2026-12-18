import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Layers, Move, Search, X } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Avatar } from '../components/Avatar';
import { GatedNotice } from '../components/GatedNotice';
import type { TierCardItem, TierLetter } from '../types/facet';

const TIER_SPEC: { letter: TierLetter; color: string; bg: string; label: string }[] = [
  { letter: 'S', color: '#FACC15', bg: 'rgba(250, 204, 21, 0.16)', label: 'Gold' },
  { letter: 'A', color: '#A855F7', bg: 'rgba(168, 85, 247, 0.18)', label: 'Purple' },
  { letter: 'B', color: '#3B82F6', bg: 'rgba(59, 130, 246, 0.18)', label: 'Blue' },
  { letter: 'C', color: '#22C55E', bg: 'rgba(34, 197, 94, 0.18)', label: 'Green' },
  { letter: 'D', color: '#F97316', bg: 'rgba(249, 115, 22, 0.18)', label: 'Orange' },
  { letter: 'F', color: '#EF4444', bg: 'rgba(239, 68, 68, 0.18)', label: 'Red' },
];

type TierMap = Record<TierLetter, TierCardItem[]>;

function emptyTiers(): TierMap {
  return { S: [], A: [], B: [], C: [], D: [], F: [] };
}

export function TierListPage() {
  const { effectiveMotion, toast } = useApp();
  const [tiers, setTiers] = useState<TierMap>(emptyTiers());
  const [unplaced, setUnplaced] = useState<TierCardItem[]>([]);
  const [poolQuery, setPoolQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Drag state + accessible keyboard/touch move menu state
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [activeMoveCard, setActiveMoveCard] = useState<{ item: TierCardItem; from: TierLetter | 'unplaced' } | null>(null);

  const loadTiers = useCallback(async (q = '') => {
    try {
      const res = await apiFetch<{ tiers: TierMap; unplaced: TierCardItem[] }>(
        `/api/tiers${q ? `?q=${encodeURIComponent(q)}` : ''}`,
      );
      setTiers({ ...emptyTiers(), ...res.tiers });
      setUnplaced(res.unplaced || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadTiers(poolQuery.trim()), 160);
    return () => window.clearTimeout(t);
  }, [loadTiers, poolQuery]);

  const persistTiers = async (next: TierMap) => {
    setSaving(true);
    try {
      const placements: { profileId: string; tier: TierLetter; position: number }[] = [];
      for (const spec of TIER_SPEC) {
        next[spec.letter].forEach((card, idx) => {
          placements.push({ profileId: card.profileId, tier: spec.letter, position: idx });
        });
      }
      await apiFetch('/api/tiers', {
        method: 'PUT',
        body: JSON.stringify({ placements }),
      });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to save tier list.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const findCardAndRemove = (
    profileId: string,
    currTiers: TierMap,
    currUnplaced: TierCardItem[],
  ): { card: TierCardItem | null; nextTiers: TierMap; nextUnplaced: TierCardItem[] } => {
    let found: TierCardItem | null = null;
    const nextTiers: TierMap = {
      S: [...currTiers.S],
      A: [...currTiers.A],
      B: [...currTiers.B],
      C: [...currTiers.C],
      D: [...currTiers.D],
      F: [...currTiers.F],
    };
    for (const spec of TIER_SPEC) {
      const idx = nextTiers[spec.letter].findIndex((c) => c.profileId === profileId);
      if (idx >= 0) {
        found = nextTiers[spec.letter][idx];
        nextTiers[spec.letter].splice(idx, 1);
      }
    }
    const nextUnplaced = currUnplaced.filter((c) => {
      if (c.profileId === profileId) {
        found = c;
        return false;
      }
      return true;
    });
    return { card: found, nextTiers, nextUnplaced };
  };

  const moveCardTo = (profileId: string, dest: TierLetter | 'unplaced') => {
    const { card, nextTiers, nextUnplaced } = findCardAndRemove(profileId, tiers, unplaced);
    if (!card) return;
    if (dest === 'unplaced') {
      nextUnplaced.unshift(card);
    } else {
      nextTiers[dest].push({ ...card, tier: dest });
    }
    setTiers(nextTiers);
    setUnplaced(nextUnplaced);
    setActiveMoveCard(null);
    void persistTiers(nextTiers);
  };

  const nudgeWithinTier = (tier: TierLetter, profileId: string, delta: -1 | 1) => {
    const list = [...tiers[tier]];
    const idx = list.findIndex((c) => c.profileId === profileId);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= list.length) return;
    [list[idx], list[target]] = [list[target], list[idx]];
    const nextTiers = { ...tiers, [tier]: list };
    setTiers(nextTiers);
    void persistTiers(nextTiers);
  };

  const handleDropOnTier = (e: React.DragEvent, dest: TierLetter | 'unplaced') => {
    e.preventDefault();
    const pid = e.dataTransfer.getData('text/plain') || draggingId;
    setDraggingId(null);
    if (pid) moveCardTo(pid, dest);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
            <Layers className="h-7 w-7 text-[var(--facet-accent)]" />
            Personal Tier List
          </h1>
          <p className="text-xs sm:text-sm text-[var(--facet-text-muted)]">
            Private to your account. Drag cards or tap any card to open the keyboard- &amp; touch-friendly Move menu.
          </p>
        </div>
        {saving && (
          <span className="text-xs font-mono-score text-[var(--facet-accent)]">Saving...</span>
        )}
      </div>

      {loading ? (
        <div className="h-96 rounded-3xl bg-[var(--facet-surface)] animate-pulse" />
      ) : (
        <>
          {/* S / A / B / C / D / F Tier Rows */}
          <div className="space-y-2.5">
            {TIER_SPEC.map((spec) => {
              const items = tiers[spec.letter];
              return (
                <div
                  key={spec.letter}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => handleDropOnTier(e, spec.letter)}
                  className="facet-glass flex flex-col sm:flex-row overflow-hidden rounded-2xl min-h-[82px]"
                >
                  {/* Color-coded Tier Letter Column */}
                  <div
                    className="flex sm:w-20 shrink-0 items-center justify-between sm:justify-center px-4 py-2 sm:py-0 font-display text-2xl font-black select-none"
                    style={{ backgroundColor: spec.bg, color: spec.color, borderRight: `2px solid ${spec.color}55` }}
                    aria-label={`Tier ${spec.letter}`}
                  >
                    <span>{spec.letter}</span>
                    <span className="text-xs font-mono-score sm:hidden">{items.length}</span>
                  </div>

                  {/* Placed Cards */}
                  <div className="flex flex-1 flex-wrap items-center gap-2 p-2.5">
                    {items.length === 0 ? (
                      <span className="px-2 text-xs text-[var(--facet-text-muted)]/60">
                        Drop cards here or use Move menu
                      </span>
                    ) : (
                      items.map((item, idx) => (
                        <motion.div
                          key={item.profileId}
                          layout={effectiveMotion !== 'reduced'}
                          draggable
                          onDragStart={(e) => {
                            const de = e as unknown as React.DragEvent;
                            de.dataTransfer?.setData('text/plain', item.profileId);
                            setDraggingId(item.profileId);
                          }}
                          className="group flex items-center gap-2 rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)]/80 pl-2 pr-1.5 py-1.5 cursor-grab active:cursor-grabbing hover:border-[var(--facet-accent)]/60"
                        >
                          <Avatar seed={item.avatarSeed} name={item.displayName} avatarUrl={item.avatarUrl} hasAvatar={item.hasAvatar} size="xs" />
                          <span className="text-xs font-semibold max-w-[110px] truncate">{item.displayName}</span>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => nudgeWithinTier(spec.letter, item.profileId, -1)}
                              aria-label={`Move ${item.displayName} left in tier ${spec.letter}`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--facet-text-muted)] hover:text-[var(--facet-text)] disabled:opacity-25"
                            >
                              <ArrowLeft className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === items.length - 1}
                              onClick={() => nudgeWithinTier(spec.letter, item.profileId, 1)}
                              aria-label={`Move ${item.displayName} right in tier ${spec.letter}`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--facet-text-muted)] hover:text-[var(--facet-text)] disabled:opacity-25"
                            >
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveMoveCard({ item, from: spec.letter })}
                              aria-label={`Move ${item.displayName} to another tier`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--facet-accent)] hover:bg-[var(--facet-surface-elevated)]"
                            >
                              <Move className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </motion.div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Unplaced Pool */}
          <section
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => handleDropOnTier(e, 'unplaced')}
            className="facet-glass rounded-3xl p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-bold">Unplaced Profiles</h2>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--facet-text-muted)]" />
                <input
                  type="search"
                  value={poolQuery}
                  onChange={(e) => setPoolQuery(e.target.value)}
                  placeholder="Find unplaced profile..."
                  className="h-10 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)]/80 pl-9 pr-3 text-xs"
                />
              </div>
            </div>

            {unplaced.length === 0 ? (
              <p className="text-xs text-[var(--facet-text-muted)]">
                No unplaced profiles matching your search.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {unplaced.map((item) => (
                  <div
                    key={item.profileId}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', item.profileId);
                      setDraggingId(item.profileId);
                    }}
                    className="flex items-center gap-2 rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)]/70 pl-2 pr-2 py-1.5 cursor-grab"
                  >
                    <Avatar seed={item.avatarSeed} name={item.displayName} avatarUrl={item.avatarUrl} hasAvatar={item.hasAvatar} size="xs" />
                    <span className="text-xs font-semibold max-w-[130px] truncate">{item.displayName}</span>
                    <button
                      type="button"
                      onClick={() => setActiveMoveCard({ item, from: 'unplaced' })}
                      className="rounded-lg bg-[var(--facet-accent)]/15 px-2.5 py-1 text-[11px] font-semibold text-[var(--facet-accent)] min-h-[32px]"
                    >
                      Place
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <GatedNotice
            title="Automatic Group Tiers Are Disabled"
            description="Automatic group tier assignments stay gated until the group defines the overall scoring formula and tier cutoffs. Your personal manual S–F tier list saves immediately."
          />
        </>
      )}

      {/* Keyboard & Touch Accessible Move Modal */}
      {activeMoveCard && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/70 backdrop-blur-xs" role="dialog" aria-modal="true">
          <div className="facet-glass w-full max-w-sm rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar seed={activeMoveCard.item.avatarSeed} name={activeMoveCard.item.displayName} size="xs" />
                <div className="truncate font-display text-base font-bold">{activeMoveCard.item.displayName}</div>
              </div>
              <button type="button" onClick={() => setActiveMoveCard(null)} aria-label="Close move menu" className="h-9 w-9 flex items-center justify-center rounded-xl">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--facet-text-muted)]">Choose a tier for this profile:</p>
            <div className="grid grid-cols-3 gap-2">
              {TIER_SPEC.map((spec) => (
                <button
                  key={spec.letter}
                  type="button"
                  onClick={() => moveCardTo(activeMoveCard.item.profileId, spec.letter)}
                  className="flex items-center justify-center gap-1.5 rounded-xl py-3 font-display text-base font-bold border min-h-[46px]"
                  style={{
                    backgroundColor: spec.bg,
                    color: spec.color,
                    borderColor: activeMoveCard.from === spec.letter ? spec.color : `${spec.color}44`,
                  }}
                >
                  Tier {spec.letter}
                </button>
              ))}
            </div>
            {activeMoveCard.from !== 'unplaced' && (
              <button
                type="button"
                onClick={() => moveCardTo(activeMoveCard.item.profileId, 'unplaced')}
                className="facet-btn-secondary w-full rounded-xl py-2.5 text-xs font-semibold min-h-[44px]"
              >
                Remove from Tiers (Return to Pool)
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
