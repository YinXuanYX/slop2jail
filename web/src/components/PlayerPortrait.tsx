import { avatarStyleColor, type AvatarStyle, type FacetAvatarSpec } from '../lib/avatar';

const FACE_PATHS: Record<string, string> = {
  round: 'M22 38Q22 16 50 16Q78 16 78 38V51Q78 77 50 80Q22 77 22 51Z',
  oval: 'M24 37Q24 15 50 15Q76 15 76 37L74 57Q70 78 50 82Q30 78 26 57Z',
  square: 'M22 37Q22 17 50 17Q78 17 78 37L76 62Q75 76 61 79H39Q25 76 24 62Z',
  heart: 'M20 36Q20 16 50 16Q80 16 80 36L75 55Q65 75 50 81Q35 75 25 55Z',
};

const HAIR_PATHS: Record<string, string> = {
  short: 'M20 47V33Q20 12 43 11L43 5L53 12L65 7L66 16Q82 21 81 45L74 43L71 32Q55 39 37 27L30 42Z',
  parted: 'M19 44Q15 21 34 13Q53 5 70 16Q84 23 81 46L73 43L70 31Q53 28 45 20Q36 40 23 43Z',
  curly: 'M19 44Q12 38 17 29Q10 19 22 16Q21 5 33 9Q42 1 51 9Q64 2 70 14Q84 13 84 26Q91 35 80 46L73 41Q72 29 65 29Q61 38 51 32Q43 40 35 30Q24 31 27 44Z',
  long: 'M18 49Q15 17 39 11Q54 6 67 14Q86 23 82 49L75 46V34Q61 28 51 18Q39 35 26 41L25 49Z',
  bun: 'M20 44Q16 19 37 13Q50 9 63 13Q81 19 80 44L73 40Q62 36 50 21Q37 36 27 40Z',
  buzz: 'M21 38Q21 14 50 14Q79 14 79 38L75 34Q67 23 50 23Q33 23 25 34Z',
  bald: '',
};

function Eyes({ kind }: { kind: string }) {
  return (
    <g fill="#30282C" stroke="#30282C" strokeWidth="2.4" strokeLinecap="round">
      {[38, 62].map((x) => (
        <g key={x} transform={`translate(${x} 48)`}>
          {kind === 'happy' ? <path d="M-4 1Q0 -5 4 1" fill="none" /> :
            kind === 'sleepy' ? <path d="M-4 -1Q0 3 4 -1" fill="none" /> :
            kind === 'almond' ? <ellipse rx="4" ry="2.4" stroke="none" /> :
            kind === 'round' ? <><circle r="3.8" stroke="none" /><circle cx="1" cy="-1" r="1" fill="#fff" stroke="none" /></> :
            <circle r="2.7" stroke="none" />}
        </g>
      ))}
    </g>
  );
}

const NOSE_PATHS: Record<string, string> = {
  button: 'M47 58Q50 60 53 58',
  straight: 'M50 51L48 59L53 59',
  wide: 'M45 58Q50 63 55 58',
  pointed: 'M50 52L47 60L54 59',
};

function Mouth({ kind }: { kind: string }) {
  const paths: Record<string, string> = {
    smile: 'M43 66Q50 73 57 66',
    neutral: 'M45 68H55',
    pout: 'M45 68Q48 65 50 68Q52 65 55 68Q50 71 45 68Z',
  };
  if (kind === 'grin') {
    return <path d="M42 65Q50 67 58 65Q56 74 50 74Q44 74 42 65Z" fill="#FFF9F2" stroke="#7B3E3F" strokeWidth="1.5" />;
  }
  if (kind === 'open') {
    return <ellipse cx="50" cy="68" rx="4.5" ry="4" fill="#773E42" />;
  }
  return <path d={paths[kind]} fill={kind === 'pout' ? '#B96767' : 'none'} stroke="#7B3E3F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />;
}

export function PlayerPortrait({ style, palette, name, decorative }: {
  style: AvatarStyle;
  palette: FacetAvatarSpec;
  name: string;
  decorative?: boolean;
}) {
  const skin = avatarStyleColor('skin', style.skin);
  const hair = avatarStyleColor('hairColor', style.hairColor);
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" role="img" aria-label={decorative ? undefined : name}>
      <rect width="100" height="100" fill={palette.deep} />
      <circle cx="50" cy="49" r="42" fill={palette.primary} opacity=".12" />
      <path d="M0 75L100 36V100H0Z" fill={palette.mid} opacity=".23" />
      {style.hair === 'long' && <path d="M18 32Q16 10 50 9Q84 10 82 32L86 86H14Z" fill={hair} />}
      {style.hair === 'bun' && <circle cx="64" cy="13" r="12" fill={hair} />}
      <path d="M11 100Q12 83 35 79H65Q88 83 89 100Z" fill={palette.primary} />
      <path d="M39 70H61V82Q50 92 39 82Z" fill={skin} />
      <path d="M39 74Q50 82 61 74V79Q50 87 39 79Z" fill="#40282A" opacity=".17" />
      <ellipse cx="22" cy="50" rx="5.5" ry="8" fill={skin} />
      <ellipse cx="78" cy="50" rx="5.5" ry="8" fill={skin} />
      <path d={FACE_PATHS[style.face]} fill={skin} />
      <path d={HAIR_PATHS[style.hair]} fill={hair} />
      <Eyes kind={style.eyes} />
      <path d={NOSE_PATHS[style.nose]} stroke="#75453C" strokeOpacity=".7" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="32" cy="59" r="4" fill="#E97274" opacity=".22" />
      <circle cx="68" cy="59" r="4" fill="#E97274" opacity=".22" />
      <Mouth kind={style.mouth} />
    </svg>
  );
}
