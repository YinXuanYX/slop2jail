import type { ReactNode } from 'react';
import { avatarStyleColor, type AvatarStyle, type FacetAvatarSpec } from '../lib/avatar';

const ink = '#2C1932';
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
  curtains: 'M19 49Q12 19 35 12Q46 7 51 13Q63 7 76 20Q85 31 80 49L74 43L71 34Q57 36 51 19Q49 33 35 37L40 29Q28 36 26 45Z',
  fade: 'M21 44L22 26Q26 12 45 13Q67 6 77 22L79 44L72 31Q47 25 28 32Z',
  songkok: 'M19 35L21 13Q49 4 79 13L81 35Q50 28 19 35Z',
  bald: '',
  bob: 'M17 49Q14 22 31 14Q45 6 66 13Q85 20 83 52L77 69L70 63L74 41Q64 25 49 22Q38 35 26 42L29 64L21 70Z',
  bangs: 'M18 50Q13 16 39 10Q61 4 77 22Q86 32 82 51L75 45V34L66 39L65 28L54 39L54 28L43 39L43 28L32 39L26 35L25 49Z',
  waves: 'M16 50Q12 27 29 16Q44 5 61 12Q88 17 84 48L76 55L73 40Q67 30 52 24Q44 19 43 17Q39 35 25 42L27 54Z',
  ponytail: 'M20 47Q15 22 32 13Q50 4 69 15Q84 23 80 46L74 43L71 32Q57 27 51 17Q41 31 27 39L26 47Z',
  pigtails: 'M19 45Q16 21 32 13Q48 6 50 13Q58 6 71 15Q85 25 81 45L74 42L69 30Q57 27 50 18Q44 29 30 32L26 43Z',
  braids: 'M20 45Q17 22 35 13Q48 7 50 13Q60 6 72 15Q84 26 80 45L74 40Q64 32 50 17Q39 31 26 40Z',
  sidebraid: 'M19 46Q14 22 32 12Q53 3 71 16Q86 29 80 48L72 43L69 34Q45 34 34 20Q32 37 25 43Z',
  spacebuns: 'M20 44Q16 20 36 13Q50 11 63 13Q83 20 80 44L73 40Q60 32 50 20Q40 33 27 40Z',
  pixie: 'M20 43Q15 21 35 13L31 8L48 11L61 5L60 14Q81 16 82 38L76 45L73 34Q53 41 33 25L27 35Z',
};

const BACK_HAIR_PATHS: Record<string, string> = {
  long: 'M18 32Q16 10 50 9Q84 10 82 32L86 86H14Z',
  bob: 'M16 35Q15 10 50 9Q85 10 84 35L85 64Q80 72 68 71H32Q20 71 15 64Z',
  bangs: 'M17 31Q15 8 50 8Q85 8 83 31L87 91Q69 86 50 89Q31 86 13 91Z',
  waves: 'M20 26Q17 8 50 8Q80 8 84 30Q91 39 85 49Q96 60 87 70Q97 81 85 93Q75 86 69 91L31 91Q25 86 15 93Q3 81 13 70Q4 60 15 49Q9 39 20 26Z',
  ponytail: 'M65 18Q73 3 88 10Q99 18 94 36Q90 58 82 78L73 61Q83 37 76 31Z',
  pigtails: 'M22 26Q7 16 8 37Q8 54 3 73Q16 78 25 60L32 33ZM78 26Q93 16 92 37Q92 54 97 73Q84 78 75 60L68 33Z',
};

function Braids({ kind, color }: { kind: string; color: string }) {
  if (kind !== 'braids' && kind !== 'sidebraid') return null;
  const sides = kind === 'braids' ? [1, -1] : [1];
  return (
    <g fill={color} stroke="#30282C" strokeOpacity=".33" strokeWidth="1">
      {sides.map((side) => (
        <g key={side} transform={side === -1 ? 'translate(100 0) scale(-1 1)' : undefined}>
          <path d="M76 44Q86 49 80 59Q89 64 83 73Q90 80 82 87L78 96L70 88Q65 82 72 75Q64 69 72 61Q64 54 70 47Z" />
          <path d="M72 59L82 64M72 74L82 79M73 87L82 87" fill="none" />
          <path d="M72 88L82 89L81 92L72 91Z" fill="#E5AA83" stroke="none" />
        </g>
      ))}
    </g>
  );
}

