import * as THREE from 'three';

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
  // Top tear-off header band (styled like Pokémon TCG Pocket's soft satin printed top flap!)
  const headerH = Math.round(h * 0.21); // Matches SPLIT_V = 0.79 so logo lives right on the curling tear strip!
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

  // Subtle repeated pentagon watermark icons across the header flap (like Pokéball pattern in Pocket!)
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

  // Gentle soft crimped micro-texture along the very top edge
  for (let x = 0; x < w; x += 14) {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x, 0, 4, 34);
    ctx.fillStyle = 'rgba(0,0,0,0.10)';
    ctx.fillRect(x + 6, 0, 4, 34);
  }

  // Bold "FACET" Pocket-style stylized emblem right on the top tear strip
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.font = '900 72px "Space Grotesk", system-ui, sans-serif';
  ctx.lineWidth = 14;
  ctx.strokeStyle = isGold ? '#3b2406' : '#1e1042';
  ctx.strokeText('FACET', w / 2 - 20, headerH * 0.44);
  const logoGrad = ctx.createLinearGradient(0, headerH * 0.25, 0, headerH * 0.62);
  logoGrad.addColorStop(0, '#ffffff');
  logoGrad.addColorStop(0.55, isGold ? '#fef08a' : '#f3e8ff');
  logoGrad.addColorStop(1, isGold ? '#facc15' : '#c4b5fd');
  ctx.fillStyle = logoGrad;
  ctx.fillText('FACET', w / 2 - 20, headerH * 0.44);

  // Sub-label pill ("TRADING CARD PACK")
  drawRoundedRect(ctx, w / 2 - 154, headerH * 0.62, 268, 34, 17);
  ctx.fillStyle = isGold ? '#3b2406' : '#1d103b';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 17px "JetBrains Mono", monospace';
  ctx.fillText('COLLECTIBLE PACK', w / 2 - 20, headerH * 0.62 + 18);

  // Right-side series tag pill (like "A1" badge in Pocket!)
  drawRoundedRect(ctx, w - 138, headerH * 0.56, 98, 44, 12);
  ctx.fillStyle = 'rgba(15, 14, 24, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.fillText(seriesCode, w - 89, headerH * 0.56 + 23);
  ctx.restore();

  // Signature Pocket crisp white-glow tear-line stripe along bottom of the header strip
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(0, headerH - 18, w, 9);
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
  for (let x = 0; x < w; x += 14) {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x, yStart, 4, bh);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(x + 6, yStart, 4, bh);
  }
}

function drawSoftSatinShading(ctx: CanvasRenderingContext2D, w: number, h: number) {
  // Subtle, soft vertical mylar edge highlights (NO harsh blown-out chrome bars!)
  const satin = ctx.createLinearGradient(0, 0, w, 0);
  satin.addColorStop(0.0, 'rgba(0,0,0,0.22)');
  satin.addColorStop(0.06, 'rgba(255,255,255,0.22)');
  satin.addColorStop(0.14, 'rgba(255,255,255,0.03)');
  satin.addColorStop(0.5, 'rgba(255,255,255,0.05)');
  satin.addColorStop(0.86, 'rgba(255,255,255,0.03)');
  satin.addColorStop(0.94, 'rgba(255,255,255,0.20)');
  satin.addColorStop(1.0, 'rgba(0,0,0,0.24)');
  ctx.fillStyle = satin;
  ctx.fillRect(0, 0, w, h);

  // Soft pastel iridescent sheen veil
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
}

