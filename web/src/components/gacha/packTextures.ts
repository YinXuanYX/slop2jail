import * as THREE from 'three';
import packCoverUrl from '../../assets/gacha-pack-hero.png';

export interface PackArtworkInfo {
  bannerId: 'featured' | 'standard';
  bannerTitle: string;
  featuredName: string;
  featuredInitials: string;
  featuredOverall?: number;
  cardCountLabel: string;
  weekLabel?: string;
}

export interface GeneratedPackTextures {
  frontMap: THREE.CanvasTexture;
  backMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export { packCoverUrl };

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawPentagon(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, rotation = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = rotation + (i * Math.PI * 2) / 5;
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawSoftFoilHeader(ctx: CanvasRenderingContext2D, w: number, h: number, isGold: boolean, seriesCode: string) {
  const headerH = Math.round(h * 0.21);
  const hdrGrad = ctx.createLinearGradient(0, 0, w, headerH);
  if (isGold) {
    hdrGrad.addColorStop(0, '#c89b2c');
    hdrGrad.addColorStop(0.35, '#f4d36e');
    hdrGrad.addColorStop(0.68, '#d9a432');
    hdrGrad.addColorStop(1, '#a97719');
  } else {
    hdrGrad.addColorStop(0, '#6d39c7');
    hdrGrad.addColorStop(0.35, '#9d6bff');
    hdrGrad.addColorStop(0.68, '#7b43de');
    hdrGrad.addColorStop(1, '#542aa6');
  }
  ctx.fillStyle = hdrGrad;
  ctx.fillRect(0, 0, w, headerH);

  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 3;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 8; col++) {
      const x = col * 112 + (row % 2) * 56;
      const y = 34 + row * 68;
      drawPentagon(ctx, x, y, 24);
      ctx.stroke();
    }
  }
  ctx.restore();

  for (let x = 0; x < w; x += w / 42) {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x, 0, 5, 52);
    ctx.fillStyle = 'rgba(0,0,0,0.10)';
    ctx.fillRect(x + 6, 0, 5, 52);
  }

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.font = '700 100px "Space Grotesk", system-ui, sans-serif';
  ctx.lineWidth = 9;
  ctx.strokeStyle = isGold ? '#3b2406' : '#1e1042';
  ctx.strokeText('FACET', w / 2, headerH * 0.45);
  const logoGrad = ctx.createLinearGradient(0, headerH * 0.25, 0, headerH * 0.62);
  logoGrad.addColorStop(0, '#ffffff');
  logoGrad.addColorStop(0.55, isGold ? '#fef08a' : '#f3e8ff');
  logoGrad.addColorStop(1, isGold ? '#facc15' : '#c4b5fd');
  ctx.fillStyle = logoGrad;
  ctx.fillText('FACET', w / 2, headerH * 0.45);

  drawRoundedRect(ctx, w / 2 - 146, headerH * 0.68, 292, 40, 18);
  ctx.fillStyle = isGold ? '#3b2406' : '#1d103b';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 23px "JetBrains Mono", monospace';
  ctx.fillText('COLLECTIBLE PACK', w / 2, headerH * 0.68 + 21);

  drawRoundedRect(ctx, w - 146, headerH * 0.68, 98, 44, 12);
  ctx.fillStyle = 'rgba(15, 14, 24, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.fillText(seriesCode, w - 97, headerH * 0.68 + 23);
  ctx.restore();

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(0, headerH - 10, w, 3);
  ctx.fillStyle = isGold ? 'rgba(254,240,138,0.55)' : 'rgba(216,180,254,0.55)';
  ctx.fillRect(0, headerH - 6, w, 6);
}

function drawSoftBottomCrimp(ctx: CanvasRenderingContext2D, w: number, h: number, isGold: boolean) {
  const bh = 68;
  const yStart = h - bh;
  const grad = ctx.createLinearGradient(0, yStart, w, h);
  if (isGold) {
    grad.addColorStop(0, '#9a6e17');
    grad.addColorStop(0.5, '#e8c45e');
    grad.addColorStop(1, '#855c11');
  } else {
    grad.addColorStop(0, '#472588');
    grad.addColorStop(0.5, '#8b5cf6');
    grad.addColorStop(1, '#3b1e73');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, yStart, w, bh);
  for (let x = 0; x < w; x += w / 42) {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x, yStart, 4, bh);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(x + 6, yStart, 4, bh);
  }
}

