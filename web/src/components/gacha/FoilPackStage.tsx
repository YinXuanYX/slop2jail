import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronRight,
  FastForward,
  Scissors,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { playCardFlick, playFoilRip, playPackDrop, playRarityReveal } from '../../lib/gachaAudio';
import { BoosterPack3D } from './BoosterPack3D';
import { HoloTradingCard, type GachaRarity, type HoloCardData } from './HoloTradingCard';
import type { PackArtworkInfo } from './packTextures';

export interface GachaProfileData {
  gender?: string;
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
  rarity: GachaRarity;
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
  highestRarity: GachaRarity;
  packFakeOut: boolean;
  pulls: GachaPullResult[];
}

interface FoilPackStageProps {
  batch: GachaBatchResponse;
  packArtwork: PackArtworkInfo;
  muted: boolean;
  pulling?: boolean;
  onToggleMute: () => void;
  onClose: () => void;
  onPullAgain: (count: 1 | 10) => void;
}

const lights = { 1: '#a4b6cb', 2: '#34d399', 3: '#38bdf8', 4: '#c084fc', 5: '#facc15' };

function StarBurst({ rarity }: { rarity: GachaRarity }) {
  const color = lights[rarity];
  return (
    <div aria-hidden className="absolute inset-0 pointer-events-none grid place-items-center">
      <motion.div
        className="absolute -inset-1/2"
        style={{ background: `radial-gradient(ellipse, white, ${color}a0 36%, transparent 70%)` }}
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: [0.6, 1.15, 1.3], opacity: [0, 1, 0] }}
        transition={{ duration: 0.82 }}
      />
      {Array.from({ length: rarity * 6 }, (_, i) => {
        const angle = i * 2.4;
        const radius = 0.68 + (i % 5) * 0.075;
        return (
          <motion.span
            key={i}
            className="absolute"
            style={{ color: i % 3 ? color : 'white', textShadow: `0 0 9px ${color}`, fontSize: 10 + i % 13 }}
            initial={{ opacity: 0, scale: 0.1 }}
            animate={{
              x: Math.cos(angle) * radius * 320, y: Math.sin(angle) * radius * 440,
              opacity: [0, 1, 1, 0], scale: [0.1, 1.25, 0.3], rotate: 135,
            }}
            transition={{ delay: (i % 6) * 0.025, duration: 0.65 + (i % 4) * 0.1, ease: 'easeOut' }}
          >✦</motion.span>
        );
      })}
    </div>
  );
}

function pullToCard(pull: GachaPullResult, index: number): HoloCardData {
  if (pull.itemKind === 'profile' && pull.profile) {
    const p = pull.profile;
    return {
      id: pull.id,
      rarity: pull.rarity,
      itemType: 'profile',
      profileId: p.id,
      name: p.displayName,
      gender: p.gender,
      category: p.categoryName,
      ratingCount: p.ratingCount,
      avatarSeed: p.avatarSeed || p.displayName,
      avatarUrl: p.hasAvatar ? p.avatarUrl : undefined,
      overallMarks: p.overallScore,
      attributeAverages: {
        looks: p.looks,
        competence: p.competence,
        real: p.real,
        humble: p.humble,
        normality: p.normality,
      },
      isNew: pull.isNew,
      constellation: pull.constellation,
      copies: pull.copies,
      wasGuaranteed: pull.wasGuaranteed,
      wasRateUp: pull.isFeatured,
      serialCode: `FACET · #${String(index + 1).padStart(2, '0')}`,
    };
  }
  const k = pull.keepsake;
  return {
    id: pull.id,
    rarity: pull.rarity,
    itemType: 'keepsake',
    name: k?.name || 'FACET Keepsake',
    subtitle: k?.subtitle || 'Collectible group keepsake',
    avatarSeed: k?.seed || k?.name || pull.id,
    isNew: pull.isNew,
    serialCode: `KEEPSAKE · #${String(index + 1).padStart(2, '0')}`,
  };
}

