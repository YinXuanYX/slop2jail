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
import { HoloTradingCard, type HoloCardData } from './HoloTradingCard';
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
  packArtwork: PackArtworkInfo;
  muted: boolean;
  pulling?: boolean;
  onToggleMute: () => void;
  onClose: () => void;
  onPullAgain: (count: 1 | 10) => void;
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
      subtitle: `${p.categoryName} · n=${p.ratingCount}`,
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
    rarity: 3,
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

  const [phase, setPhase] = useState<'sealed' | 'burst' | 'reveal' | 'summary'>(() =>
    isReduced ? 'summary' : 'sealed',
  );
  const [tearProgress, setTearProgress] = useState(0);
  const [isDraggingSlice, setIsDraggingSlice] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [inspectedCard, setInspectedCard] = useState<HoloCardData | null>(null);

  const sliceTrackRef = useRef<HTMLDivElement | null>(null);
  const sliceTriggeredRef = useRef(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const cards = useMemo(() => batch.pulls.map((p, idx) => pullToCard(p, idx)), [batch.pulls]);

  const sortedSummaryCards = useMemo(() => {
    return [...cards].sort((a, b) => {
      if (b.rarity !== a.rarity) return b.rarity - a.rarity;
      return (b.overallMarks ?? 0) - (a.overallMarks ?? 0);
    });
  }, [cards]);

  // Reset stage cleanly whenever a fresh batch arrives (e.g. Open Pack Again)
  useEffect(() => {
    sliceTriggeredRef.current = false;
    setTearProgress(0);
    setCardIndex(0);
    setInspectedCard(null);
    if (isReduced) {
      setPhase('summary');
      playRarityReveal(batch.highestRarity, mutedRef.current, false);
    } else {
      setPhase('sealed');
      playPackDrop(mutedRef.current);
    }
  }, [batch.batchId, batch.highestRarity, isReduced]);

  // Always accurately match the highest rarity inside this pack (5★ Gold, 4★ Purple, 3★ Blue)
  const leakRarity: 3 | 4 | 5 = batch.highestRarity;

  const completeSliceAndBurst = useCallback(() => {
    if (sliceTriggeredRef.current) return;
    sliceTriggeredRef.current = true;
    setTearProgress(1);
    playFoilRip(mutedRef.current);

    setTimeout(() => {
      setPhase('burst');
      playRarityReveal(batch.highestRarity, mutedRef.current, false);
      setTimeout(() => {
        setPhase('reveal');
        setCardIndex(0);
      }, 540);
    }, 240);
  }, [batch.highestRarity]);

  // Smooth automated slice animation when user taps "Slice Open Pack" or presses Enter/Space
  const triggerAutoSlice = useCallback(() => {
    if (sliceTriggeredRef.current || phase !== 'sealed') return;
    const start = performance.now();
    const dur = 360;
    const step = (now: number) => {
      if (sliceTriggeredRef.current) return;
      const p = Math.min(1, (now - start) / dur);
      setTearProgress(p);
      if (p < 1) {
        requestAnimationFrame(step);
      } else {
        completeSliceAndBurst();
      }
    };
    requestAnimationFrame(step);
  }, [completeSliceAndBurst, phase]);

  const handleNextCard = useCallback(() => {
    if (phase !== 'reveal') return;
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
    sliceTriggeredRef.current = true;
    setPhase('summary');
    playRarityReveal(batch.highestRarity, mutedRef.current, false);
  }, [batch.highestRarity]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (inspectedCard) setInspectedCard(null);
        else onClose();
        return;
      }
      if (inspectedCard) return;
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

  // Drag-to-slice pointer math on the top foil cut zone
  const updateSliceFromClientX = (clientX: number) => {
    const track = sliceTrackRef.current;
    if (!track || sliceTriggeredRef.current) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    setTearProgress(ratio);
    if (ratio >= 0.78) {
      setIsDraggingSlice(false);
      completeSliceAndBurst();
    }
  };

  const activeCard = cards[cardIndex];
  const remainingDeck = cards.slice(cardIndex + 1, cardIndex + 5);

  const stageAura =
    phase === 'burst' || phase === 'reveal'
      ? (phase === 'reveal' ? activeCard?.rarity : leakRarity) === 5
        ? 'radial-gradient(circle at 50% 45%, rgba(250,204,21,0.32), rgba(205,255,77,0.08) 38%, rgba(8,8,14,0.98) 72%)'
        : (phase === 'reveal' ? activeCard?.rarity : leakRarity) === 4
          ? 'radial-gradient(circle at 50% 45%, rgba(178,154,255,0.28), rgba(96,165,250,0.08) 38%, rgba(8,8,14,0.98) 72%)'
          : 'radial-gradient(circle at 50% 45%, rgba(96,165,250,0.22), rgba(14,18,34,0.96) 55%, rgba(8,8,14,0.99) 80%)'
      : 'radial-gradient(circle at 50% 44%, rgba(255,255,255,0.09), rgba(14,15,24,0.96) 52%, rgba(8,8,13,0.99) 85%)';

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col overflow-hidden backdrop-blur-xl transition-all duration-500"
      style={{ background: stageAura }}
      role="dialog"
      aria-modal="true"
      aria-label="FACET Booster Pack Opening"
    >
      {/* Subtle Pocket studio floor light grid */}
      <div className="pointer-events-none absolute inset-0 facet-grid-bg opacity-35" />

      {/* Top HUD Bar */}
      <header className="relative z-30 flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-white/10 bg-black/30 backdrop-blur-md">
        <div className="flex items-center gap-2 text-xs font-mono-score tracking-wider uppercase text-white/80">
          <Sparkles className="h-4 w-4 text-[var(--facet-accent)]" />
          <span>{packArtwork.bannerTitle}</span>
          <span className="text-white/35">·</span>
          <span className="text-[var(--facet-accent)]">{batch.count}× PACK</span>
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

      {/* Main Stage Body */}
      <div className="relative z-20 flex-1 flex flex-col items-center justify-center px-4 py-4 overflow-y-auto">
        <AnimatePresence mode="wait">
          {/* STAGE 1: 3D SEALED BOOSTER PACK + HORIZONTAL SLICE GESTURE */}
          {phase === 'sealed' && (
            <motion.div
              key="sealed"
              initial={{ opacity: 0, scale: 0.9, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 1.08 }}
              transition={{ type: 'spring', stiffness: 260, damping: 24 }}
              className="relative flex flex-col items-center justify-center w-full max-w-3xl"
            >
              {/* 3D Metallic Foil Pack Canvas */}
              <div className="relative w-full max-w-[680px] h-[490px] sm:h-[560px]">
                <BoosterPack3D
                  artwork={packArtwork}
                  mode="rip"
                  tearProgress={tearProgress}
                  leakRarity={leakRarity}
                  reducedMotion={isReduced}
                  allowFlip={false}
                  className="w-full h-full"
                />

                {/* Signature Pokémon TCG Pocket crisp horizontal white-to-rarity slice beam */}
                {tearProgress > 0.02 && (
                  <div
                    className="pointer-events-none fixed left-0 right-0 z-20 transition-opacity duration-75"
                    style={{
                      top: 'calc(50% - 110px)',
                      height: '3px',
                      opacity: Math.min(1, 0.35 + tearProgress * 0.75),
                      background:
                        leakRarity === 5
                          ? 'linear-gradient(90deg, transparent 4%, rgba(250,204,21,0.5) 18%, #ffffff 50%, rgba(250,204,21,0.5) 82%, transparent 96%)'
                          : leakRarity === 4
                            ? 'linear-gradient(90deg, transparent 4%, rgba(192,132,252,0.5) 18%, #ffffff 50%, rgba(192,132,252,0.5) 82%, transparent 96%)'
                            : 'linear-gradient(90deg, transparent 4%, rgba(56,189,248,0.5) 18%, #ffffff 50%, rgba(56,189,248,0.5) 82%, transparent 96%)',
                      boxShadow:
                        leakRarity === 5
                          ? '0 0 18px 4px rgba(250,204,21,0.65), 0 0 42px 10px rgba(250,204,21,0.28)'
                          : leakRarity === 4
                            ? '0 0 18px 4px rgba(192,132,252,0.65), 0 0 42px 10px rgba(192,132,252,0.28)'
                            : '0 0 18px 4px rgba(56,189,248,0.65), 0 0 42px 10px rgba(56,189,248,0.28)',
                    }}
                  />
                )}

                {/* Interactive Horizontal Slice-Across Overlay Zone (aligned with pack top crimp!) */}
                <div
                  ref={sliceTrackRef}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setIsDraggingSlice(true);
                    updateSliceFromClientX(e.clientX);
                  }}
                  onPointerMove={(e) => {
                    if (!isDraggingSlice) return;
                    updateSliceFromClientX(e.clientX);
                  }}
                  onPointerUp={() => {
                    if (isDraggingSlice && tearProgress < 0.78 && !sliceTriggeredRef.current) {
                      setIsDraggingSlice(false);
                      setTearProgress(0);
                    }
                  }}
                  className="absolute top-[32%] left-1/2 -translate-x-1/2 w-[210px] sm:w-[235px] h-14 z-30 flex items-center cursor-ew-resize touch-none"
                >
                  {/* Dotted Pocket cut guide line */}
                  <div className="relative w-full h-[3px] rounded-full bg-white/25 overflow-visible">
                    {/* Subtle thin cut trail (volumetric beam renders natively in 3D!) */}
                    <div
                      className="h-full rounded-full transition-[width] duration-75"
                      style={{
                        width: `${Math.round(tearProgress * 100)}%`,
                        background:
                          leakRarity === 5
                            ? 'rgba(254, 240, 138, 0.9)'
                            : leakRarity === 4
                              ? 'rgba(233, 213, 255, 0.9)'
                              : 'rgba(186, 230, 253, 0.9)',
                      }}
                    />

                    {/* Animated slicing reticle puck */}
                    <motion.div
                      animate={
                        isDraggingSlice || tearProgress > 0
                          ? { x: 0 }
                          : { x: [0, 14, 0] }
                      }
                      transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
                      style={{ left: `${Math.round(tearProgress * 100)}%` }}
                      className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-black/80 text-[var(--facet-accent)] shadow-[0_0_24px_rgba(205,255,77,0.75)]"
                    >
                      <Scissors className="h-4 w-4" />
                    </motion.div>
                  </div>

                  {/* Floating hint pill */}
                  {tearProgress < 0.08 && (
                    <div className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/20 bg-black/75 px-3 py-1 text-[10px] font-mono-score font-bold tracking-widest uppercase text-white shadow-lg backdrop-blur-md">
                      Slice across top seal →
                    </div>
                  )}
                </div>
              </div>

              {/* Clean Pocket-Style Action Button */}
              <div className="mt-2 flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={triggerAutoSlice}
                  className="facet-btn-primary inline-flex items-center gap-2 rounded-full px-7 py-3 text-sm font-bold shadow-[0_0_32px_rgba(205,255,77,0.38)] hover:scale-[1.03] active:scale-[0.98] transition"
                >
                  <Sparkles className="h-4 w-4" />
                  Tear Open Pack
                </button>
                <span className="text-[11px] font-mono-score text-white/50">
                  Drag across the foil seam or tap to slice
                </span>
              </div>
            </motion.div>
          )}

          {/* STAGE 2: DRAMATIC RARITY LIGHT BURST (WITH FAKE-OUT SUPPORT) */}
          {phase === 'burst' && (
            <motion.div
              key="burst"
              initial={{ opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1.15 }}
              exit={{ opacity: 0, scale: 1.5 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="relative flex flex-col items-center justify-center text-center"
            >
              <motion.div
                animate={{ rotate: 360, scale: [0.95, 1.18, 1] }}
                transition={{ duration: 1.2, ease: 'easeOut' }}
                className="h-64 w-64 rounded-full blur-2xl"
                style={{
                  background:
                    leakRarity === 5
                      ? 'conic-gradient(from 0deg, #facc15, #fef08a, #d4ff4d, #f59e0b, #facc15)'
                      : leakRarity === 4
                        ? 'conic-gradient(from 0deg, #c084fc, #818cf8, #e9d5ff, #a855f7, #c084fc)'
                        : 'conic-gradient(from 0deg, #60a5fa, #38bdf8, #bae6fd, #3b82f6, #60a5fa)',
                }}
              />
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="absolute flex flex-col items-center gap-2"
              >
                <span
                  className={`rounded-full border px-4 py-1.5 font-mono-score text-xs font-extrabold tracking-widest uppercase shadow-2xl ${
                    leakRarity === 5
                      ? 'border-amber-200 bg-amber-400/25 text-amber-100'
                      : leakRarity === 4
                        ? 'border-violet-200 bg-violet-400/25 text-violet-100'
                        : 'border-sky-200 bg-sky-400/25 text-sky-100'
                  }`}
                >
                  {leakRarity === 5
                    ? '★★★★★ CROWN GOLD PULL'
                    : leakRarity === 4
                      ? '★★★★ HOLO RARE INSIDE'
                      : '★★★ PACK OPENED'}
                </span>
              </motion.div>
            </motion.div>
          )}

          {/* STAGE 3: POKÉMON TCG POCKET STACKED DECK CARD REVEAL */}
          {phase === 'reveal' && activeCard && (
            <motion.div
              key="reveal-stage"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="flex flex-col items-center justify-center gap-5 w-full max-w-md"
            >
              {/* Stacked Deck Container: remaining cards visibly peek behind with glowing rarity edges! */}
              <div className="relative flex items-center justify-center pt-2 pb-2">
                {/* Back deck cards (peek offset so user sees upcoming Gold/Purple foil edges!) */}
                {remainingDeck
                  .slice()
                  .reverse()
                  .map((peekCard, revIdx) => {
                    const depth = remainingDeck.length - revIdx;
                    const edgeColor =
                      peekCard.rarity === 5
                        ? 'border-amber-300 shadow-[0_0_24px_rgba(250,204,21,0.55)] bg-amber-950/80'
                        : peekCard.rarity === 4
                          ? 'border-violet-300 shadow-[0_0_16px_rgba(178,154,255,0.4)] bg-violet-950/80'
                          : 'border-sky-400/50 bg-[#101628]/90';
                    return (
                      <div
                        key={peekCard.id}
                        aria-hidden="true"
                        style={{
                          transform: `translate(${depth * 10}px, ${depth * 7}px) scale(${1 - depth * 0.03})`,
                          zIndex: 10 - depth,
                        }}
                        className={`pointer-events-none absolute aspect-[2.5/3.5] w-[285px] sm:w-[320px] rounded-[24px] border-2 transition-all duration-300 ${edgeColor}`}
                      />
                    );
                  })}

                {/* Active Front 3D Holographic Trading Card (tap/flick to advance!) */}
                <AnimatePresence mode="popLayout">
                  <motion.div
                    key={activeCard.id}
                    initial={{ opacity: 0, scale: 0.92, y: 24, rotateY: -12 }}
                    animate={{ opacity: 1, scale: 1, y: 0, rotateY: 0 }}
                    exit={{ opacity: 0, x: -240, y: -40, rotate: -14 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                    className="relative z-20"
                  >
                    <HoloTradingCard
                      card={activeCard}
                      size="hero"
                      interactiveTilt
                      reducedMotion={isReduced}
                      showProfileLink
                      onClick={handleNextCard}
                    />
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Deck Progress & Next Card Bar */}
              <div className="flex items-center justify-between w-full max-w-[320px] gap-3">
                <div className="flex flex-col">
                  <span className="font-mono-score text-xs font-bold text-white/85">
                    Card {cardIndex + 1} / {cards.length}
                  </span>
                  <span className="text-[11px] text-white/45">
                    Tilt card to inspect holo · Tap for next
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleNextCard}
                  className="facet-btn-primary inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-bold shadow-lg"
                >
                  {cardIndex + 1 < cards.length ? 'Next Card' : 'Pack Results'}
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          )}

          {/* STAGE 4: POKÉMON TCG POCKET PACK RESULTS GRID */}
          {phase === 'summary' && (
            <motion.div
              key="summary"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              className="w-full max-w-5xl flex flex-col items-center gap-6 py-2"
            >
              <div className="text-center space-y-1">
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                  {batch.count === 1 ? 'Pack Pull Result' : '10-Pack Pull Summary'}
                </h2>
                <p className="text-xs sm:text-sm text-white/60">
                  Sorted by rarity — tap any card to inspect its 3D holo foil up close.
                </p>
              </div>

              <div
                className={
                  batch.count === 1
                    ? 'flex justify-center'
                    : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 sm:gap-4 w-full max-w-4xl'
                }
              >
                {sortedSummaryCards.map((card, idx) => (
                  <motion.div
                    key={card.id}
                    initial={isReduced ? false : { opacity: 0, y: 14, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ delay: isReduced ? 0 : idx * 0.025, duration: 0.24 }}
                    className={batch.count === 1 ? 'w-[285px] sm:w-[320px]' : ''}
                  >
                    <HoloTradingCard
                      card={card}
                      size={batch.count === 1 ? 'hero' : 'compact'}
                      interactiveTilt
                      reducedMotion={isReduced}
                      showProfileLink={batch.count === 1}
                      onClick={() => {
                        if (batch.count > 1) setInspectedCard(card);
                      }}
                    />
                  </motion.div>
                ))}
              </div>

              {/* Pocket Bottom Dock Actions */}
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
        </AnimatePresence>
      </div>

      {/* 3D HOLO CARD INSPECTOR LIGHTBOX (Tap any card in 10-Pull Results!) */}
      <AnimatePresence>
        {inspectedCard && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setInspectedCard(null)}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/80 backdrop-blur-lg p-4"
          >
            <motion.div
              initial={{ scale: 0.9, y: 16 }}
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
