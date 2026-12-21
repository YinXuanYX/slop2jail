import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronRight,
  ExternalLink,
  FastForward,
  Scissors,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Avatar } from '../Avatar';
import { RadarChart } from '../RadarChart';
import { RollingNumber } from '../RollingNumber';
import { playCardFlick, playFoilRip, playPackDrop, playRarityReveal } from '../../lib/gachaAudio';

export interface GachaProfileData {
  id: string;
  displayName: string;
  nickname: string;
  categoryName: string;
  categoryColor: string;
  avatarSeed: string;
  hasAvatar: boolean;
  avatarUrl: string;
  ratingCount: number;
  looks: number;
  competence: number;
  real: number;
  humble: number;
  normality: number;
  overallScore: number;
}

export interface GachaKeepsakeData {
  key: string;
  name: string;
  subtitle: string;
  seed: string;
}

export interface GachaPullResult {
  id: string;
  rarity: 3 | 4 | 5;
  itemKind: 'profile' | 'keepsake';
  isNew: boolean;
  copies?: number;
  constellation?: number;
  isFeatured?: boolean;
  wasGuaranteed?: boolean;
  fakeOut?: boolean;
  pity5AtPull: number;
  pity4AtPull: number;
  profile?: GachaProfileData;
  keepsake?: GachaKeepsakeData;
}

export interface GachaBatchResponse {
  batchId: string;
  banner: 'featured' | 'standard';
  count: number;
  highestRarity: 3 | 4 | 5;
  packFakeOut: boolean;
  pulls: GachaPullResult[];
}

interface FoilPackStageProps {
  batch: GachaBatchResponse;
  muted: boolean;
  onToggleMute: () => void;
  onClose: () => void;
  onPullAgain: (count: 1 | 10) => void;
}

const RARITY_STYLES = {
  5: {
    color: '#FACC15',
    glow: 'rgba(250, 204, 21, 0.55)',
    bg: 'linear-gradient(155deg, rgba(250,204,21,0.22), rgba(22,22,31,0.96) 52%, rgba(217,119,6,0.18))',
    label: '5★ LEGENDARY',
  },
  4: {
    color: '#B29AFF',
    glow: 'rgba(178, 154, 255, 0.5)',
    bg: 'linear-gradient(155deg, rgba(178,154,255,0.22), rgba(22,22,31,0.96) 55%, rgba(124,92,255,0.16))',
    label: '4★ RARE',
  },
  3: {
    color: '#60A5FA',
    glow: 'rgba(96, 165, 250, 0.4)',
    bg: 'linear-gradient(155deg, rgba(96,165,250,0.16), rgba(22,22,31,0.96) 55%, rgba(37,99,235,0.12))',
    label: '3★ KEEPSAKE',
  },
} as const;