export function FoilPackStage({
  batch,
  packArtwork,
  muted,
  pulling = false,
  onToggleMute,
  onClose,
  onPullAgain,
}: FoilPackStageProps) {
  const { effectiveMotion } = useApp();
  const isReduced = effectiveMotion === 'reduced';

  const [phase, setPhase] = useState<'sealed' | 'reveal' | 'summary'>(() =>
    isReduced ? 'summary' : 'sealed',
  );
  const [tearProgress, setTearProgress] = useState(0);
  const [packGone, setPackGone] = useState(false);
  const [direction, setDirection] = useState(-1);
  const [cardIndex, setCardIndex] = useState(0);
  const [inspectedCard, setInspectedCard] = useState<HoloCardData | null>(null);

  const sliceTrackRef = useRef<HTMLDivElement | null>(null);
  const dragStart = useRef<number | null>(null);
  const progress = useRef(0);
  const lastGrain = useRef(0);
  const frame = useRef(0);
  const swiped = useRef(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const cards = useMemo(() => batch.pulls.map((p, idx) => pullToCard(p, idx)), [batch.pulls]);

  const sortedSummaryCards = useMemo(() => {
    return [...cards].sort((a, b) => {
      if (b.rarity !== a.rarity) return b.rarity - a.rarity;
      return (b.overallMarks ?? 0) - (a.overallMarks ?? 0);
    });
  }, [cards]);

  useEffect(() => {
    if (isReduced) {
      setPhase('summary');
      playRarityReveal(batch.highestRarity, mutedRef.current);
      return;
    }
    const drop = window.setTimeout(() => playPackDrop(mutedRef.current), 220);
    return () => window.clearTimeout(drop);
  }, [batch.highestRarity, isReduced]);

  useEffect(() => () => cancelAnimationFrame(frame.current), [phase]);

  const advanceCut = useCallback((value: number) => {
    progress.current = value;
    setTearProgress(value);
    if (value - lastGrain.current >= 0.055 || value === 1) {
      playFoilRip(mutedRef.current, value);
      lastGrain.current = value;
    }
  }, []);

  const triggerAutoSlice = useCallback(() => {
    if (frame.current || phase !== 'sealed') return;
    dragStart.current = null;
    const from = progress.current;
    const start = performance.now();
    const duration = 110 + 460 * (1 - from);
    const step = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / duration));
      advanceCut(t === 1 ? 1 : from + (1 - from) * (t * t * (3 - 2 * t)));
      if (t < 1) {
        frame.current = requestAnimationFrame(step);
      } else {
        setPhase('reveal');
        playRarityReveal(cards[0].rarity, mutedRef.current);
      }
    };
    frame.current = requestAnimationFrame(step);
  }, [advanceCut, cards, phase]);

  const handleNextCard = useCallback((sign = -1) => {
    if (phase !== 'reveal') return;
    setDirection(sign);
    playCardFlick(mutedRef.current);
    if (cardIndex + 1 < cards.length) {
      const nextIdx = cardIndex + 1;
      setCardIndex(nextIdx);
      const nextRarity = cards[nextIdx].rarity;
      if (nextRarity >= 4) {
        playRarityReveal(nextRarity, mutedRef.current, false);
      }
    } else {
      setPhase('summary');
    }
  }, [cardIndex, cards, phase]);

  const handleSkip = useCallback(() => {
    cancelAnimationFrame(frame.current);
    setPhase('summary');
    playRarityReveal(batch.highestRarity, mutedRef.current, false);
  }, [batch.highestRarity]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (inspectedCard) setInspectedCard(null);
        else onClose();
        return;
      }
      if (inspectedCard || e.defaultPrevented || e.repeat) return;
      if (e.target instanceof Element && e.target.closest('[role=dialog] button, [role=dialog] a') && e.key !== 'ArrowRight') return;
      if (phase === 'sealed' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        triggerAutoSlice();
      } else if (phase === 'reveal' && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight')) {
        e.preventDefault();
        handleNextCard();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNextCard, inspectedCard, onClose, phase, triggerAutoSlice]);

  const moveBlade = (e: React.PointerEvent<HTMLDivElement>) => {
    const track = sliceTrackRef.current;
    if (!track || dragStart.current === null || frame.current || !e.isPrimary) return;
    if (e.clientX - dragStart.current < 4) return;
    const rect = track.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    if (ratio > progress.current) advanceCut(Math.min(0.96, ratio));
    if (ratio >= 0.86) triggerAutoSlice();
  };

  const activeCard = cards[cardIndex];
  const remainingDeck = cards.slice(cardIndex + 1, cardIndex + 5);

  const glow = phase === 'reveal' ? lights[activeCard.rarity] :
    phase === 'sealed' && tearProgress > 0 ? lights[batch.highestRarity] : '#acb6ce';

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col overflow-hidden"
      style={{ background: '#08090f' }}
      role="dialog"
      aria-modal="true"
      aria-label="FACET Booster Pack Opening"
    >
      <motion.div
        className="absolute inset-0 pointer-events-none"
        style={{ background: `radial-gradient(ellipse closest-side, ${glow}70, transparent)` }}
        animate={{ opacity: phase === 'sealed' ? [0.4, 0.65, 0.4] : 0.84 }}
        transition={phase === 'sealed' ? { duration: 3.8, repeat: Infinity } : { duration: 0.3 }}
      />
      <div className="pointer-events-none absolute inset-0 facet-grid-bg opacity-25" />

      <header className="relative z-30 flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-white/10 bg-black/30 backdrop-blur-md">
        <div className="flex min-w-0 mr-2 flex-col items-start sm:flex-row sm:items-center gap-1 sm:gap-2 text-[11px] sm:text-xs font-mono-score tracking-wider uppercase text-white/80">
          <Sparkles className="hidden sm:block h-4 w-4 text-[var(--facet-accent)]" />
          <span className="max-w-full truncate">{packArtwork.bannerTitle}</span>
          <span className="hidden sm:inline text-white/35">·</span>
          <span className="text-[var(--facet-accent)] whitespace-nowrap">{batch.count}× PACK</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute SFX' : 'Mute SFX'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/80 hover:bg-white/15 transition"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          {phase !== 'summary' && (
            <button
              type="button"
              onClick={handleSkip}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 h-9 text-xs font-semibold text-white hover:bg-white/20 transition"
            >
              <FastForward className="h-3.5 w-3.5" />
              Skip
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close pack opening"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/80 hover:bg-white/15 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className={`relative z-20 min-h-0 flex-1 flex flex-col items-center px-4 py-4 ${phase === 'summary' ? 'overflow-y-auto' : 'justify-center overflow-hidden'}`}>
        {!packGone && phase !== 'summary' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -112, rotate: -4 }}
            animate={phase === 'sealed'
              ? { opacity: 1, scale: 1, y: 0, rotate: 0 }
              : { opacity: 0, scale: 1, y: '95vh', rotate: 11 }}
            transition={phase === 'sealed'
              ? { type: 'spring', stiffness: 190, damping: 18, mass: 1.1 }
              : { delay: 0.18, duration: 0.54, ease: [0.48, 0, 0.8, 0.5] }}
            onAnimationComplete={() => { if (phase === 'reveal') setPackGone(true); }}
            className={`absolute z-20 inset-0 flex flex-col items-center justify-center ${phase !== 'sealed' ? 'pointer-events-none' : ''}`}
          >
            <div className="relative w-full max-w-[680px] h-[min(560px,68dvh,165vw)]">
              <div className="pointer-events-none absolute bottom-0 inset-x-1/4 h-8 bg-black/70 rounded-[50%] blur-lg" />
              <BoosterPack3D
                artwork={packArtwork}
                mode="rip"
                tearProgress={tearProgress}
                leakRarity={batch.highestRarity}
                reducedMotion={isReduced}
                allowFlip={false}
                className="w-full h-full"
              />
              <div
                aria-hidden
                className="absolute inset-y-[11%] left-1/2 -translate-x-1/2 aspect-[1.86/3.22] cursor-pointer"
                onClick={triggerAutoSlice}
              />
              {phase === 'sealed' && (
                <div
                  ref={sliceTrackRef}
                  onPointerDown={(e) => {
                    if (!e.isPrimary || e.button !== 0 || frame.current) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    dragStart.current = e.clientX;
                  }}
                  onPointerMove={moveBlade}
                  onPointerUp={(e) => {
                    if (!e.isPrimary || dragStart.current === null) return;
                    moveBlade(e);
                    triggerAutoSlice();
                  }}
                  onPointerCancel={() => { dragStart.current = null; }}
                  className="absolute top-[31.5%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(251px,30.6dvh,74vw)] h-16 flex items-center cursor-ew-resize touch-none"
                >
                  {tearProgress === 0 && (
                    <motion.div
                      animate={{ x: [0, 12, 0] }}
                      transition={{ repeat: Infinity, duration: 1.6, ease: 'easeInOut' }}
                      className="pointer-events-none -ml-4 grid place-items-center h-10 w-10 rounded-full border border-white/70 bg-black/80 text-white shadow-lg"
                    >
                      <Scissors className="h-5 w-5" />
                    </motion.div>
                  )}
                </div>
              )}
            </div>
            <div className={`mt-2 flex flex-col items-center gap-2 ${phase !== 'sealed' ? 'invisible' : ''}`}>
              <button type="button" onClick={triggerAutoSlice}
                className="facet-btn-primary inline-flex items-center gap-2 rounded-full px-7 py-3 text-sm font-bold shadow-lg active:scale-95 transition">
                <Sparkles className="h-4 w-4" />
                Tear Open Pack
              </button>
              <span className="text-[11px] font-mono-score text-white/65">Drag across the foil seam or tap to slice</span>
            </div>
          </motion.div>
        )}

        {phase === 'reveal' && activeCard && (
          <motion.div
            initial={{ scale: 0.58, y: 28 }}
            animate={{ scale: [0.58, 0.61, 1.025, 1], y: [28, -56, -8, 0] }}
            transition={{ duration: 0.83, times: [0, 0.36, 0.8, 1], ease: 'easeInOut' }}
            className="flex flex-col items-center justify-center gap-7 w-full max-w-md"
          >
            <div className="relative flex items-center justify-center pt-2 pb-2">
              {activeCard.rarity >= 4 && <StarBurst key={activeCard.id} rarity={activeCard.rarity} />}
              {remainingDeck.map((card, i) => (
                <motion.div
                  key={card.id}
                  aria-hidden
                  animate={{ x: (i + 1) * 5, y: (i + 1) * 4, rotate: (i + 1) * 0.9 }}
                  transition={{ type: 'spring', stiffness: 295, damping: 23 }}
                  style={{ zIndex: 10 - i, borderColor: lights[card.rarity], boxShadow: '0 2px 4px #0008' }}
                  className="pointer-events-none absolute inset-y-2 inset-x-0 rounded-[7.5%/5.36%] border-2 bg-[#202030]"
                />
              ))}
              <AnimatePresence mode="popLayout" custom={direction}>
                <motion.div
                  key={activeCard.id}
                  drag="x"
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.8}
                  onPointerDownCapture={() => { swiped.current = false; }}
                  onDragStart={() => { swiped.current = true; }}
                  onDragEnd={(_, info) => {
                    if (Math.abs(info.offset.x) > 58 || Math.abs(info.velocity.x) > 480) {
                      handleNextCard(Math.sign(info.offset.x || info.velocity.x));
                    }
                  }}
                  initial={cardIndex ? { scale: 0.97, x: 6, y: 5, rotate: 1 } : false}
                  animate={{ scale: 1, x: 0, y: 0, rotate: 0 }}
                  variants={{
                    flick: (sign: number) => ({
                      opacity: 0, x: sign * 460, y: -50, rotate: sign * 20,
                      transition: { type: 'spring', stiffness: 240, damping: 25 },
                    }),
                  }}
                  exit="flick"
                  transition={{ type: 'spring', stiffness: 330, damping: 25 }}
                  className="relative z-20 touch-pan-y"
                >
                  <HoloTradingCard
                    card={activeCard}
                    size="hero"
                    interactiveTilt
                    reducedMotion={isReduced}
                    showProfileLink
                    onClick={() => { if (!swiped.current) handleNextCard(); }}
                  />
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="flex items-center justify-between w-full max-w-[320px] gap-3">
              <div className="flex flex-col">
                <span className="font-mono-score text-xs font-bold text-white/85">
                  Card {cardIndex + 1} / {cards.length}
                </span>
                <span className="text-[11px] text-white/45">
                  Swipe or tap for next
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleNextCard()}
                className="facet-btn-primary inline-flex items-center gap-1.5 rounded-full whitespace-nowrap px-4 py-2.5 text-sm font-bold shadow-lg"
              >
                {cardIndex + 1 < cards.length ? 'Next Card' : 'Pack Results'}
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}

        {phase === 'summary' && (
          <motion.div
            key="summary"
            initial={isReduced ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="my-auto w-full max-w-5xl flex flex-col items-center gap-6 py-2"
          >
            <div className="text-center space-y-1">
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                {batch.count === 1 ? 'Pack Pull Result' : '10-Pack Pull Summary'}
              </h2>
              <p className="text-xs sm:text-sm text-white/60">
                Sorted by rarity (5★ → 1★) — tap any card to inspect its 3D holo foil up close.
              </p>
            </div>

            <div
              className={
                batch.count === 1
                  ? 'flex justify-center'
                  : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 sm:gap-4 w-full max-w-[min(896px,105dvh)]'
              }
            >
              {sortedSummaryCards.map((card, idx) => (
                <motion.div
                  key={card.id}
                  initial={isReduced ? false : { opacity: 0, y: 14, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ delay: isReduced ? 0 : idx * 0.025, duration: 0.24 }}
                  className={batch.count === 1 ? 'flex justify-center' : ''}
                >
                  <HoloTradingCard
                    card={card}
                    size={batch.count === 1 ? 'hero' : 'compact'}
                    interactiveTilt
                    reducedMotion={isReduced}
                    showProfileLink={batch.count === 1}
                    onClick={batch.count > 1 ? () => setInspectedCard(card) : undefined}
                  />
                </motion.div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="facet-btn-secondary rounded-full px-6 py-2.5 text-sm font-semibold min-h-[44px]"
              >
                Back to Packs
              </button>
              <button
                type="button"
                disabled={pulling}
                onClick={() => onPullAgain(batch.count === 10 ? 10 : 1)}
                className="facet-btn-primary inline-flex items-center gap-2 rounded-full px-7 py-2.5 text-sm font-bold min-h-[44px] shadow-[0_0_28px_rgba(205,255,77,0.35)] disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" />
                {pulling ? 'Preparing Pack...' : `Open ${batch.count}× Pack Again`}
              </button>
            </div>
          </motion.div>
        )}
      </div>

      <AnimatePresence>
        {inspectedCard && (
          <motion.div
            initial={isReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setInspectedCard(null)}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/80 backdrop-blur-lg p-4"
          >
            <motion.div
              initial={isReduced ? false : { scale: 0.9, y: 16 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
            >
              <HoloTradingCard
                card={inspectedCard}
                size="hero"
                interactiveTilt
                reducedMotion={isReduced}
                showProfileLink
              />
            </motion.div>
            <button
              type="button"
              onClick={() => setInspectedCard(null)}
              className="rounded-full border border-white/20 bg-white/10 px-5 py-2 text-xs font-semibold text-white hover:bg-white/20 transition"
            >
              Close Inspector
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