export function createBoosterPackTextures(info: PackArtworkInfo): GeneratedPackTextures {
  const W = 768;
  const H = 1344;
  const isGold = info.bannerId === 'featured';
  const headerH = Math.round(H * 0.21);

  // 1. FRONT SATIN WRAPPER TEXTURE
  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = W;
  frontCanvas.height = H;
  const fctx = frontCanvas.getContext('2d')!;

  // Rich luminous satin-jewel backdrop (matching Pokémon TCG Pocket's soft vibrant look!)
  const bg = fctx.createLinearGradient(0, headerH, W, H);
  if (isGold) {
    bg.addColorStop(0, '#3e2d11');
    bg.addColorStop(0.32, '#5c3f14');
    bg.addColorStop(0.62, '#2d2438');
    bg.addColorStop(1, '#3b290e');
  } else {
    bg.addColorStop(0, '#362266');
    bg.addColorStop(0.35, '#523494');
    bg.addColorStop(0.68, '#2d295c');
    bg.addColorStop(1, '#26184a');
  }
  fctx.fillStyle = bg;
  fctx.fillRect(0, 0, W, H);

  // Soft ethereal inner glow behind center artwork
  const aura = fctx.createRadialGradient(W / 2, H * 0.56, 30, W / 2, H * 0.56, 440);
  if (isGold) {
    aura.addColorStop(0, 'rgba(255, 238, 165, 0.78)');
    aura.addColorStop(0.38, 'rgba(250, 204, 21, 0.36)');
    aura.addColorStop(0.75, 'rgba(196, 130, 255, 0.14)');
    aura.addColorStop(1, 'rgba(0,0,0,0)');
  } else {
    aura.addColorStop(0, 'rgba(224, 200, 255, 0.80)');
    aura.addColorStop(0.4, 'rgba(167, 139, 250, 0.38)');
    aura.addColorStop(0.78, 'rgba(96, 165, 250, 0.16)');
    aura.addColorStop(1, 'rgba(0,0,0,0)');
  }
  fctx.fillStyle = aura;
  fctx.fillRect(0, headerH, W, H - headerH);

  // Soft swirling energy arcs behind centerpiece (like Pocket's luminous energy trails!)
  fctx.save();
  fctx.translate(W / 2, H * 0.56);
  for (let i = 0; i < 4; i++) {
    fctx.beginPath();
    fctx.ellipse(0, 0, 260 + i * 26, 160 + i * 22, (i * Math.PI) / 4, 0, Math.PI * 2);
    fctx.strokeStyle = isGold
      ? `rgba(254, 240, 138, ${0.26 - i * 0.05})`
      : `rgba(221, 214, 254, ${0.28 - i * 0.05})`;
    fctx.lineWidth = 4 - i * 0.6;
    fctx.stroke();
  }
  fctx.restore();

  // Floating soft bokeh sparkle dots
  fctx.save();
  for (let i = 0; i < 28; i++) {
    const sx = 80 + ((i * 197) % (W - 160));
    const sy = headerH + 60 + ((i * 263) % (H - headerH - 220));
    const sr = 3 + (i % 5) * 2.2;
    const g = fctx.createRadialGradient(sx, sy, 0, sx, sy, sr * 2.5);
    g.addColorStop(0, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    fctx.fillStyle = g;
    fctx.beginPath();
    fctx.arc(sx, sy, sr * 2.5, 0, Math.PI * 2);
    fctx.fill();
  }
  fctx.restore();

  // Top Pocket-Style Tear-Off Header & Bottom Soft Crimp
  drawSoftFoilHeader(fctx, W, H, isGold, isGold ? 'S1' : 'P1');
  drawSoftBottomCrimp(fctx, W, H, isGold);

  // Centerpiece Featured Crest Medallion
  const cx = W / 2;
  const cy = H * 0.54;

  fctx.save();
  // Soft luminous halo behind pentagon
  const halo = fctx.createRadialGradient(cx, cy, 80, cx, cy, 235);
  halo.addColorStop(0, isGold ? 'rgba(255,245,180,0.55)' : 'rgba(233,213,255,0.55)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  fctx.fillStyle = halo;
  fctx.beginPath();
  fctx.arc(cx, cy, 235, 0, Math.PI * 2);
  fctx.fill();

  drawPentagon(fctx, cx, cy, 184);
  const coreGrad = fctx.createLinearGradient(cx - 170, cy - 170, cx + 170, cy + 170);
  if (isGold) {
    coreGrad.addColorStop(0, '#fffbeb');
    coreGrad.addColorStop(0.32, '#fde047');
    coreGrad.addColorStop(0.7, '#d97706');
    coreGrad.addColorStop(1, '#fef08a');
  } else {
    coreGrad.addColorStop(0, '#faf5ff');
    coreGrad.addColorStop(0.35, '#c4b5fd');
    coreGrad.addColorStop(0.72, '#7c3aed');
    coreGrad.addColorStop(1, '#93c5fd');
  }
  fctx.fillStyle = coreGrad;
  fctx.fill();
  fctx.lineWidth = 7;
  fctx.strokeStyle = 'rgba(255,255,255,0.92)';
  fctx.stroke();

  drawPentagon(fctx, cx, cy, 152);
  fctx.fillStyle = isGold ? 'rgba(28, 22, 14, 0.84)' : 'rgba(22, 16, 44, 0.84)';
  fctx.fill();

  fctx.fillStyle = '#ffffff';
  fctx.font = '800 112px "Space Grotesk", system-ui, sans-serif';
  fctx.textAlign = 'center';
  fctx.textBaseline = 'middle';
  fctx.fillText(info.featuredInitials.slice(0, 2).toUpperCase(), cx, cy - 10);

  fctx.fillStyle = isGold ? '#fde047' : '#d8b4fe';
  fctx.font = '700 28px system-ui, sans-serif';
  fctx.fillText('★ ★ ★ ★ ★', cx, cy + 78);
  fctx.restore();

  // Overall Marks Pill
  if (info.featuredOverall !== undefined) {
    fctx.save();
    drawRoundedRect(fctx, cx - 128, cy + 206, 256, 52, 26);
    fctx.fillStyle = 'rgba(18, 16, 28, 0.78)';
    fctx.fill();
    fctx.strokeStyle = isGold ? 'rgba(254,240,138,0.85)' : 'rgba(221,214,254,0.85)';
    fctx.lineWidth = 3;
    fctx.stroke();
    fctx.fillStyle = '#ffffff';
    fctx.font = '700 24px "JetBrains Mono", monospace';
    fctx.textAlign = 'center';
    fctx.textBaseline = 'middle';
    fctx.fillText(`OVERALL ${info.featuredOverall.toFixed(1)}`, cx, cy + 232);
    fctx.restore();
  }

  // Soft Glowing Pack Title near bottom
  fctx.save();
  fctx.textAlign = 'center';
  fctx.fillStyle = '#ffffff';
  fctx.shadowColor = 'rgba(0,0,0,0.45)';
  fctx.shadowBlur = 14;
  fctx.font = '800 50px "Space Grotesk", system-ui, sans-serif';
  fctx.fillText(info.bannerTitle.toUpperCase(), cx, H - 235);
  fctx.shadowBlur = 0;

  fctx.fillStyle = isGold ? '#fef08a' : '#e9d5ff';
  fctx.font = '600 24px "Space Grotesk", system-ui, sans-serif';
  fctx.fillText(`FEATURING ${info.featuredName.toUpperCase()}`, cx, H - 186);

  // Compact bottom info capsule
  drawRoundedRect(fctx, 96, H - 144, W - 192, 46, 23);
  fctx.fillStyle = 'rgba(15, 14, 24, 0.56)';
  fctx.fill();
  fctx.fillStyle = 'rgba(255,255,255,0.92)';
  fctx.font = '700 18px "JetBrains Mono", monospace';
  fctx.fillText(`${info.cardCountLabel.toUpperCase()} · 5★ = 80+ PTS`, cx, H - 115);
  fctx.restore();

  drawSoftSatinShading(fctx, W, H);

  // 2. BACK SATIN WRAPPER TEXTURE (Soft satin violet/gold + center fin seam + barcode)
  const backCanvas = document.createElement('canvas');
  backCanvas.width = W;
  backCanvas.height = H;
  const bctx = backCanvas.getContext('2d')!;
  bctx.fillStyle = isGold ? '#38280e' : '#311f5e';
  bctx.fillRect(0, 0, W, H);
  drawSoftFoilHeader(bctx, W, H, isGold, isGold ? 'S1' : 'P1');
  drawSoftBottomCrimp(bctx, W, H, isGold);

  const seamGrad = bctx.createLinearGradient(W / 2 - 42, 0, W / 2 + 42, 0);
  seamGrad.addColorStop(0, 'rgba(0,0,0,0.22)');
  seamGrad.addColorStop(0.45, 'rgba(255,255,255,0.22)');
  seamGrad.addColorStop(0.55, 'rgba(0,0,0,0.25)');
  seamGrad.addColorStop(1, 'rgba(0,0,0,0)');
  bctx.fillStyle = seamGrad;
  bctx.fillRect(W / 2 - 42, headerH, 84, H - headerH - 68);

  bctx.fillStyle = 'rgba(255,255,255,0.85)';
  bctx.font = '700 24px "Space Grotesk", sans-serif';
  bctx.textAlign = 'center';
  bctx.fillText('FACET COLLECTIBLE PACK', W / 2, 420);
  bctx.fillStyle = 'rgba(255,255,255,0.62)';
  bctx.font = '500 18px "JetBrains Mono", monospace';
  bctx.fillText('5★ BASE 0.6% · SOFT 74 · HARD 90', W / 2, 466);
  bctx.fillText('4★ BASE 5.1% · GUARANTEED EVERY 10', W / 2, 500);

  drawRoundedRect(bctx, W / 2 - 136, H - 290, 272, 114, 14);
  bctx.fillStyle = 'rgba(255,255,255,0.92)';
  bctx.fill();
  bctx.fillStyle = '#111118';
  for (let x = W / 2 - 110; x < W / 2 + 110; x += 9) {
    const bw = ((x * 7) % 5) + 2;
    bctx.fillRect(x, H - 274, bw, 70);
  }
  bctx.font = '600 15px "JetBrains Mono", monospace';
  bctx.fillText('0 80500 00090 4', W / 2, H - 186);
  drawSoftSatinShading(bctx, W, H);

  // 3. SOFT SUBTLE BUMP MAP (Gentle foil micro-creases, NOT harsh ridges)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 896;
  const mctx = bumpCanvas.getContext('2d')!;
  mctx.fillStyle = '#808080';
  mctx.fillRect(0, 0, 512, 896);

  // Soft subtle crimp ticks only at extreme top & bottom
  for (const [ys, bh] of [
    [0, 28],
    [896 - 44, 44],
  ] as const) {
    for (let x = 0; x < 512; x += 10) {
      mctx.fillStyle = '#a8a8a8';
      mctx.fillRect(x, ys, 3, bh);
      mctx.fillStyle = '#606060';
      mctx.fillRect(x + 5, ys, 3, bh);
    }
  }

  // Gentle soft vertical foil ripples near left/right side folds
  const foldL = mctx.createLinearGradient(0, 0, 72, 0);
  foldL.addColorStop(0, '#707070');
  foldL.addColorStop(0.5, '#969696');
  foldL.addColorStop(1, '#808080');
  mctx.fillStyle = foldL;
  mctx.fillRect(0, 0, 72, 896);

  const foldR = mctx.createLinearGradient(440, 0, 512, 0);
  foldR.addColorStop(0, '#808080');
  foldR.addColorStop(0.5, '#969696');
  foldR.addColorStop(1, '#707070');
  mctx.fillStyle = foldR;
  mctx.fillRect(440, 0, 72, 896);

  // 4. SOFT SATIN ROUGHNESS MAP (Silky soft matte-satin foil like Pokémon TCG Pocket!)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 896;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#929292'; // Soft silky satin (~0.57 roughness)
  rctx.fillRect(0, 0, 512, 896);
  // Slightly glossier central medallion & side folds
  drawPentagon(rctx, 256, 896 * 0.54, 126);
  rctx.fillStyle = '#5e5e5e';
  rctx.fill();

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

  return {
    frontMap,
    backMap,
    bumpMap,
    roughnessMap,
    dispose: () => {
      frontMap.dispose();
      backMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}
