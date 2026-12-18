import { useMemo, useState } from 'react';
import { buildAvatarSpec } from '../lib/avatar';

interface AvatarProps {
  seed: string;
  name: string;
  avatarUrl?: string;
  hasAvatar?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-8 h-8 text-xs rounded-lg',
  sm: 'w-10 h-10 text-xs rounded-xl',
  md: 'w-14 h-14 text-base rounded-2xl',
  lg: 'w-20 h-20 text-xl rounded-2xl',
  xl: 'w-28 h-28 text-2xl rounded-3xl',
};

export function Avatar({ seed, name, avatarUrl, hasAvatar, size = 'md', className = '' }: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const spec = useMemo(() => buildAvatarSpec(seed, name), [seed, name]);
  const showImage = Boolean(hasAvatar && avatarUrl && !imgFailed);

  return (
    <div
      className={`relative shrink-0 overflow-hidden border border-[var(--facet-border)] bg-[var(--facet-surface-elevated)] ${SIZE_CLASSES[size]} ${className}`}
      aria-label={`${name} avatar`}
    >
      {showImage ? (
        <img
          src={avatarUrl}
          alt={name}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <svg viewBox="0 0 100 100" className="h-full w-full" role="img" aria-label={name}>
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
