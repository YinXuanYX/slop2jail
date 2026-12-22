import { avatarStyleColor, type AvatarFeature, type AvatarStyle } from './avatar';

// Left eyes, drawn from the outer corner to the bridge. The right eye mirrors
// the silhouette. Upper lids, sclera, iris, glint and lower shadow share a grid.
const eyes: Record<string, string> = {
  doe: '...######../..########./.#wwiiihhi#/#wwwiipphi#/#wwwippppi#/.wwwiappaiw/.swwiaaaaw./..sssssss..',
  siren: '##........./.########../..##iihhi##/...wwippiaw/....saaass.',
  dewy: '....####.../..########./.#wwihhhii#/#wwiihpphi#/#wwippppii#/.wwihpaahi./.swwiaaaiw./..sssssss..',
  kitten: '#........../.######..../.########../..#wiihhii#/.swwiippaiw/..swwiaaa../...ssssss..',
  dreamy: '..####...../.########../##wwiihhi##/.swwiipiiw./..swwaass..',
  peach: '.#........./..######.../.#########./##wwihhhii#/.wwwiippaiw/..ssiaaass.',
  puppy: '......####./....######./..##wiihii#/.#wwiipphi#/#wwwiippaiw/.swwiaaaiw./..ssssss...',
  crescent: '...######../..########./.#wwiihhii#/#wwiippaiiw/.sssaasss..',
  almond: '...#####.../.#########./##wwiihhi##/.wwwiipiiw./..wwiaaaiw./...ssssss..',
  round: '...#####.../..#######../.#wwiiiih#./#wwiippihh#/#wwiipppii#/.wwiippaii./..wwiaaai../...sssss...',
  hooded: '..#######../.#########./##wwiiphii#/.swwiaaaiw./..sssssss..',
  winged: '#........../.##..####../..########./###wwiihi##/.##wwippiww/..swwiaaai./...ssssss..',
  sleepy: '.#########./###########/.wwwiiphiw./..swiaaaiw./...ssssss..',
  gentle: '.....#####./...#######./..##wiihhi#/.##wwippii./##wwwiaaai./..sssssss..',
  focused: '########.../.##########/.#wwwiiphi#/.#wwwippii./..swwiaaai./...ssssss..',
  lash: '.#........./..##.####../#..#######./.###wwiihh#/#.#wwwipih#/.##wwwippi./..swwwiaai./...ssssss..',
  happy: '....####.../..########./.###....###/##.......##/.s.........',
  closed: '.#........#/..##....##./.#########./..#..#...../.....#.....',
  squint: '...#####.../..########./.##wwiihhi#/##wwwippii./..ssssssss.',
  dot: '....###..../....#h#..../....###..../....aaa....',
  sparkle: '...#####.../..#######../.#wwiihhi#./#wwihhhiii#/#wwipphpii#/.wwihaaaai./..wwiaaai../...sssss...',
};
// Half-width of each horizontal row from the cheekbones to the chin.
const jawlines: Record<string, number[]> = {
  petite:     [17,17,17,16,16,16,15,15,14,13,12,11,10,8,6,4],
  doll:       [20,20,20,20,20,19,19,18,17,16,15,13,11,8,5],
  vline:      [18,18,18,17,17,16,16,15,14,13,12,11,10,9,7,6,4,2],
  diamond:    [20,20,19,19,18,17,16,15,14,13,12,11,10,9,8,6,4,3],
  sweetheart: [19,19,19,19,19,18,18,17,17,16,15,13,11,9,7,5,3],
};

const mouths: Record<string, string> = {
  smile: '#.......#/.#######./...sss...', neutral: '#######', grin: '###########/.#wwwwwww#./..#######..',
  pout: '.###./#...#/.sss.', open: '.###./#####/#rrr#/.###.', smirk: '.......#/.######./..sss...',
  frown: '..#####../.#.....#.', laugh: '###########/.#wwwwwww#./.#########./..#rrrrr#../...#####...',
  gloss: '..rr.rr../.rrrrrrr./..rrwwr..', berry: '..vv.vv../.vvvvvvv./..vvvvv..',
  cupid: '..rr..rr../.rrr##rrr./..rrrrrr..', sweet: 'r.......r/.r#####r./...rrr...',
  kiss: '###./..##/###.', lipstick: '..rr.rr../rr#####rr/.rrrrrrr.', tongue: '#########/..#rrr#../..#rrr#../...###...',
};
const brows: Record<string, string> = {
  fine: '...####.../..#....##./.#.......#',
  willow: '..###...../.#...###../#.......##',
  silk: '...######./.##.......',
  taper: '....#####./..########/.#........',
  lift: '##......../..###...../.....#####',
  curve: '...####.../.##....##./#........#',
  soft: '..######../##......##', straight: '##########', thick: '.#########/##########',
  arched: '...####.../..#....##./##.......#', angled: '###......./...####.../......####',
  worried: '.......###/....###.../####......',
};
const noses: Record<string, string> = {
  tiny: '.w./..s', upturn: '..w../.www./s...s/.sss.', slope: '.s../.s../sww./.ss.',
  heart: '.w.w./swwws/.sss./..s..', bridge: '.sw./.sw./.sw./s..s/.ss.', round: '.www./sw..s/.sss.',
  button: '.w./s.s/.ss', straight: '.s./.s./.s./.ss', wide: '..ww../s....s/.ssss.', pointed: '.s./..s/...s/.ss' };

function tint(from: string, to: string, amount: number) {
  return '#' + [1, 3, 5].map(i => {
    const a = parseInt(from.slice(i, i + 2), 16);
    return Math.round(a + (parseInt(to.slice(i, i + 2), 16) - a) * amount).toString(16).padStart(2, '0');
  }).join('');
}

// Solid runs and scanline polygons keep every edge on the 64 x 64 sprite grid.
export type PortraitPlane = 'background' | 'backHair' | 'body' | 'head' | 'foreground';

