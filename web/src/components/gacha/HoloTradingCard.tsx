import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Sparkles, Star } from 'lucide-react';
import { Avatar } from '../Avatar';
import { GenderIcon } from '../GenderIcon';

export type GachaRarity = 1 | 2 | 3 | 4 | 5;

export interface HoloCardData {
  id: string;
  rarity: GachaRarity;
  itemType: 'profile' | 'keepsake';
  profileId?: string;
  name: string;
  gender?: string;
  subtitle?: string;
  avatarSeed?: string;
  avatarUrl?: string;
  overallMarks?: number;
  attributeAverages?: Record<string, number>;
  isNew?: boolean;
  constellation?: number;
  copies?: number;
  wasGuaranteed?: boolean;
  wasRateUp?: boolean;
  serialCode?: string;
}

interface HoloTradingCardProps {
  card: HoloCardData;
  size?: 'hero' | 'compact';
  interactiveTilt?: boolean;
  reducedMotion?: boolean;
  onClick?: () => void;
  showProfileLink?: boolean;
  className?: string;
}

const ATTR_ORDER = [
  { key: 'looks', label: 'LOOKS' },
  { key: 'competence', label: 'COMP' },
  { key: 'real', label: 'REAL' },
  { key: 'humble', label: 'HUMBLE' },
  { key: 'normality', label: 'NORM' },
] as const;

const RARITY_THEMES: Record<
  GachaRarity,
  {
    outerFrame: string;
    innerSurface: string;
    artWindow: string;
    starColor: string;
    ptsPill: string;
    ptsText: string;
    barGrad: string;
    radarStroke: string;
    radarFill: string;
    tierLabel: string;
    badgeBg: string;
  }
> = {
  5: {
    outerFrame: 'bg-gradient-to-br from-[#fff5b8] via-[#facc15] to-[#b45309] shadow-[0_0_50px_rgba(250,204,21,0.42)]',
    innerSurface: 'bg-gradient-to-b from-[#241b08] via-[#13111c] to-[#1f1707]',
    artWindow: 'border-amber-300/65 bg-gradient-to-br from-amber-500/25 via-[#181326] to-lime-400/20',
    starColor: 'text-amber-300 fill-amber-300',
    ptsPill: 'border-amber-300/70 bg-amber-400/15 text-amber-200',
    ptsText: 'text-amber-300',
    barGrad: 'from-amber-400 to-lime-300',
    radarStroke: '#facc15',
    radarFill: 'rgba(250, 204, 21, 0.30)',
    tierLabel: 'CROWN GOLD',
    badgeBg: 'border-amber-300/50 bg-amber-400/15 text-amber-200',
  },
  4: {
    outerFrame: 'bg-gradient-to-br from-[#ede9fe] via-[#a78bfa] to-[#4c1d95] shadow-[0_0_36px_rgba(167,139,250,0.34)]',
    innerSurface: 'bg-gradient-to-b from-[#1f1638] via-[#121222] to-[#1a1330]',
    artWindow: 'border-violet-300/55 bg-gradient-to-br from-violet-500/25 via-[#151326] to-cyan-400/15',
    starColor: 'text-violet-300 fill-violet-300',
    ptsPill: 'border-violet-300/60 bg-violet-400/15 text-violet-200',
    ptsText: 'text-violet-300',
    barGrad: 'from-violet-400 to-sky-300',
    radarStroke: '#c084fc',
    radarFill: 'rgba(192, 132, 252, 0.30)',
    tierLabel: 'PRISM VIOLET',
    badgeBg: 'border-violet-300/45 bg-violet-400/15 text-violet-200',
  },
  3: {
    outerFrame: 'bg-gradient-to-br from-[#bae6fd] via-[#38bdf8] to-[#1e3a8a] shadow-[0_0_24px_rgba(56,189,248,0.26)]',
    innerSurface: 'bg-gradient-to-b from-[#101e38] via-[#0e1424] to-[#101a2e]',
    artWindow: 'border-sky-300/45 bg-gradient-to-br from-sky-500/20 via-[#0f172a] to-indigo-500/15',
    starColor: 'text-sky-300 fill-sky-300',
    ptsPill: 'border-sky-300/50 bg-sky-400/15 text-sky-200',
    ptsText: 'text-sky-300',
    barGrad: 'from-sky-400 to-cyan-300',
    radarStroke: '#38bdf8',
    radarFill: 'rgba(56, 189, 248, 0.26)',
    tierLabel: 'COBALT RARE',
    badgeBg: 'border-sky-300/40 bg-sky-400/15 text-sky-200',
  },
  2: {
    outerFrame: 'bg-gradient-to-br from-[#a7f3d0] via-[#34d399] to-[#065f46] shadow-[0_0_20px_rgba(52,211,153,0.22)]',
    innerSurface: 'bg-gradient-to-b from-[#0d241d] via-[#0d1717] to-[#0c1f1a]',
    artWindow: 'border-emerald-300/40 bg-gradient-to-br from-emerald-500/18 via-[#0e1b18] to-teal-500/12',
    starColor: 'text-emerald-300 fill-emerald-300',
    ptsPill: 'border-emerald-300/45 bg-emerald-400/15 text-emerald-200',
    ptsText: 'text-emerald-300',
    barGrad: 'from-emerald-400 to-teal-300',
    radarStroke: '#34d399',
    radarFill: 'rgba(52, 211, 153, 0.24)',
    tierLabel: 'EMERALD',
    badgeBg: 'border-emerald-300/35 bg-emerald-400/12 text-emerald-200',
  },
  1: {
    outerFrame: 'bg-gradient-to-br from-[#e2e8f0] via-[#94a3b8] to-[#334155] shadow-[0_0_14px_rgba(148,163,184,0.16)]',
    innerSurface: 'bg-gradient-to-b from-[#1a1f2b] via-[#12151e] to-[#171b26]',
    artWindow: 'border-slate-300/30 bg-gradient-to-br from-slate-400/12 via-[#121620] to-slate-500/10',
    starColor: 'text-slate-300 fill-slate-300',
    ptsPill: 'border-slate-300/40 bg-slate-400/15 text-slate-200',
    ptsText: 'text-slate-300',
    barGrad: 'from-slate-300 to-slate-400',
    radarStroke: '#94a3b8',
    radarFill: 'rgba(148, 163, 184, 0.22)',
    tierLabel: 'SLATE COMMON',
    badgeBg: 'border-slate-300/35 bg-slate-400/12 text-slate-200',
  },
};

