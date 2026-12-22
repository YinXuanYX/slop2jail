import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Star } from 'lucide-react';
import { Avatar } from '../Avatar';
import { GenderIcon } from '../GenderIcon';

import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import './HoloTradingCard.css';

export type GachaRarity = 1 | 2 | 3 | 4 | 5;

export interface HoloCardData {
  id: string;
  rarity: GachaRarity;
  itemType: 'profile' | 'keepsake';
  profileId?: string;
  name: string;
  gender?: string;
  category?: string;
  ratingCount?: number;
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

const statistics = [
  ['looks', 'LKS'], ['competence', 'CMP'], ['real', 'REL'],
  ['humble', 'HMB'], ['normality', 'NRM'], ['overall', 'OVR'],
] as const;

const tiers = {
  1: 'Common', 2: 'Emerald', 3: 'Rare', 4: 'Holo', 5: 'Icon',
};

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
    if (!canTilt || (onClick && e.pointerType === 'touch')) return;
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

  const keepsake = card.itemType === 'keepsake';
  const compact = size === 'compact';
  const rating = card.overallMarks?.toFixed(1) ?? '–';
  const badge = card.isNew ? 'New' : card.constellation !== undefined ? `C${card.constellation}` : null;
  const nameLength = Array.from(card.name).reduce((n, ch) => n + (ch.charCodeAt(0) > 255 ? 2 : 1), 0);

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={onClick ? `${card.name}, ${card.rarity} stars, ${keepsake ? 'keepsake' : rating}` : undefined}
      data-rarity={card.rarity}
      data-size={size}
      onClick={onClick}
      onKeyDown={(e) => {
        if (onClick && e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onPointerCancel={handlePointerLeave}
      style={canTilt ? {
        transform: `perspective(950px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
        transition: tilt.active ? 'transform 80ms ease-out' : 'transform 420ms cubic-bezier(.22,1,.36,1)',
      } : undefined}
      className={`holo-card ${className}`}
    >
      <div className="holo-face">
        <div className="holo-engraving" />
        <svg aria-hidden="true" viewBox="0 0 100 140" className="holo-inlay" fill="none" stroke="currentColor">
          <path strokeWidth=".45" d="M4 15 15 4M85 4l11 11M4 125l11 11M85 136l11-11" />
          <path strokeWidth=".28" d="M4 17 17 4M83 4l13 13M4 123l13 13M83 136l13-13" />
          <path fill="currentColor" stroke="none" d="m50 6 4.5 3.3-1.7 5.3h-5.6l-1.7-5.3Z" />
          <path strokeWidth=".55" className="holo-monogram" d="M49 13V9h3m-3 2h2.3" />
          <path strokeWidth=".3" d="M31 10.5h11m16 0h11M50 5l5.5 4-2.1 6.4h-6.8L44.5 9Z" />
        </svg>

        <div className={keepsake ? 'holo-emblem' : 'holo-portrait'}>
          <Avatar
            decorative cutout emblem={keepsake} name={card.name} seed={card.avatarSeed || card.name}
            avatarUrl={card.avatarUrl} hasAvatar={Boolean(card.avatarUrl)} size="xl"
          />
        </div>
        <div className={`holo-ranking ${keepsake ? 'holo-item' : ''}`}>
          {!keepsake && <strong style={{ fontSize: rating.length > 4 ? '13cqw' : '16cqw' }}>{rating}</strong>}
          <span className="holo-stars" aria-label={`${card.rarity} stars`}>
            {Array.from({ length: card.rarity }, (_, i) => <Star key={i} fill="currentColor" />)}
          </span>
          <span className="holo-tier">{tiers[card.rarity]}</span>
          {!keepsake && <>
            <span className="holo-category" title={card.category}>{card.category}</span>
            <GenderIcon gender={card.gender} />
          </>}
          {badge && <span className="holo-badge">{badge}</span>}
        </div>

        <div className="holo-name">
          <span title={card.name} style={{ fontSize: `${Math.max(compact ? 6.5 : 5, Math.min(10.6, 156 / nameLength))}cqw` }}>
            {card.name}
          </span>
        </div>
        {keepsake ? (
          <div className="holo-lore">
            <b>Keepsake</b>
            <span>{card.subtitle || 'FACET Series Collectible Keepsake'}</span>
          </div>
        ) : (
          <div className="holo-stats">
            {statistics.map(([key, label]) => (
              <div key={key} title={key}>
                <b>{key === 'overall' ? rating : card.attributeAverages?.[key]?.toFixed(1) ?? '–'}</b>
                {label}
              </div>
            ))}
          </div>
        )}
        {!compact && (
          <div className="holo-imprint">
            <span>{card.serialCode || 'FACET'}</span>
            {card.wasRateUp && <span>Rate-up</span>}
            {card.wasGuaranteed && <span>Guaranteed</span>}
            {showProfileLink && card.profileId ? (
              <Link to={`/profiles/${card.profileId}`} onClick={(e) => e.stopPropagation()}>
                Profile <ExternalLink size="1em" />
              </Link>
            ) : card.ratingCount !== undefined && <span>{card.ratingCount} ratings</span>}
          </div>
        )}
        {canTilt && (
          <div className="holo-glare" style={{
            opacity: tilt.active ? 0.24 + card.rarity * 0.04 : 0,
            background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, #fff, transparent 45%),
              linear-gradient(116deg, transparent ${tilt.gx - 32}%, #7affeb55 ${tilt.gx - 9}%,
              #fff6 ${tilt.gx}%, #ff99e955 ${tilt.gx + 8}%, transparent ${tilt.gx + 32}%)`,
          }} />
        )}
      </div>
    </div>
  );
};