// Exports and catalogue tiles use a single canvas. Live portraits keep the same
// drawing order while allowing both sections of hair to move with the head.
export function drawPortrait(base: CanvasRenderingContext2D, s: AvatarStyle, accent: string, item?: AvatarFeature,
  planes?: Partial<Record<PortraitPlane, CanvasRenderingContext2D>>, closure = 0) {
  let ctx = base;
  const ink = '#351C2B', cream = '#FFF1D9', gold = '#FFBF56';
  const skin = avatarStyleColor('skin', s.skin), hair = avatarStyleColor('hairColor', s.hairColor);
  const fabric = avatarStyleColor('fabric', s.fabric), iris = avatarStyleColor('iris', s.iris);
  const shade = tint(skin, '#8C3033', .42), blush = tint(skin, '#DB434C', .45), light = tint(skin, cream, .38);
  const dark = tint(hair, '#160E21', .52), shine = tint(hair, '#F6AE81', .26), seam = tint(fabric, ink, .42), trim = tint(fabric, cream, .4);
  const colors: Record<string, string> = { '#': ink, s: shade, l: light, w: cream, i: iris, p: '#270F1D', h: '#FFF7CE', a: tint(iris, '#EE943D', .54), r: '#E55B6B', v: '#A72F56', b: dark, g: gold };
  // Round both edges instead of scaling the canvas, so neighbouring pixels
  // stay joined and the exported image has the same sharp edges as the preview.
  const centres: Partial<Record<AvatarFeature, number>> = {
    brows: 24, nose: 38, cheeks: 38, beard: 45, mouth: 43, outfit: 56, earrings: 40, hair: 24,
  };
  let scale = 1, cx = 32, cy = 31, paired = false;
  function layer(key: AvatarFeature, render: () => void, plane: PortraitPlane = 'head') {
    if ((item && item !== key) || s[key] === 'none') return;
    ctx = planes?.[plane] ?? base;
    const pos = item ? undefined : s.positions[key];
    const eye = !item && key === 'lashes' ? s.positions.eyes : undefined;
    scale = ((pos?.size ?? 100) / 100) * ((eye?.size ?? 100) / 100);
    paired = key === 'eyes' || key === 'lashes' || key === 'brows';
    cx = key === 'earrings' ? 13 : 32;
    cy = centres[key] ?? 31;
    if (key === 'accessory' && ['flower', 'clip', 'pins', 'bow', 'pencil'].includes(s.accessory)) {
      cx = 15;
      cy = 18;
    }
    if (key === 'accessory') {
      if (['pack','lanyard'].includes(s.accessory)) cy = 56;
      if (['cap','beanie'].includes(s.accessory)) cy = 12;
      if (s.accessory === 'mask') cy = 42;
      if (s.accessory === 'pencil') cy = 26;
    }
    ctx.save();
    if (pos) ctx.translate(pos.x, pos.y);
    render();
    ctx.restore();
  }
  function box(c: string, x: number, y: number, w = 1, h = 1) {
    ctx.fillStyle = c;
    if (scale === 1) {
      ctx.fillRect(Math.round(x), Math.round(y), w, h);
      return;
    }
    const pivot = paired ? (x < 32 ? 23.5 : 40.5) : cx;
    const left = Math.round(pivot + (x - pivot) * scale);
    const top = Math.round(cy + (y - cy) * scale);
    const right = Math.round(pivot + (x + w - pivot) * scale);
    const bottom = Math.round(cy + (y + h - cy) * scale);
    ctx.fillRect(left, top, right - left, bottom - top);
  }
  function oval(c: string, x: number, y: number, rx: number, ry = rx) {
    for (let row = -ry; row <= ry; row++) {
      const r = Math.floor((rx + .4) * Math.sqrt(1 - (row / (ry + .4)) ** 2));
      box(c, x - r, y + row, 2 * r + 1);
    }
  }
  function poly(c: string, ...points: number[]) {
    const ys = points.filter((_, i) => i % 2);
    for (let y = Math.min(...ys); y < Math.max(...ys); y++) {
      const hits: number[] = [];
      for (let i = 0; i < points.length; i += 2) {
        const j = (i + 2) % points.length;
        const a = points[i + 1], b = points[j + 1];
        if ((a > y) !== (b > y)) hits.push(Math.round(points[i] + (y - a) * (points[j] - points[i]) / (b - a)));
      }
      hits.sort((a, b) => a - b);
      for (let i = 0; i < hits.length; i += 2) box(c, hits[i], y, hits[i + 1] - hits[i]);
    }
  }
  function sprite(pattern: string, x: number, y: number, flip = false) {
    pattern.split('/').forEach((row, j) => [...row].forEach((v, i) => {
      if (colors[v]) box(colors[v], x + (flip ? row.length - 1 - i : i), y + j);
    }));
  }
  function centre(pattern: string, y: number) {
    sprite(pattern, Math.floor((64 - pattern.split('/')[0].length) / 2), y);
  }
  function pair(draw: () => void) {
    draw(); ctx.save(); ctx.translate(64, 0); ctx.scale(-1, 1); draw(); ctx.restore();
  }
  const cut = s.hair;
  const scarf = ['tudung', 'shawl'].includes(cut);
  const long = ['waterfall', 'curlybob', 'ribbonbraid', 'hime', 'butterfly', 'lob', 'ringlets', 'halfup', 'jellyfish', 'crown', 'long', 'bangs', 'waves', 'bob', 'sidebraid'].includes(cut);
  layer('background', () => {
    // Stronger cool hues separate warm skin from automatic backgrounds.
    // Lift the centre of dark swatches to keep the hair outline visible.
    const chosen = avatarStyleColor('background', s.background);
    const cool = ['#4697BC', '#7870B6', '#348F90', '#537CC5'];
    const auto = cool[parseInt(accent.slice(1, 3), 16) % cool.length];
    const richSkin = ['tan', 'brown', 'deep'].includes(s.skin);
    const bg = chosen || (richSkin ? tint(auto, '#D5FFFF', .38) : auto);
    const darkBackdrop = ['midnight', 'slate'].includes(s.background);
    const edge = tint(bg, '#211938', darkBackdrop ? .08 : .17);
    const centre = tint(bg, '#F5F0FF', darkBackdrop ? .44 : .09);
    box(edge, 0, 0, 64, 64);
    oval(centre, 32, 33, 31, 32);
    const dot = tint(edge, '#FFFFFF', .23);
    for (let y = 0; y < 64; y += 8) for (let x = (y % 16 ? 0 : 4); x < 64; x += 8) {
      if (Math.hypot(x - 31, y - 32) > 32) box(dot, x, y, 2, 2);
    }
  }, 'background');
  layer('hair', () => {
    if (cut === 'bald') return;
    if (cut === 'ballet') {
      oval(ink, 32, 7, 11, 7); oval(hair, 32, 7, 10, 6);
      oval(dark, 32, 8, 8, 4); oval(shine, 31, 3, 6, 1);
    }
    if (cut === 'twist') pair(() => {
      for (let i = 0; i < 5; i++) {
        const x = 8 + (i % 2) * 3;
        const y = 23 + 7 * i;
        oval(ink, x, y, 6, 7); oval(hair, x, y, 5, 6);
        oval(dark, x + 1, y + 2, 4, 3); box(shine, x - 3, y - 3, 4, 2);
      }
      box('#E48A9A', 6, 55, 6, 2); poly(hair, 7, 57, 11, 57, 14, 62, 5, 62);
    });
    if (cut === 'messybun' || cut === 'halfup') {
      const x = cut === 'messybun' ? 38 : 32;
      oval(ink, x, 8, 11, 8); oval(hair, x, 8, 10, 7);
      oval(dark, x, 10, 8, 5); oval(shine, x - 3, 3, 5, 1);
      if (cut === 'messybun') {
        poly(ink, 45, 9, 56, 4, 51, 11, 56, 13, 44, 13);
        box(gold, 45, 9, 5, 2);
      }
    }
    if (cut === 'sidepony' || cut === 'ribbon') {
      const high = cut === 'ribbon';
      const x = high ? 49 : 52, y = high ? 12 : 30;
      oval(ink, x, y + 12, 10, 16); oval(hair, x, y + 12, 9, 15);
      poly(ink, x, y + 16, 59, y + 18, 63, y + 30, 55, y + 26, 56, y + 33, 46, y + 26);
      poly(hair, x, y + 14, 58, y + 18, 61, y + 28, 54, y + 24, 55, y + 30, 47, y + 24);
      oval(shine, x + 6, y + 10, 1, 6);
    }
    if (cut === 'lowtwins' || cut === 'bubble') pair(() => {
      if (cut === 'lowtwins') {
        oval(ink, 10, 46, 7, 13); oval(hair, 10, 46, 6, 12);
        oval(shine, 7, 43, 1, 5); oval(dark, 13, 49, 3, 8);
      } else {
        for (const y of [27, 39, 51]) {
          oval(ink, 9, y, 7, 7); oval(hair, 9, y, 6, 6);
          oval(dark, 10, y + 3, 5, 2); oval(shine, 7, y - 3, 3, 1);
          box(gold, 6, y + 5, 7, 2);
        }
        poly(dark, 7, 58, 11, 58, 14, 63, 5, 63);
      }
    });
    if (cut === 'ponytail') {
      oval(ink, 47, 19, 11, 17); oval(hair, 47, 19, 10, 16);
      poly(dark, 49, 14, 58, 21, 60, 47, 52, 41, 48, 27);
      oval(shine, 49, 7, 5, 2);
    }
    if (cut === 'bun' || cut === 'spacebuns') {
      for (const x of cut === 'bun' ? [32] : [15, 49]) {
        oval(ink, x, 9, 9, 9); oval(hair, x, 9, 8); oval(dark, x, 12, 7, 4); oval(shine, x - 2, 5, 4, 1);
      }
    }
    if (cut === 'pigtails') pair(() => {
      oval(ink, 9, 35, 7, 18); oval(hair, 9, 35, 6, 17); oval(dark, 11, 38, 4, 13); box(shine, 5, 25, 2, 9); box(gold, 7, 19, 7, 3);
    });
    if (long || scarf) {
      const base = cut === 'bob' || cut === 'curlybob' ? 42 : cut === 'lob' ? 49 : 61;
      poly(ink, 12, 21, 52, 21, 56, base - 4, 52, base, 12, base, 8, base - 4);
      poly(dark, 13, 21, 51, 21, 55, base - 5, 51, base - 1, 13, base - 1, 9, base - 5);
      pair(() => {
        box(hair, 11, 30, 3, base - 34);
        if (cut === 'ringlets' || cut === 'lob' || cut === 'butterfly') {
          const curls = cut === 'lob' ? [31, 41] : [23, 33, 43, 53];
          for (const y of curls) {
            const x = cut === 'butterfly' ? 11 : 9;
            oval(ink, x, y, 6, 7); oval(hair, x, y, 5, 6);
            oval(shine, x - 2, y - 3, 2, 1);
            oval(dark, x + 1, y + 2, 3, 2);
          }
        }
        if (cut === 'waves') for (const y of [30, 41, 51]) {
          oval(ink, 11, y, 5, 7); oval(hair, 12, y, 5, 6); oval(shine, 9, y - 2, 1, 3);
        }
      });
    }
  }, 'backHair');
  layer('outfit', () => {
    const o = s.outfit;
    poly(ink, 3, 65, 7, 57, 22, 50, 42, 50, 57, 57, 61, 65);
    poly(seam, 5, 65, 8, 58, 22, 51, 42, 51, 56, 58, 59, 65);
    poly(fabric, 8, 65, 11, 58, 23, 53, 41, 53, 53, 58, 56, 65);
    if (!item) {
      box(ink, 24, 45, 16, 11); box(shade, 25, 46, 14, 9); oval(skin, 32, 54, 6, 3);
    }
    if (o === 'peterpan' || o === 'blouse') {
      pair(() => {
        oval(ink, 25, 56, 6, 4); oval(cream, 25, 55, 6, 4);
        box('#E6BAAC', 23, 58, 4);
      });
      if (o === 'blouse') {
        pair(() => {
          poly('#983653', 24, 55, 32, 58, 25, 61);
          poly('#D55D79', 25, 56, 32, 58, 26, 60);
          poly('#983653', 30, 58, 32, 59, 29, 64, 26, 64);
        });
        box(gold, 31, 57, 2, 3);
      } else sprite('.g./gwg/.g.', 30, 60);
    }
    if (o === 'cardigan') {
      poly(cream, 22, 53, 32, 56, 42, 53, 34, 64, 30, 64);
      pair(() => {
        poly(seam, 18, 53, 22, 51, 33, 63, 29, 64);
        poly(trim, 18, 53, 20, 52, 31, 64, 29, 64);
      });
      box(gold, 31, 61, 2, 2);
    }
    if (o === 'lace') pair(() => {
      for (let x = 14; x <= 31; x += 3) {
        const y = 55 + Math.round((x - 14) / 5);
        oval(cream, x, y, 2, 2); box(seam, x, y);
      }
    });
    if (o === 'hoodie') pair(() => {
      poly(ink, 12, 56, 14, 49, 23, 48, 24, 53, 32, 59, 32, 63);
      poly(seam, 14, 55, 15, 50, 22, 49, 24, 54, 30, 59);
      poly(trim, 14, 55, 17, 53, 30, 59, 31, 61);
      box(ink, 23, 59, 3, 2); box(cream, 24, 60, 1, 4);
    });
    if (o === 'tee' || o === 'jersey') pair(() => {
      poly(seam, 21, 52, 25, 51, 27, 56, 32, 57, 32, 60, 25, 58);
      if (o === 'jersey') poly(cream, 9, 58, 12, 56, 17, 64, 13, 64);
    });
    if (o === 'collar' || o === 'denim') {
      box(o === 'denim' ? cream : seam, 31, 57, o === 'denim' ? 3 : 2, 7);
      pair(() => {
        poly(ink, 18, 54, 23, 49, 31, 57, 24, 61);
        poly(o === 'denim' ? trim : cream, 19, 54, 23, 50, 30, 57, 24, 60);
      });
      box(gold, 31, 61, 2, 2);
    }
    if (o === 'batik' || o === 'kurung') {
      if (o === 'batik') for (let x = 12; x < 56; x += 8) sprite('..g../.gwg./ggwgg/.gwg./..g..', x, 58);
      box(seam, 29, 56, 6, 8); sprite('.g./gwg/.g.', 30, 57);
    }
  }, 'body');
  layer('face', () => {
    pair(() => {
      oval(ink, 14, 34, 5, 6); oval(shade, 14, 34, 4, 5); oval(skin, 14, 33, 4, 4); oval(shade, 14, 34, 2, 2);
    });
    const square = s.face === 'square', narrow = s.face === 'oval', heart = s.face === 'heart';
    const jaw = jawlines[s.face];
    const w = jaw?.[0] ?? (narrow ? 17 : 19);
    const chin = jaw ? 33 + jaw.length : 51;
    for (let y = 8; y <= chin; y++) {
      const t = (y - 34) / 18;
      const radius = y < 34 ? w * Math.pow(1 - ((y - 34) / 26.5) ** 2, .36) :
        heart ? w - 13 * t ** 2.5 : w * Math.pow(1 - Math.pow(t, square ? 3 : 2), square ? .43 : .5);
      const r = jaw?.[y - 34] ?? (Math.round(radius) - (y === 51 ? 2 : 0));
      box(ink, 32 - r, y, 2 * r);
      if (y === chin || y === 8) continue;
      box(shade, 33 - r, y, 2 * r - 2);
      if (y < chin - 2) box(skin, 34 - r, y, 2 * r - 5);
    }
    box(light, 29, chin - 5, 5);
  });
  layer('cheeks', () => {
    if (s.cheeks === 'none') return;
    const pink = tint(skin, '#EF587B', .56);
    if (s.cheeks === 'sun') {
      box(tint(skin, '#F27654', .29), 20, 36, 24, 2);
    }
    if (s.cheeks === 'bandage') {
      box(shade, 39, 37, 9, 4); box(cream, 39, 37, 9, 3); box('#D39774', 42, 37, 3, 3); return;
    }
    if (s.cheeks === 'moles') { box(ink, 43, 36); box(ink, 21, 41); return; }
    pair(() => {
      switch (s.cheeks) {
        case 'flush':
          oval(tint(skin, pink, .4), 22, 38, 6, 3);
          oval(tint(skin, pink, .68), 22, 38, 4, 2);
          box(light, 20, 37, 2); return;
        case 'sun':
          oval(tint(skin, '#EF6F4C', .43), 21, 37, 5, 2);
          box(shade, 23, 37); box(shade, 25, 36); box(shade, 28, 37); return;
        case 'hearts': sprite('rr.rr/rrrrr/.rrr./..r..', 19, 36); return;
        case 'dimple': box(shade, 24, 42, 1, 2); box(light, 23, 42); return;
        case 'glow':
          box(light, 18, 37, 6); box(light, 19, 38, 3); box(cream, 19, 37, 2); box(cream, 24, 36); return;
        case 'lines':
          for (const x of [19,22,25]) { box(pink, x, 36, 1, 2); box(pink, x - 1, 38, 1, 2); }
          return;
        case 'dust': oval(tint(skin, pink, .6), 22, 38, 5, 2);
      }
      if (s.cheeks === 'freckles' || s.cheeks === 'dust') {
        for (const [x, y] of [[18, 37], [22, 36], [25, 38], [20, 39], [28, 37]]) box(tint(skin, ink, .5), x, y);
      } else {
        oval(s.cheeks === 'rose' ? blush : tint(skin, blush, .63), 21, 38, 4, 2);
        box(light, 19, 37, 2); box(shade, 23, 38, 1, 2);
      }
    });
  });
  function eyelid(right: boolean) {
    const eye = s.eyes === 'none' ? 'almond' : s.eyes === 'wink' ? (right ? 'happy' : 'round') : s.eyes;
    const rows = eyes[eye].split('/');
    const top = 31 - Math.floor(rows.length / 2);
    if (!closure) return { rows, top };
    const bottom = top + rows.length - 1;
    const width = rows[0].length;
    const shut = eye === 'dot' ? '....###....' : '.##.....##./...#####...';
    if (closure === 1) return { rows: shut.split('/'), top: bottom - 2 };
    const height = Math.max(2, Math.round(rows.length * (1 - closure)));
    const cropped = rows.slice(-height);
    cropped[0] = eye === 'dot' ? '....###....' : '.' + '#'.repeat(width - 2) + '.';
    return { rows: cropped, top: bottom - height + 1 };
  }
  layer('eyes', () => {
    for (const right of [false, true]) {
      const { rows, top } = eyelid(right);
      sprite(rows.join('/'), right ? 35 : 18, top, right);
    }
  });
  layer('lashes', () => {
    if (s.lashes === 'none') return;
    // Follow the eyes, then apply the member's independent lash adjustment.
    const offset = !item && s.positions.eyes;
    if (offset) ctx.translate(offset.x, offset.y);
    for (const right of [false, true]) {
      const { rows, top } = eyelid(right);
      ctx.save();
      if (right) { ctx.translate(64, 0); ctx.scale(-1, 1); }
      // Find the upper lid even on closed, tilted and asymmetrical eyes.
      const start = s.eyes === 'dot' ? 4 : 1;
      function lash(column: number, length: number, slant: number) {
        const x = start + column;
        const y = rows.findIndex(row => row[x] === '#');
        if (y < 0) return;
        for (let j = 0; j <= length; j++) {
          box(ink, 18 + x - Math.round(j * slant / length), top + y - j);
        }
      }
      switch (s.lashes) {
        case 'natural': lash(0, 1, 1); lash(2, 1, 1); break;
        case 'flick': lash(0, 2, 3); lash(1, 1, 2); break;
        case 'wispy': lash(0, 2, 2); lash(2, 2, 1); lash(4, 1, 0); break;
        case 'fan': lash(0, 1, 3); lash(1, 3, 2); lash(3, 2, 1); break;
        case 'doll': lash(1, 2, 1); lash(3, 2, 0); lash(5, 2, 0); lash(7, 2, -1); break;
        case 'glam':
          lash(0, 1, 3); lash(1, 2, 3); lash(2, 3, 2); lash(4, 2, 1);
          for (let i = 0; i < 7; i++) lash(i, 1, 0);
          break;
      }
      ctx.restore();
    }
  });
  layer('brows', () => {
    if (s.brows !== 'none') pair(() => sprite(brows[s.brows].replaceAll('#', 'b'), 18, 22));
  });
  layer('nose', () => centre(noses[s.nose].replaceAll('w', 'l'), 36));
  layer('beard', () => {
    const b = s.beard;
    if (b === 'none') return;
    if (b === 'full' || b === 'stubble') pair(() => {
      for (let i = 0; i < 15; i++) {
        const y = Math.round(48 - 10 * ((15 - i) / 15) ** 2);
        if (b === 'full') box(dark, 17 + i, y - 2, 1, 5); else if (i % 2) box(shade, 17 + i, y - 1, 1, 2);
      }
    });
    if (b === 'goatee') centre('bbbbbbb/.bbbbb./..bbb..', 46);
    if (b !== 'stubble') pair(() => sprite('...bbbb/.bbbbbb/bbb....', 25, 40));
  });
  layer('mouth', () => centre(mouths[s.mouth], 42));

  layer('hair', () => {
    if (cut === 'bald') return;
    if (item && (long || scarf)) {
      // Show the opening between the locks in the isolated catalogue tile.
      for (let y = 18; y < 51; y++) {
        const radius = y < 37 ? 16 : Math.round(16 * Math.sqrt(1 - ((y - 37) / 14) ** 2));
        ctx.clearRect(32 - radius, y, 2 * radius, 1);
      }
    }
    const buzz = cut === 'buzz' || cut === 'fade';
    const top = buzz ? 7 : 4;
    // Crown and asymmetric fringe are drawn as vertical strands.
    for (let x = 10; x <= 53; x++) {
      const u = x - 31.5, d = Math.abs(u);
      const y0 = Math.round(top + 19 * (1 - Math.sqrt(1 - (d / 22) ** 2)));
      let edge = 17 + Math.floor(d * d / 65);
      if (cut === 'parted' || cut === 'sidebraid' || cut === 'pixie') edge = 13 + Math.round(Math.sqrt(Math.abs(u - 8)) * 1.8) + (u < 6 ? 2 : 0);
      if (cut === 'bangs' || cut === 'bob' || cut === 'pigtails') edge = 21 - (x % 7 === 0 ? 3 : 0);
      if (cut === 'short' || cut === 'ponytail') edge = 17 + Math.floor((x % 6) * .9);
      if (cut === 'curtains' || cut === 'long' || cut === 'waves' || cut === 'braids') edge = 12 + Math.round(Math.sqrt(d) * 2.5);
      if (cut === 'curtains') edge = 14 + Math.round(Math.sin(d / 7) * 8);
      if (cut === 'bun' || cut === 'spacebuns' || scarf) edge = 12 + Math.round(d * d / 39);
      if (cut === 'ballet') edge = 11 + Math.round(d * d / 38);
      if (cut === 'waterfall' || cut === 'ribbonbraid') edge = 12 + Math.round(Math.sqrt(Math.abs(u - 5)) * 2);
      if (cut === 'twist') edge = 19 + Math.round(2 * Math.sin(x * .9));
      if (cut === 'hime' || cut === 'jellyfish') edge = (cut === 'hime' ? 21 : 18) - (x % 10 === 0 ? 1 : 0);
      if (cut === 'lob' || cut === 'sidepony') edge = 12 + Math.round(Math.sqrt(Math.abs(u + 7)) * 2.3);
      if (cut === 'butterfly' || cut === 'halfup' || cut === 'lowtwins') edge = 13 + Math.round(Math.sqrt(d) * 2.5);
      if (cut === 'ringlets' || cut === 'bubble') edge = 18 + Math.round(Math.sin(x * .85) * 2);
      if (cut === 'messybun' || cut === 'ribbon' || cut === 'crown') edge = 12 + Math.round(d * d / 35);
      if (buzz) edge = cut === 'buzz' ? 15 + Math.floor(d * d / 75) : 17 + Math.floor(d * d / 110);
      if (d > 15) edge = Math.max(edge, 21 + Math.round((d - 15) * (long || scarf ? 3.6 : 1.8)));
      if (buzz && d > 19) continue;
      box(ink, x, y0, 1, edge - y0 + 1);
      if (d > 21) continue;
      box(dark, x, y0 + 1, 1, edge - y0 - 1);
      if (edge - y0 > 3) box(hair, x, y0 + 1, 1, edge - y0 - 3);
      if (!buzz && edge - y0 > 5 && d < 19 && x % 7 !== 0 && x % 11 !== 0) box(shine, x, y0 + 4 + (x % 3 === 0 ? 1 : 0), 1, Math.min(2, edge - y0 - 5));
      if (!scarf && x % 6 === 0) box(dark, x, edge - 5, 1, 4);
    }
    if (cut === 'ballet') {
      for (let x = 22; x <= 42; x += 3) box(cream, x, 5 + Math.round(Math.abs(32 - x) / 4), 2, 2);
      pair(() => poly(hair, 14, 18, 17, 21, 14, 33, 16, 39, 12, 33));
    }
    if (cut === 'waterfall') pair(() => {
      for (let i = 0; i < 7; i++) {
        const x = 21 - Math.min(i * 2, 11), y = 11 + i * 3;
        oval(ink, x, y, 3, 3); oval(hair, x, y, 2, 2); box(shine, x - 1, y - 1, 2);
      }
      for (const y of [32, 44, 55]) {
        oval(dark, 11, y, 5, 7); oval(hair, 12, y - 1, 4, 6);
        box(shine, 10, y - 3, 1, 5);
      }
      sprite('..w../.www./wwgww/.www./..w..', 8, 24);
    });
    if (cut === 'curlybob') pair(() => {
      for (const [x, y] of [[13, 19], [10, 27], [10, 35], [13, 42], [21, 14], [28, 12]]) {
        oval(ink, x, y, 6); oval(hair, x, y, 5); oval(dark, x + 1, y + 1, 3);
        oval(hair, x + 2, y, 2); box(shine, x - 3, y - 3, 3);
      }
    });
    if (cut === 'ribbonbraid') {
      for (let i = 0; i < 8; i++) {
        const x = 50 + i % 2 * 3, y = 25 + i * 4;
        oval(ink, x, y, 5, 4); oval(hair, x, y, 4, 3);
        box(shine, x - 2, y - 1, 2); box('#F199B1', x + 1, y + 1, 3, 2);
      }
      sprite('rrr...rrr/.rrrgrrr./..rrgrr../.rr...rr.', 48, 55);
    }
    if (cut === 'hime' || cut === 'jellyfish') pair(() => {
      const end = cut === 'hime' ? 39 : 33;
      box(ink, 9, 20, 8, end - 20); box(hair, 10, 19, 6, end - 21);
      box(shine, 11, 24, 2, 5); box(dark, 14, 30, 1, end - 31);
      box(hair, 13, end, 2, 59 - end);
      if (cut === 'jellyfish') box(shine, 11, 37, 1, 15);
    });
    if (cut === 'butterfly' || cut === 'halfup' || cut === 'messybun') pair(() => {
      poly(dark, 16, 14, 19, 20, 15, 33, 17, 44, 11, 36);
      poly(hair, 16, 15, 18, 20, 14, 33, 16, 42, 12, 35);
      if (cut === 'butterfly') {
        for (const y of [24, 34, 44]) {
          poly(ink, 14, y, 18, y + 9, 5, y + 16, 9, y + 10);
          poly(hair, 13, y, 17, y + 9, 7, y + 14, 11, y + 9);
          box(shine, 12, y + 8, 2, 2);
        }
      }
    });
    if (cut === 'ringlets') pair(() => {
      for (const y of [24, 33, 42, 51]) {
        oval(dark, 14, y, 4, 5); oval(hair, 14, y - 1, 3, 4);
        box(shine, 12, y - 3, 3, 1);
      }
    });
    if (cut === 'crown') pair(() => {
      for (let i = 0; i < 6; i++) {
        const x = 11 + 4 * i, y = 20 - Math.round(13 * Math.sin(i * .31));
        oval(ink, x, y, 4, 4); oval(hair, x, y, 3, 3);
        box(shine, x - 2, y - 2, 3, 1); box(dark, x + 1, y, 2, 2);
      }
      sprite('.w./wgw/.w.', 10, 21);
    });
    if (cut === 'ribbon') {
      poly('#A82F51', 49, 12, 55, 4, 60, 5, 58, 14, 61, 21, 55, 21);
      poly('#F16D8C', 49, 12, 56, 5, 57, 12, 53, 13, 59, 19, 55, 19);
      box(gold, 49, 11, 4, 4);
    }
    if (cut === 'sidepony') sprite('..w../.wrw./wrgrw/.wrw./..w..', 50, 31);
    if (cut === 'lowtwins') pair(() => sprite('rr...rr/.rrgrr./..rrr../.r...r.', 6, 35));
    if (cut === 'short' || cut === 'pixie' || cut === 'fade') {
      poly(dark, 14, 14, 14, 6, 21, 9, 24, 3, 28, 6, 37, 2, 36, 9);
      poly(hair, 15, 14, 16, 8, 22, 11, 25, 5, 28, 8, 35, 4, 35, 12);
      poly(shine, 17, 13, 24, 10, 21, 13);
    }
    if (cut === 'curly') {
      for (const [x, y] of [[13, 21], [16, 14], [21, 10], [28, 8], [36, 9], [44, 12], [50, 18], [22, 17], [32, 16], [41, 17]]) {
        oval(ink, x, y, 6); oval(hair, x, y - 1, 5); oval(shine, x - 1, y - 3, 2, 1); oval(dark, x + 2, y + 2, 2, 1);
      }
    }
    if (cut === 'long' || cut === 'waves' || cut === 'bob') pair(() => {
      const bottom = cut === 'bob' ? 41 : 55;
      poly(dark, 11, 23, 15, 19, 16, 35, 13, bottom, 10, bottom - 4);
      poly(hair, 11, 22, 14, 19, 15, 35, 13, bottom - 4, 11, bottom - 6);
      box(shine, 12, 25, 1, 9);
    });
    if (cut === 'braids' || cut === 'sidebraid') {
      for (const x of cut === 'braids' ? [12, 51] : [51]) {
        for (let i = 0; i < 5; i++) {
          const cx = x + i % 2 * 2;
          oval(ink, cx, 41 + 4 * i, 4, 3); oval(hair, cx, 41 + 4 * i, 3, 2); box(shine, cx - 1, 40 + 4 * i, 2);
        }
        box(gold, x - 2, 59, 5, 2); box(hair, x - 1, 61, 3, 3);
      }
    }
    if (scarf) {
      pair(() => {
        poly(dark, 10, 21, 16, 20, 16, 38, 21, 45, 32, 50, 32, 62, 6, 57);
        poly(hair, 11, 23, 14, 21, 15, 39, 22, 47, 32, 51, 32, 60, 8, 56);
        poly(shine, 12, 32, 15, 45, 29, 54, 16, 49);
      });
      if (cut === 'shawl') {
        poly(dark, 8, 49, 32, 56, 56, 42, 54, 55, 33, 64, 12, 58);
        poly(hair, 10, 51, 32, 57, 55, 45, 52, 54, 33, 62, 13, 57);
      }
      sprite('.g./gwg/.g.', 41, 50);
    }
    if (cut === 'songkok') {
      poly(ink, 10, 21, 13, 6, 32, 2, 51, 6, 54, 21);
      poly('#292436', 11, 20, 14, 7, 32, 3, 50, 7, 53, 20);
      box('#54435A', 14, 16, 37, 2); box('#423448', 16, 9, 3, 6);
    }
  });
  layer('earrings', () => {
    if (s.earrings === 'none') return;
    pair(() => {
      oval(ink, 13, 39, 2); oval(s.earrings === 'pearl' ? cream : gold, 13, 39, 1); box(cream, 13, 38);
      if (s.earrings === 'cherry') sprite('..g../.g.g./rr.rr/rr.rr', 11, 40);
      if (s.earrings === 'star') sprite('..g../..g../ggwgg/.ggg./.g.g.', 11, 40);
      if (s.earrings === 'daisy') sprite('..w../.www./wwgww/.www./..w..', 11, 38);
      if (s.earrings === 'hoops') sprite('.ggg./g...g/g...g/g...g/.ggg.', 11, 40);
      if (s.earrings === 'drops') sprite('.g./.g./gwg/.g.', 12, 41);
    });
  });
  layer('glasses', () => {
    if (s.glasses === 'none') return;
    const g = s.glasses;
    pair(() => {
      for (let y = -6; y <= 6; y++) {
        const w = g === 'round' ? Math.round(7 * Math.sqrt(1 - (y / 6.5) ** 2)) : g === 'aviator' ? 7 - Math.max(0, y - 2) : 7 - (Math.abs(y) === 6 ? 1 : 0);
        if (g === 'sunglasses' || Math.abs(y) === 6) box(ink, 23 - w, 31 + y, 2 * w + 1);
        else { box(ink, 23 - w, 31 + y); box(ink, 23 + w, 31 + y); }
      }
      box(ink, 13, 29, 4, 2);
      if (g === 'cat-eye') poly(ink, 13, 23, 22, 25, 17, 29);
      box(cream, 19, 27, 3); box(cream, 18, 28);
      if (g === 'sunglasses') poly('#645373', 18, 34, 23, 27, 26, 27, 21, 34);
    });
    box(ink, 30, 30, 4);
  });
  layer('accessory', () => {
    if (s.accessory === 'none') return;
    if (s.accessory === 'clip') {
      sprite('..g../.ggg./ggwgg/.g.g.', 12, 16); sprite('.g./gwg/.g.', 18, 15);
    } else if (s.accessory === 'flower') {
      for (const [x, y] of [[14, 14], [10, 18], [18, 18], [12, 22], [17, 22]]) {
        oval('#AC334F', x, y, 4); oval('#FF6A70', x, y - 1, 3);
      }
      oval(gold, 14, 18, 2); box(cream, 14, 17);
    } else if (s.accessory === 'buds' || s.accessory === 'wired') {
      pair(() => {
        if (s.accessory === 'wired') {
          for (let y = 38; y < 64; y++) {
            const x = 12 + Math.round(((y - 38) / 26) ** 1.5 * 17);
            box('#817F92', x - 1, y, 2); box('#FFFAF0', x, y);
          }
        }
        oval(ink, 13, 34, 2, 3); oval('#DFE1E6', 13, 34, 2, 2);
        box('#B1B3C2', 11, 35, 3, 5); box('#FFFCF3', 12, 34, 2, 5);
        box('#FFFCF3', 12, 33, 3); box('#4B4354', 13, 34, 2);
      });
    } else if (s.accessory === 'cap') {
      poly(ink, 8, 19, 11, 9, 18, 4, 29, 1, 39, 2, 49, 6, 54, 12, 56, 20);
      poly('#334864', 9, 18, 12, 10, 19, 5, 29, 2, 39, 3, 48, 7, 53, 13, 55, 19);
      poly('#526E8E', 15, 15, 21, 6, 30, 3, 25, 15);
      box(ink, 30, 1, 5, 2);
      oval(ink, 32, 18, 25, 4); oval('#293953', 32, 17, 24, 3);
      box('#7997AB', 16, 15, 32);
      sprite('wwwww/w..../wwww./w..../w....', 30, 7);
    } else if (s.accessory === 'beanie') {
      for (let y = 1; y < 16; y++) {
        const r = Math.round(23 * Math.sqrt(1 - ((y - 17) / 16.5) ** 2));
        box(ink, 32 - r, y, r * 2);
        if (y > 1) box('#A05647', 33 - r, y, r * 2 - 2);
      }
      box(ink, 8, 14, 48, 8); box('#CE7657', 9, 15, 46, 6);
      for (let x = 10; x < 55; x += 3) box('#994D41', x, 15, 1, 6);
      box(cream, 41, 16, 6, 4); box('#A35542', 42, 17, 4, 2);
    } else if (s.accessory === 'lanyard') {
      pair(() => {
        poly(ink, 20, 50, 24, 50, 33, 61, 30, 62);
        poly('#3389A1', 21, 50, 23, 50, 32, 61, 31, 61);
        box(cream, 25, 54, 2);
      });
      box(ink, 26, 57, 12, 7); box(cream, 27, 58, 10, 6); box('#357589', 27, 58, 10, 2);
      box('#C48D6A', 28, 61, 2, 2); box('#76768C', 31, 61, 5); box('#76768C', 31, 63, 3);
      box(gold, 31, 56, 2, 3);
    } else if (s.accessory === 'pack') {
      pair(() => {
        poly(ink, 4, 64, 6, 54, 13, 50, 18, 50, 15, 64);
        poly('#49556A', 5, 64, 7, 55, 13, 51, 17, 51, 14, 64);
        poly('#8394A6', 7, 62, 9, 55, 15, 52, 12, 55);
        box(ink, 7, 58, 8, 4); box('#A8ADB0', 8, 59, 6, 2); box('#3C3849', 9, 60, 4);
      });
      sprite('.g./gwg/.g.', 11, 54);
    } else if (s.accessory === 'pencil') {
      for (let i = 0; i < 15; i++) {
        const x = 8 + Math.floor(i / 3);
        box(ink, x, 19 + i, 4);
        box(i < 3 ? '#E9868D' : i < 5 ? '#BDD1DF' : gold, x + 1, 19 + i, 2);
      }
      box(cream, 11, 24, 1, 3);
    } else if (s.accessory === 'pins') {
      for (let i = 0; i < 8; i++) {
        box('#A55573', 11 + i, 17 - Math.floor(i / 3), 2, 3);
        box('#FFA9BB', 11 + i, 17 - Math.floor(i / 3), 2, 2);
        box('#89DCD4', 11 + i, 20 - Math.floor(i / 3), 2, 2);
      }
    } else if (s.accessory === 'bow') {
      poly('#7A2347', 6, 9, 15, 14, 24, 10, 23, 20, 18, 19, 21, 25, 15, 22, 10, 26, 12, 19, 6, 20);
      poly('#D75776', 7, 10, 15, 15, 23, 11, 22, 18, 15, 17, 7, 18);
      box('#FF9A9F', 8, 12, 2, 4); box(gold, 14, 14, 3, 4);
    } else if (s.accessory === 'mask') {
      pair(() => {
        poly('#AAAABA', 12, 33, 23, 39, 21, 40, 12, 35);
        poly('#AAAABA', 13, 37, 22, 44, 21, 46);
      });
      poly('#658797', 17, 38, 32, 35, 47, 38, 45, 46, 32, 52, 19, 46);
      poly('#B5DFE5', 18, 39, 32, 36, 46, 39, 44, 46, 32, 51, 20, 46);
      box('#86B7C9', 20, 41, 24); box('#86B7C9', 22, 44, 20); box('#EEFFFC', 25, 38, 14);
    } else {
      const shell = ({ rose: '#CE8C94', blue: '#7193AD', oat: '#DCC8AC', graphite: '#464353' } as Record<string,string>)[s.accessory];
      const bevel = tint(shell, ink, .42);
      const shine = tint(shell, cream, .5);
      pair(() => {
        // A slim headband meets a separate hinge and padded ear cushion.
        // A continuous, rounded band with a slim highlight along the rim.
        for (let y = 1; y <= 27; y++) {
          const edge = (r: number) => Math.round(32 - Math.sqrt(Math.max(0, r * r - (27 - y) ** 2)));
          const x = edge(26);
          const width = edge(22) - x;
          box(ink, x, y, width);
          box(shell, edge(25), y, edge(23) - edge(25));
          if (y < 19) box(shine, edge(25), y, edge(24) - edge(25));
        }
        box(ink, 7, 23, 5, 8); box(bevel, 8, 23, 3, 6); box(shine, 9, 24, 1, 4);
        oval(ink, 12, 33, 4, 8); oval('#493948', 12, 33, 3, 7);
        oval(ink, 9, 33, 5, 7); oval(bevel, 9, 33, 4, 6);
        oval(shell, 8, 32, 3, 5); box(shine, 6, 29, 2, 3); box(shine, 7, 28, 2);
        box(bevel, 8, 32, 2, 3);
      });
      box(ink, 26, 1, 12); box(shine, 26, 2, 12);
    }
  }, ['pack', 'lanyard'].includes(s.accessory) ? 'foreground' : 'head');
  layer('effect', () => {
    if (s.effect === 'none') return;
    for (const [x, y] of [[4, 12], [53, 7], [56, 42], [3, 49], [48, 54]]) {
      if (s.effect === 'hearts') sprite('.rr.rr./rrrrrrr/.rrrrr./..rrr../...r...', x, y);
      if (s.effect === 'sparkles') sprite('...w.../...w.../..www../wwwgwww/..www../...w.../...w...', x, y);
      if (s.effect === 'bubbles') sprite('..www../.w...w./w.w...w/w.....w/.w...w./..www..', x, y);
      if (s.effect === 'confetti') sprite('gg...rr/gg...rr/...w.../.ww..gg', x, y);
    }
  }, 'foreground');
}
