import { CanvasTexture, SRGBColorSpace } from 'three';
import { ATTRIBUTES } from '../../lib/attributes';
import { portraitImage } from './deskPortrait';
import type { DeskPerson, Palette, StudioStats } from './tabletopConfig';

type Pen = CanvasRenderingContext2D;

export function texture(w: number, h: number, paint: (ctx: Pen) => void) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  paint(el.getContext('2d')!);
  const map = new CanvasTexture(el);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function line(c: Pen, x: number, y: number, endX: number, endY: number) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(endX, endY);
  c.stroke();
}

function text(c: Pen, value: string, x: number, y: number, size: number, color: string, mono = false) {
  c.fillStyle = color;
  c.font = 'bold ' + size + 'px ' + (mono ? 'monospace' : 'Arial, sans-serif');
  c.textBaseline = 'middle';
  c.fillText(value, x, y);
}

export function wood(light: boolean) {
  return texture(1024, 512, c => {
    c.fillStyle = light ? '#dabc98' : '#51352c';
    c.fillRect(0, 0, 1024, 512);
    // Layered wood fibres at half-res canvas for fast startup and low VRAM.
    for (let i = 0; i < 900; i++) {
      const y = Math.random() * 530 - 9;
      const start = Math.random() * 1600 - 675;
      const end = start + Math.random() * 700 + 80;
      const scale = Math.sin(y * 0.094) * 4;
      c.strokeStyle = Math.random() < 0.5 ? '#ffce90' : '#1a0d08';
      c.globalAlpha = Math.random() * (light ? 0.11 : 0.16);
      c.lineWidth = i < 90 ? 4 : 0.6 + Math.random() * 1.1;
      c.beginPath();
      for (let x = start; x < end; x += 24) {
        const grain = scale * Math.sin(x * 0.012 + y * 0.004) + Math.sin(x * 0.036 + y * 0.16);
        c.lineTo(x, y + grain);
      }
      c.stroke();
    }
  });
}

export function cuttingMat(p: Palette) {
  return texture(1080, 620, c => {
    c.fillStyle = p.light ? '#b9bec0' : p.surface;
    c.fillRect(0, 0, 1080, 620);
    c.fillStyle = p.light ? '#ffffff30' : '#8ca3b321';
    c.fillRect(0, 0, 1080, 620);
    c.strokeStyle = p.text;
    for (let i = 0; i < 108; i++) {
      const d = i * 10;
      c.globalAlpha = (i % 5 ? 0.067 : 0.155) * (p.light ? 1.6 : 1);
      c.lineWidth = i % 5 ? 0.75 : 1.25;
      line(c, d, 0, d, 620);
      if (d <= 620) line(c, 0, d, 1080, d);
      c.globalAlpha = 0.5;
      line(c, d, 10, d, i % 5 ? 14 : 20);
      line(c, d, 610, d, i % 5 ? 606 : 600);
    }
    c.lineWidth = 1.5;
    c.strokeRect(10, 10, 1060, 600);
    for (const x of [35, 1045]) for (const y of [35, 585]) {
      line(c, x - 14, y, x + 14, y);
      line(c, x, y - 14, x, y + 14);
      c.beginPath();
      c.arc(x, y, 7, 0, 2 * Math.PI);
      c.stroke();
    }
    text(c, 'FACET  //  STUDIO 05', 64, 587, 13, '#ffffff42', true);
    text(c, 'FACET  //  STUDIO 05', 64, 585, 13, p.text, true);
  });
}

export function stamp(label: string, ink: string, background?: string) {
  return texture(256, 256, c => {
    if (background) {
      c.fillStyle = background;
      c.fillRect(0, 0, 256, 256);
    }
    c.textAlign = 'center';
    text(c, label, 128, 141, label.length > 1 ? 157 : 200, ink);
  });
}

function pentagon(c: Pen, x: number, y: number, r: number, color: string, fill = false) {
  c.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * 0.4 * i;
    c.lineTo(x + r * Math.sin(a), y - r * Math.cos(a));
  }
  c.closePath();
  c.strokeStyle = c.fillStyle = color;
  if (fill) c.fill();
  else c.stroke();
}

