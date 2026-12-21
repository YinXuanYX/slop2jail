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

function drawCrimpBand(ctx: CanvasRenderingContext2D, w: number, yStart: number, bandH: number, isGold: boolean) {
  const grad = ctx.createLinearGradient(0, yStart, w, yStart + bandH);
  if (isGold) {
    grad.addColorStop(0, '#5a4312');
    grad.addColorStop(0.22, '#e8c45f');
    grad.addColorStop(0.45, '#fff3b8');
    grad.addColorStop(0.7, '#b78522');
    grad.addColorStop(1, '#4c3810');
  } else {
    grad.addColorStop(0, '#272442');
    grad.addColorStop(0.25, '#8c7be8');
    grad.addColorStop(0.5, '#e5ddff');
    grad.addColorStop(0.78, '#5a4ba8');
    grad.addColorStop(1, '#1e1c33');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, yStart, w, bandH);

  // Vertical metallic crimp ribs (signature Pokemon TCG Pocket booster seal)
  const ribSpacing = 12;
  for (let x = 0; x < w; x += ribSpacing) {
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(x, yStart, 3, bandH);
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(x + 4, yStart, 4, bandH);
  }

  // Horizontal embossed heat-seal groove
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, yStart + bandH - 5, w, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.32)';
  ctx.fillRect(0, yStart + 2, w, 3);
}

