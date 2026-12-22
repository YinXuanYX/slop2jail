import { useLayoutEffect, useRef } from 'react';
import { type AvatarFeature, type AvatarStyle, type FacetAvatarSpec } from '../lib/avatar';
import { drawPortrait, type PortraitPlane } from '../lib/pixelPortrait';

// Catalogue crops are independent of the member's layer offsets.
const crops: Partial<Record<AvatarFeature, number[]>> = {
  lashes: [12, 17, 39, 26], eyes: [14, 19, 36, 24], brows: [14, 12, 36, 24], glasses: [11, 17, 42, 28],
  nose: [25, 31, 14, 14], mouth: [20, 36, 24, 16], beard: [11, 31, 42, 28],
  cheeks: [12, 18, 40, 40], earrings: [8, 36, 12, 12], outfit: [0, 24, 64, 64],
};

const accessoryCrops: Record<string, number[]> = {
  clip: [3, 7, 24, 24], flower: [3, 7, 24, 24], bow: [3, 6, 24, 24],
  pins: [6, 9, 18, 18], pencil: [1, 16, 20, 20], buds: [5, 26, 16, 16],
  lanyard: [14, 39, 36, 36], mask: [8, 18, 48, 48],
  cap: [4, -16, 56, 56], beanie: [4, -16, 56, 56],
};

const planes: PortraitPlane[] = ['background', 'backHair', 'body', 'head', 'foreground'];

export function PlayerPortrait({ style, palette, name, decorative, item, animate = false }: {
  style: AvatarStyle;
  palette: FacetAvatarSpec;
  name: string;
  decorative?: boolean;
  item?: AvatarFeature;
  animate?: boolean;
}) {
  const preview = animate && !item;
  const ref = useRef<HTMLDivElement>(null);
  const [x, y, w, h] = (item === 'accessory' ? accessoryCrops[style.accessory] : item && crops[item]) || [0, 0, 64, 64];
  useLayoutEffect(() => {
    const layers: Partial<Record<PortraitPlane, CanvasRenderingContext2D>> = {};
    ref.current?.querySelectorAll('canvas').forEach(canvas => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      layers[canvas.dataset.plane as PortraitPlane] = ctx;
    });
    const ctx = layers.background;
    if (!ctx) return;
    function paint(closure = 0) {
      if (!ctx) return;
      for (const layer of Object.values(layers)) layer.clearRect(0, 0, w, h);
      ctx.save();
      ctx.translate(-x, -y);
      drawPortrait(ctx, style, palette.primary, item, preview ? layers : undefined, closure);
      ctx.restore();
    }
    paint();
    if (!preview || ['none', 'closed', 'happy', 'wink'].includes(style.eyes) || style.glasses === 'sunglasses') return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer: number;
    // Ease into a blink and lift the eyelids again, without changing the saved expression.
    const frames = [0.3, 0.65, 1, 0.65, 0.3, 0];
    function step(index: number) {
      paint(frames[index]);
      timer = index === frames.length - 1
        ? window.setTimeout(() => step(0), 6500 + Math.random() * 2500)
        : window.setTimeout(() => step(index + 1), index === 2 ? 105 : 75);
    }
    function sync() {
      window.clearTimeout(timer);
      if (reduced.matches || document.hidden) paint();
      else timer = window.setTimeout(() => step(0), 5000);
    }
    sync();
    reduced.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.clearTimeout(timer);
      reduced.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [style, palette.primary, item, x, y, w, h, preview]);
  if (item && ['none', 'bald'].includes(style[item])) {
    return <span className="grid h-full place-items-center text-2xl text-[#87503f]" aria-hidden>&#8709;</span>;
  }
  return (
    <div ref={ref} data-portrait-preview={preview || undefined} role="img" aria-label={decorative ? undefined : name + ' portrait'}
      aria-hidden={decorative} className="relative h-full w-full overflow-hidden">
      {(preview ? planes : planes.slice(0, 1)).map(plane => (
        <canvas key={plane} data-plane={plane} width={w} height={h}
          className="absolute inset-0 h-full w-full" style={{ imageRendering: 'pixelated' }} />
      ))}
    </div>
  );
}