function MiniRadar({ averages, rarity }: { averages?: Record<string, number>; rarity: GachaRarity }) {
  if (!averages) return null;
  const cx = 36;
  const cy = 36;
  const maxR = 26;
  const points = ATTR_ORDER.map((a, idx) => {
    const val = Math.max(0, Math.min(100, averages[a.key] ?? 50));
    const angle = -Math.PI / 2 + (idx * Math.PI * 2) / 5;
    const r = (val / 100) * maxR;
    return `${(cx + Math.cos(angle) * r).toFixed(1)},${(cy + Math.sin(angle) * r).toFixed(1)}`;
  }).join(' ');

  const outer = ATTR_ORDER.map((_, idx) => {
    const angle = -Math.PI / 2 + (idx * Math.PI * 2) / 5;
    return `${(cx + Math.cos(angle) * maxR).toFixed(1)},${(cy + Math.sin(angle) * maxR).toFixed(1)}`;
  }).join(' ');

  const theme = RARITY_THEMES[rarity];

  return (
    <svg width="72" height="72" viewBox="0 0 72 72" className="shrink-0">
      <polygon points={outer} fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
      <polygon points={points} fill={theme.radarFill} stroke={theme.radarStroke} strokeWidth="1.75" />
    </svg>
  );
}

export const HoloTradingCard: React.FC<HoloTradingCardProps> = ({
  card,
  size = 'hero',
  interactiveTilt = true,
  reducedMotion = false,
  onClick,
  showProfileLink = false,
  className = '',
}) => {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  const canTilt = interactiveTilt && !reducedMotion;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canTilt) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const maxDeg = size === 'hero' ? 16 : 11;
    setTilt({
      rx: (0.5 - py) * maxDeg * 2,
      ry: (px - 0.5) * maxDeg * 2,
      gx: px * 100,
      gy: py * 100,
      active: true,
    });
  };

  const handlePointerLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  };

  const theme = RARITY_THEMES[card.rarity] || RARITY_THEMES[1];
  const is5 = card.rarity === 5;
  const is4 = card.rarity === 4;

  const topAttrs = card.attributeAverages
    ? ATTR_ORDER.map((a) => ({ label: a.label, val: card.attributeAverages?.[a.key] ?? 0 }))
        .sort((a, b) => b.val - a.val)
        .slice(0, 2)
    : [];

  const cardTransform = canTilt
    ? {
        transform: `perspective(1000px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) scale(${tilt.active ? 1.025 : 1})`,
        transition: tilt.active ? 'transform 80ms ease-out' : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
      }
    : undefined;

  if (size === 'compact') {
    return (
      <div
        role={onClick ? 'button' : undefined}
        tabIndex={onClick ? 0 : undefined}
        onClick={onClick}
        onKeyDown={(e) => {
          if (onClick && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onClick();
          }
        }}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={cardTransform}
        className={`group relative aspect-[2.5/3.5] w-full rounded-[16px] p-[2.5px] select-none will-change-transform ${theme.outerFrame} ${onClick ? 'cursor-pointer' : ''} ${className}`}
      >
        <div className={`relative h-full w-full rounded-[13.5px] overflow-hidden flex flex-col justify-between p-2.5 ${theme.innerSurface}`}>
          <div
            className="pointer-events-none absolute inset-0 z-20 transition-opacity duration-200"
            style={{
              opacity: tilt.active ? (is5 ? 0.65 : is4 ? 0.5 : 0.32) : is5 ? 0.22 : is4 ? 0.14 : 0.06,
              background: is5
                ? `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,250,205,0.75), rgba(250,204,21,0.22) 32%, rgba(168,85,247,0.18) 58%, transparent 78%)`
                : is4
                  ? `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.65), rgba(192,132,252,0.26) 35%, rgba(56,189,248,0.16) 62%, transparent 80%)`
                  : `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.42), transparent 65%)`,
              mixBlendMode: 'screen',
            }}
          />

          <div className="relative z-10 flex items-center justify-between gap-1">
            <div className="flex items-center gap-0.5">
              {Array.from({ length: card.rarity }).map((_, i) => (
                <Star key={i} className={`h-2.5 w-2.5 ${theme.starColor}`} />
              ))}
            </div>
            {card.isNew ? (
              <span className="rounded-full bg-[var(--facet-accent)] px-1.5 py-0.5 text-[11px] font-extrabold text-[#0b0b10] leading-none">
                NEW
              </span>
            ) : card.constellation !== undefined ? (
              <span className="rounded-full bg-white/15 border border-white/20 px-1.5 py-0.5 text-[11px] font-mono-score font-bold text-white leading-none">
                C{card.constellation}
              </span>
            ) : null}
          </div>

          <div className={`relative z-10 my-1.5 flex-1 rounded-xl border flex flex-col items-center justify-center overflow-hidden ${theme.artWindow}`}>
            <Avatar
              name={card.name}
              seed={card.avatarSeed || card.name}
              emblem={card.itemType === 'keepsake'}
              avatarUrl={card.avatarUrl}
              hasAvatar={Boolean(card.avatarUrl)}
              className="!aspect-square !h-auto !w-[78%]"
            />
          </div>

          <div className="relative z-10 text-center space-y-0.5">
            <div className="truncate font-display text-xs font-bold text-white leading-tight">
              {card.name}{' '}<GenderIcon gender={card.gender} />
            </div>
            <div className={`font-mono-score text-xs font-bold leading-tight ${theme.ptsText}`}>
              {card.overallMarks !== undefined ? `${card.overallMarks.toFixed(1)} PTS` : 'KEEPSAKE'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={onClick}
      style={cardTransform}
      className={`relative aspect-[2.5/3.5] w-[285px] sm:w-[320px] rounded-[24px] p-[5px] select-none will-change-transform ${theme.outerFrame} ${onClick ? 'cursor-pointer' : ''} ${className}`}
    >
      <div className={`relative h-full w-full rounded-[19px] overflow-hidden flex flex-col p-3.5 ${theme.innerSurface}`}>
        {(is5 || is4 || card.rarity === 3) && (
          <div
            className="pointer-events-none absolute inset-0 z-20 transition-opacity duration-200"
            style={{
              opacity: tilt.active ? (is5 ? 0.55 : is4 ? 0.42 : 0.25) : is5 ? 0.24 : is4 ? 0.14 : 0.08,
              backgroundImage: `linear-gradient(${115 + (tilt.gx - 50) * 1.1}deg, transparent 10%, rgba(255,215,0,0.42) 28%, rgba(56,189,248,0.42) 45%, rgba(217,70,239,0.42) 62%, rgba(190,242,100,0.35) 78%, transparent 92%)`,
              mixBlendMode: 'color-dodge',
            }}
          />
        )}

        <div
          className="pointer-events-none absolute inset-0 z-20"
          style={{
            opacity: tilt.active ? 0.68 : 0.16,
            background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.65), rgba(255,255,255,0.10) 28%, transparent 62%)`,
            mixBlendMode: 'screen',
          }}
        />

        <div className="relative z-10 flex items-center justify-between gap-2 pb-2">
          <div className="min-w-0">
            <div className="flex items-center gap-0.5 mb-0.5">
              {Array.from({ length: card.rarity }).map((_, i) => (
                <Star key={i} className={`h-3.5 w-3.5 ${theme.starColor}`} />
              ))}
              {card.wasRateUp && (
                <span className="ml-1.5 rounded bg-amber-400/25 border border-amber-300/50 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-200">
                  Rate-Up
                </span>
              )}
              {card.wasGuaranteed && (
                <span className="ml-1 rounded bg-emerald-400/20 border border-emerald-300/45 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                  Guaranteed
                </span>
              )}
            </div>
            <h3 className="truncate font-display text-lg sm:text-xl font-extrabold tracking-tight text-white leading-tight">
              {card.name}{' '}<GenderIcon gender={card.gender} />
            </h3>
          </div>

          {card.overallMarks !== undefined ? (
            <div className={`shrink-0 rounded-xl px-2.5 py-1 border text-right ${theme.ptsPill}`}>
              <div className="text-[11px] font-mono-score uppercase tracking-widest opacity-80 leading-none">
                PTS
              </div>
              <div className="font-mono-score text-lg font-extrabold leading-tight">
                {card.overallMarks.toFixed(1)}
              </div>
            </div>
          ) : (
            <span className={`shrink-0 rounded-lg border px-2 py-1 text-xs font-mono-score font-bold ${theme.badgeBg}`}>
              {card.rarity}★ ITEM
            </span>
          )}
        </div>

        <div className={`relative z-10 flex-1 rounded-2xl border-2 overflow-hidden flex items-center justify-center ${theme.artWindow}`}>
          <div
            className="pointer-events-none absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                'radial-gradient(circle at 50% 50%, rgba(255,255,255,0.20) 0%, transparent 56%), repeating-conic-gradient(from 0deg, rgba(255,255,255,0.07) 0deg 15deg, transparent 15deg 30deg)',
              transform: canTilt
                ? `translate(${(tilt.ry * -0.5).toFixed(1)}px, ${(tilt.rx * 0.5).toFixed(1)}px)`
                : undefined,
            }}
          />

          <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1">
            {card.isNew && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--facet-accent)] px-2 py-0.5 text-xs font-extrabold text-[#0b0b10] shadow">
                <Sparkles className="h-2.5 w-2.5" />
                NEW
              </span>
            )}
            {card.constellation !== undefined && (
              <span className="rounded-full bg-black/65 border border-white/25 px-2 py-0.5 text-xs font-mono-score font-bold text-white backdrop-blur-sm">
                C{card.constellation}
              </span>
            )}
          </div>

          <div
            className="relative z-10"
            style={{
              transform: canTilt
                ? `translate(${(tilt.ry * 0.55).toFixed(1)}px, ${(tilt.rx * -0.55).toFixed(1)}px)`
                : undefined,
              transition: tilt.active ? 'transform 80ms ease-out' : 'transform 350ms ease-out',
            }}
          >
            <Avatar
              name={card.name}
              seed={card.avatarSeed || card.name}
              emblem={card.itemType === 'keepsake'}
              avatarUrl={card.avatarUrl}
              hasAvatar={Boolean(card.avatarUrl)}
              className="!size-44 sm:!size-52"
            />
          </div>
        </div>

        <div className="relative z-10 mt-2.5 rounded-xl border border-white/10 bg-black/45 p-2.5">
          {card.itemType === 'profile' && topAttrs.length > 0 ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex-1 space-y-1.5 min-w-0">
                {topAttrs.map((attr) => (
                  <div key={attr.label} className="space-y-0.5">
                    <div className="flex items-center justify-between text-xs font-mono-score">
                      <span className="text-white/70 font-semibold">{attr.label}</span>
                      <span className={`${theme.ptsText} font-bold`}>{attr.val.toFixed(1)}</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${theme.barGrad}`}
                        style={{ width: `${Math.max(4, Math.min(100, attr.val))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <MiniRadar averages={card.attributeAverages} rarity={card.rarity} />
            </div>
          ) : (
            <p className="text-xs text-white/75 leading-relaxed text-center py-1">
              {card.subtitle || 'FACET Series Collectible Keepsake'}
            </p>
          )}
        </div>

        <div className="relative z-10 mt-2 flex items-center justify-between text-xs font-mono-score text-white/55">
          <span>
            {card.serialCode || (card.itemType === 'profile' ? 'FACET · PROFILE' : 'FACET · KEEPSAKE')}
          </span>
          {showProfileLink && card.profileId ? (
            <Link
              to={`/profiles/${card.profileId}`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 text-[var(--facet-accent)] hover:underline font-semibold"
            >
              Profile
              <ExternalLink className="h-3 w-3" />
            </Link>
          ) : (
            <span>{theme.tierLabel}</span>
          )}
        </div>
      </div>
    </div>
  );
};