export function emblem(c: Pen, x: number, y: number, r: number, p: Palette) {
  c.lineWidth = r * 0.05;
  pentagon(c, x, y, r, p.accent);
  for (let i = 0; i < 5; i++) {
    c.fillStyle = (i % 2 ? p.secondary : p.accent) + ['55', '21', '30', '55', '1a'][i];
    c.beginPath();
    c.moveTo(x, y);
    for (const a of [i * Math.PI * 0.4, (i + 1) * Math.PI * 0.4]) {
      c.lineTo(x + r * Math.sin(a), y - r * Math.cos(a));
    }
    c.fill();
  }
  pentagon(c, x, y, r * 0.1, p.accent, true);
}

/** Shrinks the type until the text fits, so long names stay on the card. */
function fitText(c: Pen, value: string, x: number, y: number, size: number, color: string, width: number) {
  c.font = 'bold ' + size + 'px Arial, sans-serif';
  text(c, value, x, y, Math.min(size, Math.floor(size * width / c.measureText(value).width)), color);
}

function portrait(c: Pen, x: number, y: number, r: number, color: string, image?: HTMLImageElement) {
  c.save();
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.clip();
  if (image) {
    // Cover the circle without stretching the picture.
    const scale = 2 * r / Math.min(image.naturalWidth, image.naturalHeight);
    const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
    // Portraits are pixel art at 128px or less. Smoothing would blur them.
    c.imageSmoothingEnabled = image.naturalWidth > 128;
    c.drawImage(image, x - w / 2, y - h / 2, w, h);
    c.restore();
    return;
  }
  c.fillStyle = color + '33';
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
  c.beginPath();
  c.arc(x, y - r * 0.22, r * 0.42, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
  c.beginPath();
  c.arc(x, y + r * 1.21, r * 0.88, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

function paintFighter(c: Pen, color: string, side: string, person?: DeskPerson, image?: HTMLImageElement) {
  const g = c.createLinearGradient(0, 0, 390, 512);
  g.addColorStop(0, color);
  g.addColorStop(1, '#141428');
  c.fillStyle = g;
  c.fillRect(0, 0, 384, 512);
  c.fillStyle = '#111626bb';
  c.fillRect(10, 10, 364, 492);
  c.strokeStyle = color + '35';
  c.lineWidth = 5;
  for (let i = 0; i < 35; i++) line(c, 0, i * 27, 384, i * 27 - 384);
  portrait(c, 192, 168, 128, color, image);
  if (person) fitText(c, person.displayName, 30, 340, 46, '#ffffff', 324);
  text(c, side, 30, 440, 66, color, true);
  ATTRIBUTES.forEach(({ key }, i) => {
    const x = 128 + i * 47;
    c.fillStyle = color + '40';
    c.fillRect(x, 388, 34, 92);
    const height = 0.92 * (person?.stats[key] ?? 0);
    c.fillStyle = color;
    c.fillRect(x, 480 - height, 34, height);
  });
}

export function dieNumbers() {
  return texture(5 * 128, 4 * 128, c => {
    c.textAlign = 'center';
    const values = [20, 2, 12, 18, 13, 6, 14, 4, 9, 11, 1, 19, 8, 3, 7, 15, 5, 17, 10, 16];
    values.forEach((value, i) => {
      const x = 128 * (i % 5);
      const y = 128 * Math.floor(i / 5);
      text(c, String(value), x + 64, y + 89, 34, '#ffffff');
      if (value === 6 || value === 9) c.fillRect(x + 56, y + 105, 16, 3);
    });
  });
}

export function adminBadge(color: string) {
  return texture(384, 512, c => {
    c.fillStyle = '#151c29';
    c.fillRect(0, 0, 384, 512);
    c.lineWidth = 15;
    c.strokeStyle = color;
    c.stroke(new Path2D('M192 70 L298 118 L298 176 Q298 270 192 318 Q86 270 86 176 L86 118 Z M146 183 L180 219 L242 151'));
    c.textAlign = 'center';
    text(c, 'ACCESS', 192, 395, 54, color, true);
  });
}

// Repaint just the printed displays on live updates, preserving camera and interaction state.
export function displays(p: Palette) {
  const screen = texture(1024, 576, () => {});
  const roster = texture(512, 640, () => {});
  const fighters = [texture(384, 512, () => {}), texture(384, 512, () => {})];
  let shown: Partial<StudioStats> | null = null;

  function paintPeople(count: string, people: DeskPerson[], images: (HTMLImageElement | undefined)[]) {
    fighters.forEach((map, i) => {
      paintFighter(map.image.getContext('2d')!, i ? p.secondary : p.accent, 'AB'[i], people[i], images[i]);
      map.needsUpdate = true;
    });

    const card = roster.image.getContext('2d')!;
    const person = people.at(0);
    card.fillStyle = '#eeeadd';
    card.fillRect(0, 0, 512, 640);
    text(card, 'ROSTER', 43, 77, 54, '#232437', true);
    text(card, count, 310, 76, count.length > 3 ? 45 : 68, '#232437', true);
    card.fillStyle = '#272636';
    card.fillRect(43, 132, 426, 6);
    portrait(card, 146, 278, 103, '#414453', images[0]);
    card.lineWidth = 5;
    for (const radius of [35, 70, 105]) pentagon(card, 372, 285, radius, '#9698ad');
    if (person) {
      card.beginPath();
      ATTRIBUTES.forEach(({ key }, i) => {
        const r = 1.05 * (person.stats[key] ?? 0);
        const angle = Math.PI * 0.4 * i;
        card.lineTo(372 + r * Math.sin(angle), 285 - r * Math.cos(angle));
      });
      card.closePath();
      card.fillStyle = p.secondary + 'bf';
      card.fill();
      fitText(card, person.displayName, 43, 440, 58, '#232437', 426);
    }
    ATTRIBUTES.forEach(({ key, shortLabel }, i) => {
      const x = 43 + i * 87;
      text(card, person?.stats[key]?.toFixed(0) ?? '—', x, 525, 50, '#232437', true);
      text(card, shortLabel, x, 578, 21, '#5a5966');
    });
    roster.needsUpdate = true;
  }

  function update(data: Partial<StudioStats> | null, redraw?: () => void) {
    shown = data;
    const summary = data?.summary;
    const count = summary ? String(summary.totalProfiles).padStart(2, '0') : '—';
    const rated = summary ? summary.myRatedCount + ' / ' + summary.eligibleCount : '— / —';
    const progress = summary?.eligibleCount ? summary.myRatedCount / summary.eligibleCount : 0;
    const c = screen.image.getContext('2d')!;
    c.fillStyle = p.bg;
    c.fillRect(0, 0, 1024, 576);
    const g = c.createRadialGradient(220, 275, 0, 220, 275, 435);
    g.addColorStop(0, p.accent + '38');
    g.addColorStop(1, p.accent + '00');
    c.fillStyle = g;
    c.fillRect(0, 0, 1024, 576);
    c.strokeStyle = p.text + '12';
    c.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      line(c, 40 * i, 0, 40 * i, 576);
      line(c, 0, 40 * i, 1024, 40 * i);
    }
    emblem(c, 240, 283, 185, p);
    text(c, 'F A C E T', 490, 122, 64, p.text);
    text(c, rated, 490, 255, rated.length > 9 ? 62 : 89, p.accent, true);
    text(c, 'R A T E D', 493, 346, 38, p.text, true);
    for (let i = 0; i < 22; i++) {
      c.fillStyle = i < Math.round(progress * 22) ? p.accent : p.text + '40';
      c.fillRect(493 + i * 21, 430, 14, 58);
    }
    screen.needsUpdate = true;

    const people = data?.people ?? [];
    paintPeople(count, people, []);
    if (people.length === 0) return;
    void Promise.all(people.slice(0, 2).map(portraitImage)).then((images) => {
      if (shown !== data) return;
      paintPeople(count, people, images);
      redraw?.();
    });
  }
  update(null);
  return { screen, roster, fighters, update };
}
