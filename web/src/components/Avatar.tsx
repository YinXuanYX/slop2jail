import { useMemo, useState } from 'react';
import { baseAvatarSeed, buildAvatarSpec, readAvatarStyle, type AvatarStyle } from '../lib/avatar';
import { PlayerPortrait } from './PlayerPortrait';

interface AvatarProps {
  seed: string;
  name: string;
  avatarUrl?: string;
  hasAvatar?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  decorative?: boolean;
  appearance?: AvatarStyle;
  cutout?: boolean;
  emblem?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-9 h-9 text-xs',
  sm: 'w-11 h-11 text-xs',
  md: 'w-16 h-16 text-base',
  lg: 'w-24 h-24 text-xl',
  xl: 'w-32 h-32 text-2xl',
};

export function Avatar({ seed, name, avatarUrl, hasAvatar, size = 'md', className = '', decorative = false, cutout, appearance, emblem = false }: AvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const spec = useMemo(() => buildAvatarSpec(baseAvatarSeed(seed), name), [seed, name]);
  const savedAppearance = useMemo(() => readAvatarStyle(seed), [seed]);
  const style = appearance ?? savedAppearance;
  const portrait = seed?.split('|player-v5|')[1];
  const imageUrl = portrait ? '/api/portraits/' + encodeURIComponent(portrait) : hasAvatar ? avatarUrl : undefined;
  const showImage = !style && imageUrl && imageUrl !== failedUrl;

  return (
    <div
      className={`relative shrink-0 overflow-hidden ${cutout ? '' : 'bg-[var(--facet-surface-elevated)] rounded-[4px] shadow-[0_0_0_1px_rgb(0_0_0/0.28)]'} ${SIZE_CLASSES[size]} ${className}`}
      aria-label={decorative ? undefined : `${name} avatar`}
      aria-hidden={decorative || undefined}
    >
      {showImage ? (
        <img
          key={imageUrl}
          style={portrait ? { imageRendering: 'pixelated' } : undefined}
          src={imageUrl}
          alt={decorative ? '' : name}
          loading="lazy"
          onError={() => setFailedUrl(imageUrl)}
          className="h-full w-full object-cover"
        />
      ) : !emblem && !style ? (
        <svg viewBox="0 0 32 32" shapeRendering="crispEdges" className="h-full w-full"
          role="img" aria-label={decorative ? undefined : name + ' has no avatar yet'}>
          {!cutout && <rect width="32" height="32" fill="#ACA8D6" />}
          {!cutout && <path fill="#CCC8EC" d="M3 4h2v2H3zM26 7h2v2h-2zM4 19h2v2H4zM27 22h2v2h-2z" />}
          <path fill="#302A49" d="M2 32v-3h2v-2h3v-2h5v-2h-2v-2H8v-4H7v-7h1V7h2V5h3V4h6v1h3v2h2v3h1v7h-1v4h-2v2h-2v2h5v2h3v2h2v3z" />
          <path fill="#4A4268" d="M9 11h1V8h2V7h8v1h2v3h1v6h-1v3h-2v2h-8v-2h-2v-3H9zM5 32v-2h2v-2h5v-1h8v1h5v2h2v2z" />
          <path fill="#FFF2D4" d="M11 10h2V9h6v1h2v5h-2v1h-2v1h-3v-3h2v-1h2v-2h-4v2h-3zM14 18h3v3h-3z" />
        </svg>
      ) : !emblem && style ? (
        <PlayerPortrait style={cutout ? { ...style, background: 'none' } : style} palette={spec} name={name} decorative={decorative} />
      ) : (
        <svg viewBox="0 0 100 100" className="h-full w-full" role="img" aria-label={decorative ? undefined : name}>
          <rect width="100" height="100" fill={spec.deep} />
          <g transform={`rotate(${spec.rotation} 50 50)`}>
            {spec.polygons.map((poly, idx) => (
              <polygon key={idx} points={poly.points} fill={poly.fill} fillOpacity={poly.opacity} />
            ))}
          </g>
          <polygon
            points="50,12 86,38 72,84 28,84 14,38"
            fill="none"
            stroke={spec.primary}
            strokeOpacity="0.4"
            strokeWidth="1.8"
          />
          <text
            x="50"
            y="57"
            textAnchor="middle"
            fill="#F8FAFC"
            fontFamily="Space Grotesk, sans-serif"
            fontWeight="700"
            fontSize="30"
            letterSpacing="0.04em"
          >
            {spec.initials}
          </text>
        </svg>
      )}
    </div>
  );
}