function drawSoftSatinShading(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const satin = ctx.createLinearGradient(0, 0, w, 0);
  satin.addColorStop(0.0, 'rgba(0,0,0,0.22)');
  satin.addColorStop(0.055, 'rgba(255,255,255,0.22)');
  satin.addColorStop(0.13, 'rgba(255,255,255,0.02)');
  satin.addColorStop(0.5, 'rgba(255,255,255,0.04)');
  satin.addColorStop(0.87, 'rgba(255,255,255,0.02)');
  satin.addColorStop(0.945, 'rgba(255,255,255,0.20)');
  satin.addColorStop(1.0, 'rgba(0,0,0,0.24)');
  ctx.fillStyle = satin;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const veil = ctx.createLinearGradient(0, h * 0.15, w, h * 0.85);
  veil.addColorStop(0, 'rgba(255,255,255,0)');
  veil.addColorStop(0.35, 'rgba(255,255,255,0.08)');
  veil.addColorStop(0.65, 'rgba(216,180,254,0.07)');
  veil.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // Fine pressed seams and paired streaks where the foil gathers into the seals.
  for (const side of [0, 1]) {
    ctx.save();
    if (side) {
      ctx.translate(w, h);
      ctx.rotate(Math.PI);
    }
    ctx.fillStyle = '#fff4';
    ctx.fillRect(13, 0, 2, h);
    ctx.fillStyle = '#130f243b';
    ctx.fillRect(17, 0, 3, h);
    const y = side ? 68 : 52;
    for (let i = 0; i < 31; i++) {
      const x = (i * 293) % w;
      const len = 28 + (i * 43) % 86;
      const shift = (w / 2 - x) * 0.08 + Math.sin(i * 17) * 15;
      for (const offset of [0, 4]) {
        const fold = ctx.createLinearGradient(x, y, x, y + len);
        fold.addColorStop(0, offset ? '#fff5' : '#140d303b');
        fold.addColorStop(1, 'transparent');
        ctx.fillStyle = fold;
        ctx.beginPath();
        ctx.moveTo(x + offset, y);
        ctx.lineTo(x + offset + 4, y);
        ctx.lineTo(x + offset + shift, y + len);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

export function createBoosterPackTextures(info: PackArtworkInfo): GeneratedPackTextures {
  const W = 768;
  const H = 1344;
  const isGold = info.bannerId === 'featured';
  const headerH = Math.round(H * 0.21);
  const bottomCrimpH = 68;
  const bodyH = H - headerH - bottomCrimpH;

  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = W;
  frontCanvas.height = H;
  const fctx = frontCanvas.getContext('2d')!;

  const renderFront = (heroImg?: HTMLImageElement) => {
    const cx = W / 2;
    const cy = headerH + bodyH * 0.45;

    // Rich luminous Pokémon TCG Pocket satin-jewel backdrop
    const bg = fctx.createLinearGradient(0, headerH, W, H - bottomCrimpH);
    if (isGold) {
      bg.addColorStop(0, '#3a2a12');
      bg.addColorStop(0.32, '#5a3f15');
      bg.addColorStop(0.68, '#2b2240');
      bg.addColorStop(1, '#2a1f0f');
    } else {
      bg.addColorStop(0, '#362266');
      bg.addColorStop(0.35, '#523494');
      bg.addColorStop(0.7, '#28275c');
      bg.addColorStop(1, '#211542');
    }
    fctx.fillStyle = bg;
    fctx.fillRect(0, headerH, W, bodyH);

    // Radiant spotlight aura behind the centered portrait
    const aura = fctx.createRadialGradient(cx, cy, 35, cx, cy, 430);
    if (isGold) {
      aura.addColorStop(0, 'rgba(255, 240, 175, 0.88)');
      aura.addColorStop(0.38, 'rgba(250, 204, 21, 0.44)');
      aura.addColorStop(0.74, 'rgba(196, 130, 255, 0.16)');
      aura.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      aura.addColorStop(0, 'rgba(232, 212, 255, 0.88)');
      aura.addColorStop(0.4, 'rgba(167, 139, 250, 0.46)');
      aura.addColorStop(0.76, 'rgba(56, 189, 248, 0.18)');
      aura.addColorStop(1, 'rgba(0,0,0,0)');
    }
    fctx.fillStyle = aura;
    fctx.fillRect(0, headerH, W, bodyH);

    // Soft swirling energy ribbons behind the hero portrait (Pocket pack signature!)
    fctx.save();
    fctx.translate(cx, cy);
    for (let i = 0; i < 4; i++) {
      fctx.beginPath();
      fctx.ellipse(0, 0, 285 + i * 24, 175 + i * 22, (i * Math.PI) / 4, 0, Math.PI * 2);
      fctx.strokeStyle = isGold
        ? `rgba(254, 240, 138, ${0.32 - i * 0.06})`
        : `rgba(221, 214, 254, ${0.32 - i * 0.06})`;
      fctx.lineWidth = 4.5 - i * 0.6;
      fctx.stroke();
    }
    fctx.restore();

    // Floating soft bokeh sparkle dots
    fctx.save();
    for (let i = 0; i < 26; i++) {
      const sx = 64 + ((i * 197) % (W - 128));
      const sy = headerH + 45 + ((i * 251) % (bodyH - 180));
      const sr = 3 + (i % 5) * 2.2;
      const g = fctx.createRadialGradient(sx, sy, 0, sx, sy, sr * 2.6);
      g.addColorStop(0, 'rgba(255,255,255,0.88)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      fctx.fillStyle = g;
      fctx.beginPath();
      fctx.arc(sx, sy, sr * 2.6, 0, Math.PI * 2);
      fctx.fill();
    }
    fctx.restore();

    // Centered Hero Portrait Cutout with warm luminous rim-glow!
    if (heroImg && heroImg.naturalWidth > 0) {
      const targetH = Math.round(bodyH * 0.83);
      const targetW = Math.round((heroImg.naturalWidth / heroImg.naturalHeight) * targetH);
      const drawX = Math.round((W - targetW) / 2);
      const drawY = headerH + 28;

      fctx.save();
      fctx.shadowColor = isGold ? 'rgba(254, 240, 138, 0.72)' : 'rgba(216, 180, 254, 0.72)';
      fctx.shadowBlur = 32;
      fctx.drawImage(heroImg, drawX, drawY, targetW, targetH);
      fctx.restore();
    }

    // Soft bottom vignette for clean metallic pack title legibility
    const botGrad = fctx.createLinearGradient(0, H - bottomCrimpH - 320, 0, H - bottomCrimpH);
    botGrad.addColorStop(0, 'rgba(12,12,24,0)');
    botGrad.addColorStop(0.55, 'rgba(12,12,24,0.68)');
    botGrad.addColorStop(1, 'rgba(12,12,24,0.92)');
    fctx.fillStyle = botGrad;
    fctx.fillRect(0, H - bottomCrimpH - 320, W, 320);

    // Bold Pocket-style pack title & series info near bottom
    fctx.save();
    fctx.textAlign = 'center';
    fctx.textBaseline = 'middle';
    fctx.fillStyle = '#ffffff';
    fctx.shadowColor = isGold ? 'rgba(250,204,21,0.55)' : 'rgba(192,132,252,0.55)';
    fctx.shadowBlur = 16;
    fctx.font = '800 50px "Space Grotesk", system-ui, sans-serif';
    fctx.fillText(info.bannerTitle.toUpperCase(), cx, H - bottomCrimpH - 142, W - 118);
    fctx.shadowBlur = 0;

    fctx.fillStyle = isGold ? '#fef08a' : '#e9d5ff';
    fctx.font = '700 28px "JetBrains Mono", monospace';
    const sub =
      info.featuredOverall !== undefined
        ? `★ ${info.featuredName.toUpperCase()} · ${info.featuredOverall.toFixed(1)} PTS`
        : `★ ${info.featuredName.toUpperCase()}`;
    fctx.fillText(sub, cx, H - bottomCrimpH - 90, W - 110);

    drawRoundedRect(fctx, 130, H - bottomCrimpH - 52, W - 260, 36, 18);
    fctx.fillStyle = 'rgba(255,255,255,0.12)';
    fctx.fill();
    fctx.fillStyle = 'rgba(255,255,255,0.92)';
    fctx.font = '700 22px "JetBrains Mono", monospace';
    fctx.fillText(info.cardCountLabel.toUpperCase(), cx, H - bottomCrimpH - 33);
    fctx.restore();

    drawSoftFoilHeader(fctx, W, H, isGold, isGold ? 'S1' : 'P1');
    drawSoftBottomCrimp(fctx, W, H, isGold);
    drawSoftSatinShading(fctx, W, H);
  };

  renderFront();

  // 2. BACK SATIN WRAPPER TEXTURE
  const backCanvas = document.createElement('canvas');
  backCanvas.width = W;
  backCanvas.height = H;
  const bctx = backCanvas.getContext('2d')!;
  bctx.fillStyle = isGold ? '#65421f' : '#2d1e5c';
  bctx.fillRect(0, 0, W, H);
  drawSoftFoilHeader(bctx, W, H, isGold, isGold ? 'S1' : 'P1');
  drawSoftBottomCrimp(bctx, W, H, isGold);

  const seamGrad = bctx.createLinearGradient(W / 2 - 42, 0, W / 2 + 42, 0);
  seamGrad.addColorStop(0, 'rgba(0,0,0,0.22)');
  seamGrad.addColorStop(0.45, 'rgba(255,255,255,0.22)');
  seamGrad.addColorStop(0.55, 'rgba(0,0,0,0.25)');
  seamGrad.addColorStop(1, 'rgba(0,0,0,0)');
  bctx.fillStyle = seamGrad;
  bctx.fillRect(W / 2 - 42, headerH, 84, bodyH);

  bctx.fillStyle = 'rgba(255,255,255,0.9)';
  bctx.font = '700 32px "Space Grotesk", sans-serif';
  bctx.textAlign = 'center';
  bctx.fillText('FACET  ·  COLLECTOR SERIES', W / 2, 410);
  bctx.fillStyle = 'rgba(255,255,255,0.68)';
  bctx.font = '500 22px "JetBrains Mono", monospace';
  bctx.fillText('5★ 80+ (0.6%) · 4★ 70+ (5.1%)', W / 2, 456);
  bctx.fillText('3★ 60+ (18%) · 2★ 45+ (34.3%) · 1★ (42%)', W / 2, 490);
  bctx.fillText('SOFT PITY @ 74 · HARD @ 90 · 4★+ EVERY 10', W / 2, 524);

  drawRoundedRect(bctx, W / 2 - 136, H - 290, 272, 114, 14);
  bctx.fillStyle = 'rgba(255,255,255,0.92)';
  bctx.fill();
  bctx.fillStyle = '#111118';
  for (let x = W / 2 - 110; x < W / 2 + 110; x += 9) {
    const bw = ((x * 7) % 5) + 2;
    bctx.fillRect(x, H - 274, bw, 70);
  }
  bctx.font = '600 15px "JetBrains Mono", monospace';
  bctx.fillText('0 80500 00069 5', W / 2, H - 186);
  drawSoftSatinShading(bctx, W, H);

  // 3. SOFT SUBTLE BUMP MAP
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 896;
  const mctx = bumpCanvas.getContext('2d')!;
  mctx.fillStyle = '#808080';
  mctx.fillRect(0, 0, 512, 896);

  for (const [ys, bh] of [
    [0, 35],
    [896 - 44, 44],
  ] as const) {
    for (let x = 0; x < 512; x += 512 / 42) {
      mctx.fillStyle = '#a8a8a8';
      mctx.fillRect(x, ys, 3, bh);
      mctx.fillStyle = '#606060';
      mctx.fillRect(x + 5, ys, 3, bh);
    }
  }
  const foldL = mctx.createLinearGradient(0, 0, 68, 0);
  foldL.addColorStop(0, '#727272');
  foldL.addColorStop(0.5, '#929292');
  foldL.addColorStop(1, '#808080');
  mctx.fillStyle = foldL;
  mctx.fillRect(0, 0, 68, 896);

  const foldR = mctx.createLinearGradient(444, 0, 512, 0);
  foldR.addColorStop(0, '#808080');
  foldR.addColorStop(0.5, '#929292');
  foldR.addColorStop(1, '#727272');
  mctx.fillStyle = foldR;
  mctx.fillRect(444, 0, 68, 896);

  // 4. SOFT SATIN ROUGHNESS MAP
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 896;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#cdcdcd';
  rctx.fillRect(0, 0, 512, 896);

  for (const y of [0, 852]) {
    rctx.fillStyle = '#a5a5a5';
    rctx.fillRect(0, y, 512, 44);
  }

  const makeTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(canvas);
    t.anisotropy = 4;
    if (isColor) {
      t.colorSpace = THREE.SRGBColorSpace;
    }
    t.needsUpdate = true;
    return t;
  };

  const frontMap = makeTex(frontCanvas, true);
  const backMap = makeTex(backCanvas, true);
  const bumpMap = makeTex(bumpCanvas, false);
  const roughnessMap = makeTex(roughCanvas, false);

  // Load the user's custom cover image and repaint frontMap as soon as ready
  let disposed = false;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    if (disposed) return;
    renderFront(img);
    frontMap.needsUpdate = true;
  };
  img.src = packCoverUrl;

  return {
    frontMap,
    backMap,
    bumpMap,
    roughnessMap,
    dispose: () => {
      disposed = true;
      frontMap.dispose();
      backMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}
