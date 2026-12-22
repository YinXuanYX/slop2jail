import { useMemo, useState } from 'react';
import { baseAvatarSeed, buildAvatarSpec, defaultAvatarStyle, readAvatarStyle, type AvatarStyle } from '../lib/avatar';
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
  const style = appearance ?? savedAppearance ?? defaultAvatarStyle(seed || name);
  const showImage = !appearance && !savedAppearance && hasAvatar && avatarUrl && avatarUrl !== failedUrl;

  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-[var(--facet-surface-elevated)] ${cutout ? '' : 'rounded-[4px] shadow-[0_0_0_1px_rgb(0_0_0/0.28)]'} ${SIZE_CLASSES[size]} ${className}`}
      aria-label={decorative ? undefined : `${name} avatar`}
      aria-hidden={decorative || undefined}
    >
      {showImage ? (
        <img
          key={avatarUrl}
          src={avatarUrl}
          alt={decorative ? '' : name}
          loading="lazy"
          onError={() => setFailedUrl(avatarUrl)}
          className="h-full w-full object-cover"
        />
      ) : !emblem ? (
        <PlayerPortrait cutout={cutout} style={style} palette={spec} name={name} decorative={decorative} />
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