function Eyes({ kind }: { kind: string }) {
  return (
    <g stroke={ink} strokeWidth="1.9" strokeLinecap="round" fill="none">
      {[false, true].map((right) => (
        <g key={String(right)} transform={right ? 'translate(100 0) scale(-1 1)' : undefined}>
          <path d="M32 40Q36 38 40 40" strokeWidth="1.55" />
          {kind === 'happy' && <path d="M30 51Q35 41 40 51" />}
          {kind === 'sleepy' && <path d="M30 48Q35 54 40 48" />}
          {kind === 'dot' && <ellipse cx="35" cy="49" rx="2.6" ry="3.7" fill={ink} stroke="none" />}
          {kind === 'almond' && <path d="M29 49Q35 43 41 49Q35 54 29 49Z" fill={ink} />}
          {['round', 'sparkle', 'lash'].includes(kind) && (
            <>
              <ellipse cx="35" cy="49" rx="4.4" ry="5.9" fill="#534035" stroke="none" />
              <path d="M28 49C28 39 41 39 42 48" />
              <circle cx="33.5" cy="46" r={kind === 'sparkle' ? 2 : 1.1} fill="#fff7df" stroke="none" />
              {kind === 'sparkle' && <circle cx="37" cy="52" r="1.2" fill="white" stroke="none" />}
              {kind === 'lash' && <path d="M29 45L26 43M28 48L25 47" />}
            </>
          )}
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
    smirk: 'M42 69Q50 71 57 64',
    frown: 'M43 70Q50 63 57 70',
    kiss: 'M47 65Q55 63 51 68Q55 73 47 71',
    lipstick: 'M41 68Q47 62 50 66Q53 62 59 68Q50 77 41 68Z',
  };
  if (kind === 'grin') {
    return <path d="M42 65Q50 67 58 65Q56 74 50 74Q44 74 42 65Z" fill="#FFF9F2" stroke={ink} strokeWidth="1.5" />;
  }
  if (kind === 'laugh') {
    return (
      <g>
        <path d="M40 64Q50 68 60 64Q58 77 50 77Q42 77 40 64Z" fill="#773E42" />
        <path d="M41 65Q50 68 59 65L57 69H43Z" fill="#FFF9F2" />
        <path d="M46 75Q50 71 54 75Q50 78 46 75Z" fill="#EB929A" />
      </g>
    );
  }
  if (kind === 'tongue') {
    return (
      <g>
        <path d="M43 66Q50 72 57 66" stroke={ink} strokeWidth="2" strokeLinecap="round" fill="none" />
        <path d="M49 69H56V74Q52 79 49 74Z" fill="#F18B98" stroke="#A64C59" strokeWidth="1" />
      </g>
    );
  }
  if (kind === 'open') {
    return <ellipse cx="50" cy="68" rx="4.5" ry="4" fill="#773E42" />;
  }
  return <path d={paths[kind]} fill={kind === 'lipstick' ? '#D64E67' : kind === 'pout' ? '#B96767' : 'none'} stroke={ink} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />;
}

function Glasses({ kind }: { kind: string }) {
  if (kind === 'none') return null;
  const lenses: Record<string, ReactNode> = {
    round: <><circle cx="38" cy="48" r="9" /><circle cx="62" cy="48" r="9" /></>,
    square: <><rect x="28" y="40" width="20" height="16" rx="3" /><rect x="52" y="40" width="20" height="16" rx="3" /></>,
    'cat-eye': <><path d="M27 39L47 44Q49 58 36 56Q29 55 27 39Z" /><path d="M73 39L53 44Q51 58 64 56Q71 55 73 39Z" /></>,
    aviator: <><path d="M28 40Q39 38 48 43L45 54Q41 62 34 55Q29 52 28 40Z" /><path d="M72 40Q61 38 52 43L55 54Q59 62 66 55Q71 52 72 40Z" /><path d="M45 41H55" /></>,
    sunglasses: <><rect x="27" y="40" width="21" height="16" rx="4" fill="#30313D" /><rect x="52" y="40" width="21" height="16" rx="4" fill="#30313D" /><path d="M31 44L37 43M56 44L62 43" stroke="#B8C8DE" strokeOpacity=".7" strokeWidth="1.6" /></>,
  };
  return (
    <g fill="none" stroke={kind === 'aviator' ? '#B99756' : '#37313B'} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 43L29 45M71 45L78 43M47 47Q50 44 53 47" />
      {lenses[kind]}
    </g>
  );
}

function Accessory({ kind }: { kind: string }) {
  if (kind === 'none') return null;
  if (kind === 'flower') {
    return (
      <g transform="translate(76 29)" fill="#EE6B72" strokeWidth="1.2">
        {[0,72,144,216,288].map(angle => <ellipse key={angle} cy="-4" rx="3.7" ry="5" transform={`rotate(${angle})`} />)}
        <circle r="3" fill="#FFE38F" />
      </g>
    );
  }
  if (kind === 'clip') {
    return <path fill="#FFE287" strokeWidth="1.5" d="M23 22L26 27L32 28L28 32L29 38L23 35L18 38L19 32L15 28L21 27Z M78 25L80 29L85 30L81 33L82 38L78 35L73 38L74 33L71 30L76 29Z" />;
  }
  const cushion = kind === 'rose' ? '#D88791' : '#829DC8';
  return (
    <g fill={cushion}>
      <path d="M10 51C8 -11 92 -11 90 51H85C85 -2 15 -2 15 51Z" fill="#FCE4BB" />
      <path d="M36 8Q35 3 41 2Q50 1 59 2Q65 3 64 8Q50 6 36 8Z" />
      {[false,true].map(right => (
        <g key={String(right)} transform={right ? 'translate(100 0) scale(-1 1)' : undefined}>
          <rect x="7" y="37" width="9" height="25" rx="4" />
          <path d="M13 45C0 46 0 64 14 65Z" />
          <rect x="12" y="42" width="9" height="25" rx="4" transform="rotate(-6 16 54)" />
          <path d="M14 47V53" stroke="#FFEFE9" strokeWidth="1.4" />
        </g>
      ))}
    </g>
  );
}

export function PlayerPortrait({ style, palette, name, decorative }: {
  style: AvatarStyle;
  palette: FacetAvatarSpec;
  name: string;
  decorative?: boolean;
}) {
  const skin = avatarStyleColor('skin', style.skin);
  const hair = avatarStyleColor('hairColor', style.hairColor);
  const background = avatarStyleColor('background', style.background) || '#FFD8A5';
  const scarf = style.hair === 'shawl' || style.hair === 'tudung';
  const jacket = palette.primary === '#D1FF65' ? '#B7C79D' : palette.primary;
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" role="img" aria-label={decorative ? undefined : name}>
      <rect width="100" height="100" fill={background} />
      <g stroke={ink} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round">
        {BACK_HAIR_PATHS[style.hair] && <path d={BACK_HAIR_PATHS[style.hair]} fill={hair} />}
        {style.hair === 'bun' && <circle cx="64" cy="15" r="12" fill={hair} />}
        {style.hair === 'spacebuns' && <g fill={hair}><circle cx="25" cy="17" r="12" /><circle cx="75" cy="17" r="12" /></g>}
        <path d="M12 104Q14 83 35 81L65 81Q86 83 88 104" fill={jacket} />
        <path d="M37 80L63 80L66 102H34Z" fill="#F5CACE" />
        <path d="M40 68H60L61 88Q50 97 39 88Z" fill={skin} />
        <path d="M32 101L31 86Q23 85 24 75L41 78L37 102M68 101L69 86Q77 85 76 75L59 78L63 102" fill={jacket} />
        <path d="M28 79L37 81M72 79L63 81" fill="none" strokeWidth="1.4" />
        {scarf && <path d="M12 53C11 -7 89 -7 88 53L82 77L91 96Q51 112 9 96L18 77Z" fill={hair} />}
        <g transform="translate(-7 3) scale(1.14 .92)">
          {!scarf && <g fill={skin}><ellipse cx="22" cy="50" rx="6" ry="8" /><ellipse cx="78" cy="50" rx="6" ry="8" /></g>}
          <path d={FACE_PATHS[style.face]} fill={skin} />
          {scarf ? (
            <path d="M20 47Q15 10 50 10Q85 10 80 47Q71 30 50 24Q29 30 20 47Z" fill={hair} />
          ) : (
            <path d={HAIR_PATHS[style.hair]} fill={style.hair === 'songkok' ? '#272331' : hair} />
          )}
        </g>
        {scarf && <path d={style.hair === 'shawl' ? 'M20 62Q32 89 78 92M81 61Q70 78 48 84' : 'M19 62L50 94L81 62'} stroke="#FFF4DF" strokeOpacity=".5" fill="none" />}
        <Braids kind={style.hair} color={hair} />
        <Eyes kind={style.eyes} />
        {[30,70].map(x => (
          <g key={x} transform={`translate(${x} 58)`}>
            <ellipse rx="6.5" ry="5.5" fill="#EA7778" opacity=".36" stroke="none" />
            <path d="M-3 0L-1 -2M0 2L2 0" stroke="#CC545D" strokeWidth="1.45" />
          </g>
        ))}
        <path d={NOSE_PATHS[style.nose]} fill="none" strokeOpacity=".55" strokeWidth="1.45" />
        <g transform="translate(5 5) scale(.9 .88)"><Mouth kind={style.mouth} /></g>
        <Glasses kind={style.glasses} />
        <Accessory kind={style.accessory} />
      </g>
      <path fill="#FFF9E9" d="M13 20Q14 26 19 27Q14 28 13 34Q12 28 7 27Q12 26 13 20M85 67Q86 73 91 74Q86 75 85 81Q84 75 79 74Q84 73 85 67M27 81L29 85L33 87L29 88L27 93L26 88L22 87L26 85Z" />
    </svg>
  );
}