export function FoilPackStage({
  batch,
  muted,
  onToggleMute,
  onClose,
  onPullAgain,
}: FoilPackStageProps) {
  const { effectiveMotion } = useApp();
  const isReduced = effectiveMotion === 'reduced';

  const [phase, setPhase] = useState<'sealed' | 'burst' | 'reveal' | 'summary'>(() =>
    isReduced ? (batch.count === 1 ? 'reveal' : 'summary') : 'sealed',
  );
  const [tearProgress, setTearProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [fakeOutCracked, setFakeOutCracked] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);

  const tearTrackRef = useRef<HTMLDivElement>(null);
  const burstTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setPhase(isReduced ? (batch.count === 1 ? 'reveal' : 'summary') : 'sealed');
    setTearProgress(0);
    setFakeOutCracked(false);
    setCardIndex(0);
    if (!isReduced) {
      playPackDrop(muted);
    }
    return () => {
      if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batch.batchId]);

  const activeSeamRarity: 3 | 4 | 5 =
    batch.packFakeOut && !fakeOutCracked ? 4 : batch.highestRarity;
  const seamStyle = RARITY_STYLES[activeSeamRarity];

  const triggerOpenPack = () => {
    if (phase !== 'sealed') return;
    setTearProgress(100);
    setDragging(false);
    playFoilRip(muted);
    setPhase('burst');

    if (batch.packFakeOut && !isReduced) {
      playRarityReveal(5, muted, true);
      burstTimerRef.current = window.setTimeout(() => {
        setFakeOutCracked(true);
        burstTimerRef.current = window.setTimeout(() => {
          setCardIndex(0);
          setPhase('reveal');
        }, 550);
      }, 420);
    } else {
      playRarityReveal(batch.highestRarity, muted, false);
      burstTimerRef.current = window.setTimeout(() => {
        setCardIndex(0);
        setPhase('reveal');
      }, isReduced ? 0 : 620);
    }
  };

  const updateTearFromClientX = (clientX: number) => {
    if (!tearTrackRef.current || phase !== 'sealed') return;
    const rect = tearTrackRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    setTearProgress(pct);
    if (pct >= 68) {
      triggerOpenPack();
    }
  };

  const currentCard = batch.pulls[cardIndex];

  const advanceCard = () => {
    if (cardIndex + 1 < batch.pulls.length) {
      const nextIdx = cardIndex + 1;
      setCardIndex(nextIdx);
      const nextCard = batch.pulls[nextIdx];
      if (nextCard.rarity >= 4) {
        playRarityReveal(nextCard.rarity, muted, false);
      } else {
        playCardFlick(muted);
      }
    } else if (batch.count > 1) {
      setPhase('summary');
    } else {
      onClose();
    }
  };

  const skipToSummary = () => {
    if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current);
    setFakeOutCracked(true);
    setPhase(batch.count > 1 ? 'summary' : 'reveal');
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'Enter' || e.key === ' ') {
        if (phase === 'sealed') {
          e.preventDefault();
          triggerOpenPack();
        } else if (phase === 'reveal') {
          e.preventDefault();
          advanceCard();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, cardIndex]);

  const sortedSummary = useMemo(
    () =>
      [...batch.pulls].sort((a, b) => {
        if (b.rarity !== a.rarity) return b.rarity - a.rarity;
        return (b.profile?.overallScore ?? 0) - (a.profile?.overallScore ?? 0);
      }),
    [batch.pulls],
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="FACET Booster Pack Opening"
      className="fixed inset-0 z-50 flex flex-col bg-[#09090E]/96 backdrop-blur-md text-[var(--facet-text)] overflow-y-auto"
    >
      {/* Top Stage Controls */}
      <div className="sticky top-0 z-30 flex items-center justify-between gap-2 px-4 sm:px-6 py-3.5 border-b border-white/10 bg-[#09090E]/85 backdrop-blur-md">
        <div className="flex items-center gap-2 text-xs font-mono-score text-[var(--facet-text-muted)]">
          <Sparkles className="h-4 w-4 text-[var(--facet-accent)]" />
          <span>{batch.banner === 'featured' ? 'PRISM SPOTLIGHT' : 'PERMANENT COLLECTION'}</span>
          <span>·</span>
          <span>{batch.count}× PACK</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 hover:bg-white/10"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-[var(--facet-accent)]" />}
          </button>

          {phase !== 'summary' && (
            <button
              type="button"
              onClick={skipToSummary}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/8 px-3.5 py-2 text-xs font-semibold hover:bg-white/15 min-h-[38px]"
            >
              <FastForward className="h-3.5 w-3.5" />
              Skip
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close pack opening"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Interactive Stage */}
      <div className="flex-1 flex items-center justify-center p-4 sm:p-8 facet-grid-bg relative overflow-hidden">
        <motion.div
          className="pointer-events-none absolute inset-0"
          animate={{ opacity: phase === 'sealed' ? (tearProgress > 5 ? 0.55 : 0.25) : 0.7 }}
          style={{
            background:
              phase === 'reveal' && currentCard
                ? `radial-gradient(circle at 50% 45%, ${RARITY_STYLES[currentCard.rarity].glow}, transparent 62%)`
                : `radial-gradient(circle at 50% 45%, ${seamStyle.glow}, transparent 60%)`,
          }}
        />

        <AnimatePresence mode="wait">
          {(phase === 'sealed' || phase === 'burst') && (
            <motion.div
              key="pack"
              initial={isReduced ? false : { y: -90, opacity: 0, scale: 0.88, rotate: -4 }}
              animate={
                phase === 'burst'
                  ? { scale: 1.08, opacity: 0, transition: { duration: 0.45 } }
                  : { y: 0, opacity: 1, scale: 1, rotate: 0 }
              }
              exit={{ opacity: 0, scale: 1.12 }}
              transition={{ type: 'spring', stiffness: 220, damping: 20 }}
              className="relative z-10 flex flex-col items-center gap-6 w-full max-w-sm"
            >
              <div className="relative w-[270px] sm:w-[300px] select-none">
                {/* Top Tearable Foil Cap */}
                <motion.div
                  ref={tearTrackRef}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDragging(true);
                    updateTearFromClientX(e.clientX);
                  }}
                  onPointerMove={(e) => {
                    if (dragging) updateTearFromClientX(e.clientX);
                  }}
                  onPointerUp={() => {
                    setDragging(false);
                    if (tearProgress > 8 && tearProgress < 68) {
                      setTearProgress(0);
                    }
                  }}
                  animate={
                    phase === 'burst'
                      ? { y: -70, x: 55, rotate: 18, opacity: 0 }
                      : { rotate: tearProgress * 0.14, y: -tearProgress * 0.22 }
                  }
                  className="relative z-20 h-16 rounded-t-2xl border-x border-t border-white/25 bg-gradient-to-r from-[#1E1E2B] via-[#2C2C3F] to-[#1A1A26] px-4 flex items-center justify-between cursor-grab active:cursor-grabbing shadow-xl"
                  style={{
                    transformOrigin: 'right bottom',
                    backgroundImage:
                      'repeating-linear-gradient(90deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 4px, transparent 4px, transparent 8px)',
                  }}
                >
                  <div className="flex items-center gap-2 text-[11px] font-mono-score font-bold tracking-widest text-[var(--facet-accent)]">
                    <Scissors className="h-4 w-4" />
                    <span>SWIPE TO TEAR</span>
                  </div>
                  <ChevronRight className="h-4 w-4 text-white/70 animate-pulse" />
                </motion.div>

                {/* Glowing Rarity Seam Leak */}
                <div className="relative h-2.5 bg-black/90 border-x border-white/20 overflow-hidden flex items-center">
                  <div
                    className="h-full transition-all duration-100"
                    style={{
                      width: `${Math.max(phase === 'burst' ? 100 : 12, tearProgress)}%`,
                      backgroundColor: seamStyle.color,
                      boxShadow: `0 0 26px 8px ${seamStyle.glow}`,
                    }}
                  />
                  {batch.packFakeOut && fakeOutCracked && (
                    <motion.div
                      initial={{ opacity: 0, scaleX: 0 }}
                      animate={{ opacity: 1, scaleX: 1 }}
                      className="absolute inset-0 bg-[#FACC15]"
                      style={{ boxShadow: '0 0 40px 14px rgba(250,204,21,0.95)' }}
                    />
                  )}
                </div>

                {/* Main Metallic Booster Body */}
                <div
                  onClick={triggerOpenPack}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      triggerOpenPack();
                    }
                  }}
                  className="relative h-[340px] rounded-b-2xl border-x border-b border-white/20 bg-gradient-to-br from-[#181824] via-[#12121B] to-[#1D1C2B] p-6 flex flex-col items-center justify-between cursor-pointer overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.75)] group"
                >
                  <div
                    className="pointer-events-none absolute inset-0 opacity-30 group-hover:opacity-50 transition-opacity"
                    style={{
                      background:
                        'linear-gradient(125deg, transparent 20%, rgba(209,255,101,0.16) 44%, rgba(178,154,255,0.22) 55%, transparent 78%)',
                    }}
                  />

                  <div className="relative z-10 w-full flex items-center justify-between text-[10px] font-mono-score tracking-[0.2em] text-white/60">
                    <span>FACET SERIES</span>
                    <span>{batch.count === 10 ? '10 CARDS' : '1 CARD'}</span>
                  </div>

                  <div className="relative z-10 flex flex-col items-center">
                    <motion.div
                      animate={isReduced ? undefined : { scale: [1, 1.04, 1] }}
                      transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                      className="h-28 w-28 rounded-3xl border border-white/20 bg-black/45 flex items-center justify-center shadow-inner"
                      style={{
                        boxShadow:
                          tearProgress > 10 ? `0 0 36px ${seamStyle.glow}` : '0 0 24px rgba(209,255,101,0.14)',
                      }}
                    >
                      <svg width="68" height="68" viewBox="0 0 40 40" fill="none" aria-hidden="true">
                        <polygon
                          points="20,2 37,14 31,35 9,35 3,14"
                          fill="rgba(255,255,255,0.04)"
                          stroke={tearProgress > 10 ? seamStyle.color : '#D1FF65'}
                          strokeWidth="2"
                        />
                        <polygon points="20,2 37,14 20,21" fill="#D1FF65" fillOpacity="0.28" />
                        <polygon points="20,2 3,14 20,21" fill="#B29AFF" fillOpacity="0.32" />
                        <circle cx="20" cy="21" r="3" fill={tearProgress > 10 ? seamStyle.color : '#D1FF65'} />
                      </svg>
                    </motion.div>
                    <h2 className="mt-4 font-display text-xl font-bold tracking-[0.16em] uppercase">
                      {batch.banner === 'featured' ? 'PRISM FOIL' : 'COLLECTION'}
                    </h2>
                    <p className="mt-1 text-[11px] font-mono-score text-[var(--facet-text-muted)]">
                      5★ GOLD (80+ PTS) · 4★ HOLO · 3★ KEEPSAKE
                    </p>
                  </div>

                  <div className="relative z-10 w-full pt-3 border-t border-dashed border-white/15 flex items-center justify-between text-[10px] font-mono-score text-white/45">
                    <span>SEALED PACK</span>
                    <span>PITY PROTECTED</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={triggerOpenPack}
                className="facet-btn-primary inline-flex items-center gap-2 rounded-2xl px-7 py-3.5 text-sm min-h-[48px] shadow-xl"
              >
                <Sparkles className="h-4 w-4" />
                Tear Open Pack
              </button>
            </motion.div>
          )}

          {phase === 'reveal' && currentCard && (
            <motion.div
              key={currentCard.id}
              initial={isReduced ? false : { opacity: 0, rotateY: -78, scale: 0.86 }}
              animate={{ opacity: 1, rotateY: 0, scale: 1 }}
              exit={{ opacity: 0, x: -70, scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 230, damping: 22 }}
              style={{ transformPerspective: 1100 }}
              className="relative z-10 flex flex-col items-center gap-5 w-full max-w-md"
            >
              <div
                onClick={advanceCard}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    advanceCard();
                  }
                }}
                className="relative w-full rounded-3xl p-6 border-2 cursor-pointer overflow-hidden shadow-2xl"
                style={{
                  borderColor: RARITY_STYLES[currentCard.rarity].color,
                  background: RARITY_STYLES[currentCard.rarity].bg,
                  boxShadow: `0 0 55px ${RARITY_STYLES[currentCard.rarity].glow}`,
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1" aria-label={`${currentCard.rarity} star rarity`}>
                    {Array.from({ length: currentCard.rarity }).map((_, i) => (
                      <motion.span
                        key={i}
                        initial={isReduced ? false : { scale: 0, rotate: -35 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ delay: 0.08 + i * 0.06, type: 'spring', stiffness: 360, damping: 18 }}
                      >
                        <Star
                          className="h-5 w-5 fill-current"
                          style={{ color: RARITY_STYLES[currentCard.rarity].color }}
                        />
                      </motion.span>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono-score font-bold">
                    {currentCard.isFeatured && (
                      <span className="rounded-full bg-[#FACC15]/20 border border-[#FACC15]/50 px-2.5 py-0.5 text-[#FACC15]">
                        {currentCard.wasGuaranteed ? 'GUARANTEED' : 'RATE-UP'}
                      </span>
                    )}
                    {currentCard.itemKind === 'profile' && (
                      <span className="rounded-full bg-[var(--facet-accent)]/20 border border-[var(--facet-accent)]/45 px-2.5 py-0.5 text-[var(--facet-accent)]">
                        {currentCard.isNew ? 'NEW' : `C${currentCard.constellation ?? 0}`}
                      </span>
                    )}
                  </div>
                </div>

                {currentCard.itemKind === 'profile' && currentCard.profile ? (
                  <div className="mt-5 flex flex-col items-center text-center">
                    <Avatar
                      seed={currentCard.profile.avatarSeed}
                      name={currentCard.profile.displayName}
                      avatarUrl={currentCard.profile.avatarUrl}
                      hasAvatar={currentCard.profile.hasAvatar}
                      size="xl"
                      className="ring-2 ring-white/20 shadow-xl"
                    />
                    <h2 className="mt-4 font-display text-2xl sm:text-3xl font-bold tracking-tight">
                      {currentCard.profile.displayName}
                    </h2>
                    {currentCard.profile.nickname && (
                      <p className="text-sm text-[var(--facet-text-muted)]">"{currentCard.profile.nickname}"</p>
                    )}

                    <div
                      className="mt-4 inline-flex items-baseline gap-2 rounded-2xl border px-5 py-2.5 bg-black/45"
                      style={{ borderColor: `${RARITY_STYLES[currentCard.rarity].color}66` }}
                    >
                      <span className="text-[11px] font-mono-score uppercase tracking-wider text-[var(--facet-text-muted)]">
                        Overall
                      </span>
                      <RollingNumber
                        value={currentCard.profile.overallScore}
                        decimals={1}
                        className="text-3xl font-bold"
                      />
                      <span className="text-xs font-mono-score text-[var(--facet-text-muted)]">/ 100</span>
                    </div>

                    <div className="mt-4 flex items-center justify-center gap-4 w-full rounded-2xl bg-black/35 border border-white/10 p-3">
                      <RadarChart
                        compact
                        size={96}
                        groupScores={{
                          looks: currentCard.profile.looks,
                          competence: currentCard.profile.competence,
                          real: currentCard.profile.real,
                          humble: currentCard.profile.humble,
                          normality: currentCard.profile.normality,
                        }}
                      />
                      <div className="grid grid-cols-1 gap-1 text-left text-xs font-mono-score flex-1">
                        <div className="flex justify-between"><span className="text-[var(--facet-text-muted)]">Looks</span><span>{currentCard.profile.looks.toFixed(1)}</span></div>
                        <div className="flex justify-between"><span className="text-[var(--facet-text-muted)]">Comp.</span><span>{currentCard.profile.competence.toFixed(1)}</span></div>
                        <div className="flex justify-between"><span className="text-[var(--facet-text-muted)]">Real</span><span>{currentCard.profile.real.toFixed(1)}</span></div>
                        <div className="flex justify-between"><span className="text-[var(--facet-text-muted)]">Humble</span><span>{currentCard.profile.humble.toFixed(1)}</span></div>
                        <div className="flex justify-between"><span className="text-[var(--facet-text-muted)]">Normal.</span><span>{currentCard.profile.normality.toFixed(1)}</span></div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between w-full text-xs">
                      <span className="font-mono-score text-[var(--facet-text-muted)]">
                        {currentCard.profile.categoryName || 'Roster'} · n={currentCard.profile.ratingCount}
                      </span>
                      <Link
                        to={`/profiles/${currentCard.profile.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-[var(--facet-accent)] hover:underline"
                      >
                        Open Profile <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="mt-8 mb-4 flex flex-col items-center text-center space-y-3">
                    <Avatar
                      seed={currentCard.keepsake?.seed || currentCard.id}
                      name={currentCard.keepsake?.name || 'Keepsake'}
                      size="lg"
                    />
                    <span className="text-[11px] font-mono-score uppercase tracking-widest text-[#60A5FA]">
                      3★ Group Keepsake
                    </span>
                    <h2 className="font-display text-2xl font-bold">{currentCard.keepsake?.name}</h2>
                    <p className="text-sm text-[var(--facet-text-muted)] max-w-xs">
                      {currentCard.keepsake?.subtitle}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between w-full gap-3">
                <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">
                  Card {cardIndex + 1} / {batch.pulls.length}
                </span>
                <button
                  type="button"
                  onClick={advanceCard}
                  className="facet-btn-primary inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm min-h-[44px]"
                >
                  {cardIndex + 1 < batch.pulls.length
                    ? 'Next Card'
                    : batch.count > 1
                      ? 'View 10-Pull Grid'
                      : 'Done'}
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          )}

          {phase === 'summary' && (
            <motion.div
              key="summary"
              initial={isReduced ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              className="relative z-10 w-full max-w-5xl space-y-6"
            >
              <div className="text-center space-y-1">
                <h2 className="font-display text-2xl sm:text-3xl font-bold">10-Pack Pull Summary</h2>
                <p className="text-xs sm:text-sm text-[var(--facet-text-muted)]">
                  Sorted by rarity — tap any profile card to jump straight to their character sheet.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {sortedSummary.map((item, idx) => {
                  const st = RARITY_STYLES[item.rarity];
                  const isProfile = item.itemKind === 'profile' && item.profile;
                  return (
                    <motion.div
                      key={item.id}
                      initial={isReduced ? false : { opacity: 0, y: 16, scale: 0.94 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ delay: Math.min(idx * 0.04, 0.35) }}
                      className="rounded-2xl border p-3 flex flex-col items-center text-center justify-between gap-2 relative overflow-hidden"
                      style={{
                        borderColor: st.color,
                        background: st.bg,
                        boxShadow: item.rarity === 5 ? `0 0 28px ${st.glow}` : undefined,
                      }}
                    >
                      <div className="flex items-center justify-between w-full text-[10px] font-mono-score">
                        <span style={{ color: st.color }}>{'★'.repeat(item.rarity)}</span>
                        {isProfile && (
                          <span className="font-bold text-[var(--facet-accent)]">
                            {item.isNew ? 'NEW' : `C${item.constellation ?? 0}`}
                          </span>
                        )}
                      </div>

                      {isProfile && item.profile ? (
                        <>
                          <Avatar
                            seed={item.profile.avatarSeed}
                            name={item.profile.displayName}
                            avatarUrl={item.profile.avatarUrl}
                            hasAvatar={item.profile.hasAvatar}
                            size="md"
                          />
                          <div className="w-full min-w-0">
                            <Link
                              to={`/profiles/${item.profile.id}`}
                              onClick={onClose}
                              className="block truncate font-display text-xs sm:text-sm font-bold hover:text-[var(--facet-accent)]"
                            >
                              {item.profile.displayName}
                            </Link>
                            <div
                              className="font-mono-score text-xs font-bold mt-0.5"
                              style={{ color: st.color }}
                            >
                              {item.profile.overallScore.toFixed(1)} PTS
                            </div>
                          </div>
                        </>
                      ) : (
                        <>
                          <Avatar
                            seed={item.keepsake?.seed || item.id}
                            name={item.keepsake?.name || 'Keepsake'}
                            size="sm"
                          />
                          <div className="w-full min-w-0">
                            <div className="truncate font-display text-xs font-semibold">
                              {item.keepsake?.name}
                            </div>
                            <div className="text-[10px] text-[var(--facet-text-muted)]">Keepsake</div>
                          </div>
                        </>
                      )}
                    </motion.div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="facet-btn-secondary rounded-xl px-5 py-3 text-sm font-semibold min-h-[46px]"
                >
                  Back to Banner
                </button>
                <button
                  type="button"
                  onClick={() => onPullAgain(10)}
                  className="facet-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm min-h-[46px]"
                >
                  <Sparkles className="h-4 w-4" />
                  Open 10× Pack Again
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