function drawFoilCreases(ctx: CanvasRenderingContext2D, w: number, h: number) {
  // Subtle cylindrical pouch lighting + realistic mylar foil crinkles along seams
  const cyl = ctx.createLinearGradient(0, 0, w, 0);
  cyl.addColorStop(0, 'rgba(0,0,0,0.42)');
  cyl.addColorStop(0.12, 'rgba(255,255,255,0.12)');
  cyl.addColorStop(0.28, 'rgba(0,0,0,0.04)');
  cyl.addColorStop(0.5, 'rgba(255,255,255,0.14)');
  cyl.addColorStop(0.74, 'rgba(0,0,0,0.05)');
  cyl.addColorStop(0.9, 'rgba(255,255,255,0.10)');
  cyl.addColorStop(1, 'rgba(0,0,0,0.44)');
  ctx.fillStyle = cyl;
  ctx.fillRect(0, 0, w, h);

  // Diagonal foil shimmer bands
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const holo = ctx.createLinearGradient(0, 0, w, h);
  holo.addColorStop(0.0, 'rgba(255,255,255,0)');
  holo.addColorStop(0.26, 'rgba(130,245,255,0.09)');
  holo.addColorStop(0.42, 'rgba(255,220,115,0.14)');
  holo.addColorStop(0.56, 'rgba(196,130,255,0.11)');
  holo.addColorStop(0.75, 'rgba(210,255,120,0.08)');
  holo.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = holo;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

export function createBoosterPackTextures(info: PackArtworkInfo): GeneratedPackTextures {
  const W = 768;
  const H = 1344;
  const isGold = info.bannerId === 'featured';

  // 1. FRONT WRAPPER TEXTURE
  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = W;
  frontCanvas.height = H;
  const fctx = frontCanvas.getContext('2d')!;

  // Base metallic foil gradient
  const bg = fctx.createLinearGradient(0, 0, W, H);
  if (isGold) {
    bg.addColorStop(0, '#191408');
    bg.addColorStop(0.22, '#2d210b');
    bg.addColorStop(0.5, '#13111c');
    bg.addColorStop(0.78, '#261e0c');
    bg.addColorStop(1, '#100d07');
  } else {
    bg.addColorStop(0, '#0f0e1d');
    bg.addColorStop(0.28, '#1f183d');
    bg.addColorStop(0.55, '#101428');
    bg.addColorStop(0.82, '#21173b');
    bg.addColorStop(1, '#0b0c16');
  }
  fctx.fillStyle = bg;
  fctx.fillRect(0, 0, W, H);

  // Radial spotlight aura behind central emblem (classic Pocket pack glow)
  const aura = fctx.createRadialGradient(W / 2, H * 0.49, 24, W / 2, H * 0.49, 410);
  if (isGold) {
    aura.addColorStop(0, 'rgba(255, 224, 110, 0.72)');
    aura.addColorStop(0.32, 'rgba(250, 190, 35, 0.34)');
    aura.addColorStop(0.65, 'rgba(205, 255, 77, 0.12)');
    aura.addColorStop(1, 'rgba(0,0,0,0)');
  } else {
    aura.addColorStop(0, 'rgba(186, 155, 255, 0.68)');
    aura.addColorStop(0.35, 'rgba(120, 96, 245, 0.32)');
    aura.addColorStop(0.68, 'rgba(96, 165, 250, 0.14)');
    aura.addColorStop(1, 'rgba(0,0,0,0)');
  }
  fctx.fillStyle = aura;
  fctx.fillRect(0, 0, W, H);

  // Geometric prism sunbeams radiating from center
  fctx.save();
  fctx.translate(W / 2, H * 0.49);
  for (let i = 0; i < 18; i++) {
    fctx.rotate((Math.PI * 2) / 18);
    const rayGrad = fctx.createLinearGradient(0, 0, 0, -480);
    rayGrad.addColorStop(0, isGold ? 'rgba(255,234,148,0.20)' : 'rgba(196,174,255,0.20)');
    rayGrad.addColorStop(1, 'rgba(255,255,255,0)');
    fctx.fillStyle = rayGrad;
    fctx.beginPath();
    fctx.moveTo(0, 0);
    fctx.lineTo(-22, -480);
    fctx.lineTo(22, -480);
    fctx.closePath();
    fctx.fill();
  }
  fctx.restore();

  // Subtle foil diamond lattice pattern across body
  fctx.save();
  fctx.strokeStyle = isGold ? 'rgba(250,204,21,0.08)' : 'rgba(178,154,255,0.08)';
  fctx.lineWidth = 1.5;
  const step = 48;
  for (let y = 140; y < H - 140; y += step) {
    for (let x = 24; x < W - 24; x += step) {
      fctx.beginPath();
      fctx.moveTo(x, y - 16);
      fctx.lineTo(x + 16, y);
      fctx.lineTo(x, y + 16);
      fctx.lineTo(x - 16, y);
      fctx.closePath();
      fctx.stroke();
    }
  }
  fctx.restore();

  // Top & Bottom Metallic Crimped Seals
  drawCrimpBand(fctx, W, 0, 128, isGold);
  drawCrimpBand(fctx, W, H - 118, 118, isGold);

  // Subtle perforated tear-guide strip right under top crimp
  fctx.save();
  fctx.strokeStyle = isGold ? 'rgba(255,235,140,0.65)' : 'rgba(210,194,255,0.65)';
  fctx.lineWidth = 3;
  fctx.setLineDash([12, 10]);
  fctx.beginPath();
  fctx.moveTo(28, 152);
  fctx.lineTo(W - 28, 152);
  fctx.stroke();
  fctx.restore();

  // Outer metallic framing border on wrapper
  fctx.save();
  drawRoundedRect(fctx, 34, 174, W - 68, H - 320, 34);
  fctx.strokeStyle = isGold ? 'rgba(250,204,21,0.52)' : 'rgba(178,154,255,0.52)';
  fctx.lineWidth = 4;
  fctx.stroke();

  drawRoundedRect(fctx, 48, 188, W - 96, H - 348, 24);
  fctx.strokeStyle = 'rgba(255,255,255,0.16)';
  fctx.lineWidth = 1.5;
  fctx.stroke();
  fctx.restore();

  // Top series header emblem (like Pokemon TCG Pocket logo crest)
  fctx.save();
  drawRoundedRect(fctx, W / 2 - 190, 214, 380, 74, 37);
  const pillGrad = fctx.createLinearGradient(W / 2 - 190, 214, W / 2 + 190, 288);
  pillGrad.addColorStop(0, isGold ? 'rgba(250,204,21,0.22)' : 'rgba(178,154,255,0.22)');
  pillGrad.addColorStop(1, 'rgba(15,15,24,0.85)');
  fctx.fillStyle = pillGrad;
  fctx.fill();
  fctx.strokeStyle = isGold ? '#facc15' : '#b29aff';
  fctx.lineWidth = 2.5;
  fctx.stroke();

  fctx.fillStyle = isGold ? '#fef08a' : '#e4dcff';
  fctx.font = '700 22px "Space Grotesk", system-ui, sans-serif';
  fctx.textAlign = 'center';
  fctx.fillText('FACET COLLECTIBLE SERIES', W / 2, 248);
  fctx.fillStyle = '#c4c4d8';
  fctx.font = '600 15px "JetBrains Mono", monospace';
  fctx.fillText((info.weekLabel || 'PERMANENT EDITION').toUpperCase(), W / 2, 273);
  fctx.restore();

  // Central Medallion Crest (Hero Featured Art on Booster Pack)
  const cx = W / 2;
  const cy = H * 0.49;

  // Outer rotating double ring
  fctx.save();
  fctx.strokeStyle = isGold ? 'rgba(250,204,21,0.75)' : 'rgba(178,154,255,0.75)';
  fctx.lineWidth = 5;
  fctx.beginPath();
  fctx.arc(cx, cy, 204, 0, Math.PI * 2);
  fctx.stroke();

  fctx.strokeStyle = 'rgba(255,255,255,0.28)';
  fctx.lineWidth = 2;
  fctx.setLineDash([8, 12]);
  fctx.beginPath();
  fctx.arc(cx, cy, 222, 0, Math.PI * 2);
  fctx.stroke();
  fctx.setLineDash([]);

  // Faceted Pentagon Core
  drawPentagon(fctx, cx, cy, 178);
  const coreGrad = fctx.createLinearGradient(cx - 160, cy - 160, cx + 160, cy + 160);
  if (isGold) {
    coreGrad.addColorStop(0, '#fff4b8');
    coreGrad.addColorStop(0.25, '#facc15');
    coreGrad.addColorStop(0.55, '#a16207');
    coreGrad.addColorStop(0.85, '#1e1b2e');
    coreGrad.addColorStop(1, '#d4ff4d');
  } else {
    coreGrad.addColorStop(0, '#e9dfff');
    coreGrad.addColorStop(0.28, '#9f7aea');
    coreGrad.addColorStop(0.6, '#3b2d7a');
    coreGrad.addColorStop(0.85, '#161b33');
    coreGrad.addColorStop(1, '#60a5fa');
  }
  fctx.fillStyle = coreGrad;
  fctx.fill();
  fctx.lineWidth = 6;
  fctx.strokeStyle = '#ffffff';
  fctx.stroke();

  // Inner dark pentagon plate
  drawPentagon(fctx, cx, cy, 146);
  fctx.fillStyle = 'rgba(12, 12, 20, 0.86)';
  fctx.fill();
  fctx.lineWidth = 3;
  fctx.strokeStyle = isGold ? '#facc15' : '#b29aff';
  fctx.stroke();

  // Featured initials or Prism glyph inside medallion
  fctx.fillStyle = '#ffffff';
  fctx.font = '800 108px "Space Grotesk", system-ui, sans-serif';
  fctx.textAlign = 'center';
  fctx.textBaseline = 'middle';
  fctx.fillText(info.featuredInitials.slice(0, 2).toUpperCase(), cx, cy - 8);

  // 5-star row inside bottom of medallion
  fctx.fillStyle = isGold ? '#facc15' : '#c4b5fd';
  fctx.font = '700 28px system-ui, sans-serif';
  fctx.fillText('★ ★ ★ ★ ★', cx, cy + 78);
  fctx.restore();

  // Overall score foil pill right beneath medallion
  if (info.featuredOverall !== undefined) {
    fctx.save();
    drawRoundedRect(fctx, cx - 125, cy + 226, 250, 52, 26);
    fctx.fillStyle = 'rgba(10, 10, 16, 0.88)';
    fctx.fill();
    fctx.strokeStyle = isGold ? '#facc15' : '#b29aff';
    fctx.lineWidth = 3;
    fctx.stroke();
    fctx.fillStyle = isGold ? '#fde047' : '#d8b4fe';
    fctx.font = '700 24px "JetBrains Mono", monospace';
    fctx.textAlign = 'center';
    fctx.textBaseline = 'middle';
    fctx.fillText(`OVERALL ${info.featuredOverall.toFixed(1)}`, cx, cy + 252);
    fctx.restore();
  }

  // Banner Title Typography (bold metallic TCG pack typography)
  fctx.save();
  fctx.textAlign = 'center';
  fctx.fillStyle = '#ffffff';
  fctx.shadowColor = isGold ? 'rgba(250,204,21,0.55)' : 'rgba(178,154,255,0.55)';
  fctx.shadowBlur = 22;
  fctx.font = '800 54px "Space Grotesk", system-ui, sans-serif';
  fctx.fillText(info.bannerTitle.toUpperCase(), cx, H - 322);
  fctx.shadowBlur = 0;

  // Featured person subtitle
  fctx.fillStyle = isGold ? '#fde68a' : '#ddd6fe';
  fctx.font = '600 26px "Space Grotesk", system-ui, sans-serif';
  fctx.fillText(`FEATURING ${info.featuredName.toUpperCase()}`, cx, H - 270);

  // Bottom collector foil specs strip
  drawRoundedRect(fctx, 84, H - 224, W - 168, 56, 16);
  fctx.fillStyle = 'rgba(0,0,0,0.48)';
  fctx.fill();
  fctx.strokeStyle = 'rgba(255,255,255,0.18)';
  fctx.lineWidth = 1.5;
  fctx.stroke();

  fctx.fillStyle = '#e5e7eb';
  fctx.font = '700 20px "JetBrains Mono", monospace';
  fctx.textAlign = 'left';
  fctx.fillText(info.cardCountLabel.toUpperCase(), 112, H - 189);
  fctx.textAlign = 'right';
  fctx.fillStyle = isGold ? '#facc15' : '#c4b5fd';
  fctx.fillText('5★ = 80+ PTS · PITY ON', W - 112, H - 189);
  fctx.restore();

  // Overlay realistic mylar foil lighting & holo sheen
  drawFoilCreases(fctx, W, H);

  // 2. BACK WRAPPER TEXTURE (Metallic foil seam + barcode + specs like Pokemon TCG Pocket!)
  const backCanvas = document.createElement('canvas');
  backCanvas.width = W;
  backCanvas.height = H;
  const bctx = backCanvas.getContext('2d')!;
  bctx.fillStyle = isGold ? '#17140d' : '#121120';
  bctx.fillRect(0, 0, W, H);
  drawCrimpBand(bctx, W, 0, 128, isGold);
  drawCrimpBand(bctx, W, H - 118, 118, isGold);

  // Center vertical heat-seal fin seam (classic real booster pack back!)
  const seamGrad = bctx.createLinearGradient(W / 2 - 44, 0, W / 2 + 44, 0);
  seamGrad.addColorStop(0, 'rgba(0,0,0,0.45)');
  seamGrad.addColorStop(0.42, 'rgba(255,255,255,0.22)');
  seamGrad.addColorStop(0.5, 'rgba(255,255,255,0.42)');
  seamGrad.addColorStop(0.58, 'rgba(0,0,0,0.52)');
  seamGrad.addColorStop(1, 'rgba(0,0,0,0)');
  bctx.fillStyle = seamGrad;
  bctx.fillRect(W / 2 - 44, 128, 88, H - 246);

  // Back legal/odds print + barcode
  bctx.fillStyle = 'rgba(255,255,255,0.62)';
  bctx.font = '700 24px "Space Grotesk", sans-serif';
  bctx.textAlign = 'center';
  bctx.fillText('FACET TRADING CARD PACK', W / 2, 300);
  bctx.fillStyle = 'rgba(255,255,255,0.38)';
  bctx.font = '500 18px "JetBrains Mono", monospace';
  bctx.fillText('5★ BASE 0.6% · SOFT 74 · HARD 90', W / 2, 350);
  bctx.fillText('4★ BASE 5.1% · GUARANTEED EVERY 10', W / 2, 384);

  // Crisp barcode box at bottom back
  drawRoundedRect(bctx, W / 2 - 140, H - 320, 280, 120, 12);
  bctx.fillStyle = 'rgba(255,255,255,0.88)';
  bctx.fill();
  bctx.fillStyle = '#09090f';
  for (let x = W / 2 - 115; x < W / 2 + 115; x += 9) {
    const bw = ((x * 7) % 5) + 2;
    bctx.fillRect(x, H - 302, bw, 74);
  }
  bctx.font = '600 15px "JetBrains Mono", monospace';
  bctx.fillText('0 80500 00090 4', W / 2, H - 210);
  drawFoilCreases(bctx, W, H);

  // 3. BUMP MAP (Crimped vertical seal grooves + foil crinkles + embossed emblem)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 896;
  const mctx = bumpCanvas.getContext('2d')!;
  mctx.fillStyle = '#808080';
  mctx.fillRect(0, 0, 512, 896);

  // Top & bottom crimp bump ribs
  for (const [ys, bh] of [
    [0, 86],
    [896 - 80, 80],
  ] as const) {
    for (let x = 0; x < 512; x += 8) {
      mctx.fillStyle = '#ffffff';
      mctx.fillRect(x, ys, 3, bh);
      mctx.fillStyle = '#202020';
      mctx.fillRect(x + 4, ys, 3, bh);
    }
  }

  // Embossed central pentagon relief
  drawPentagon(mctx, 256, 896 * 0.49, 124);
  mctx.strokeStyle = '#ececec';
  mctx.lineWidth = 6;
  mctx.stroke();

  // Gentle organic foil crinkle waves
  for (let i = 0; i < 24; i++) {
    const y = 110 + ((i * 29) % 660);
    const grd = mctx.createLinearGradient(0, y, 512, y + 36);
    grd.addColorStop(0, 'rgba(255,255,255,0.08)');
    grd.addColorStop(0.5, 'rgba(0,0,0,0.08)');
    grd.addColorStop(1, 'rgba(255,255,255,0.06)');
    mctx.fillStyle = grd;
    mctx.fillRect(0, y, 512, 24);
  }

  // 4. ROUGHNESS MAP (Glossy metallic body + shinier embossed seals & central foil)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 896;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#525252'; // Satin metallic mylar
  rctx.fillRect(0, 0, 512, 896);
  // Mirror-glossy crimp seals
  rctx.fillStyle = '#242424';
  rctx.fillRect(0, 0, 512, 86);
  rctx.fillRect(0, 896 - 80, 512, 80);
  // Extra glossy medallion foil
  drawPentagon(rctx, 256, 896 * 0.49, 130);
  rctx.fillStyle = '#1e1e1e';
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
