import type { MotionMode } from '../types/facet';

const PAPER_BITS = ['var(--facet-accent)', 'var(--facet-secondary)', '#eeeadd', '#ff6b6b'];

/** Bits of cut paper thrown out of an element. Drawn over the page, so scrolling areas never resize. */
export function burst(from: HTMLElement, motion: MotionMode, pieces = 22) {
  if (motion === 'reduced') return;
  const rect = from.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText =
    `position:fixed;z-index:70;pointer-events:none;left:${rect.left + rect.width / 2}px;top:${rect.top + rect.height / 2}px`;

  const ring = document.createElement('i');
  ring.style.cssText =
    'position:absolute;width:64px;height:64px;margin:-32px;border-radius:50%;border:3px solid var(--facet-accent)';
  layer.append(ring);
  ring.animate(
    [{ transform: 'scale(0.2)', opacity: 0.9 }, { transform: 'scale(2.1)', opacity: 0, borderWidth: '0.5px' }],
    { duration: 560, easing: 'cubic-bezier(0.1, 0.7, 0.3, 1)', fill: 'forwards' },
  );

  const count = motion === 'balanced' ? Math.ceil(pieces / 2) : pieces;
  const flights = Array.from({ length: count }, (_, i) => {
    const bit = document.createElement('i');
    const width = 5 + Math.random() * 6;
    bit.style.cssText =
      `position:absolute;width:${width}px;height:${width * (0.45 + Math.random() * 0.5)}px;` +
      `border-radius:1px;background:${PAPER_BITS[i % PAPER_BITS.length]};box-shadow:0 1px 2px rgb(0 0 0 / 0.3)`;
    layer.append(bit);
    const angle = ((i + Math.random() * 0.8) / count) * Math.PI * 2;
    const reach = 48 + Math.random() * 74;
    const x = Math.cos(angle) * (reach + rect.width / 3);
    const y = Math.sin(angle) * reach - 26;
    const spin = (Math.random() - 0.5) * 900;
    return bit.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.3)', easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)' },
        {
          transform: `translate(${x}px, ${y}px) rotate(${spin * 0.6}deg)`,
          opacity: 1,
          offset: 0.45,
          easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)',
        },
        { transform: `translate(${x * 1.12}px, ${y + 80 + Math.random() * 40}px) rotate(${spin}deg)`, opacity: 0 },
      ],
      { duration: 850 + Math.random() * 450, fill: 'forwards' },
    ).finished;
  });
  document.body.append(layer);
  void Promise.allSettled(flights).then(() => layer.remove());
}

/** A reaction bubbling up from where it was picked. */
export function popEmoji(from: HTMLElement, emoji: string, motion: MotionMode) {
  if (motion === 'reduced') return;
  const rect = from.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText =
    `position:fixed;z-index:70;pointer-events:none;left:${rect.left + rect.width / 2}px;top:${rect.top + rect.height / 2}px`;
  const flights = Array.from({ length: motion === 'balanced' ? 3 : 7 }, (_, i) => {
    const bit = document.createElement('i');
    bit.textContent = emoji;
    bit.style.cssText = `position:absolute;font-style:normal;line-height:1;font-size:${i === 0 ? 34 : 14 + Math.random() * 12}px`;
    layer.append(bit);
    const x = i === 0 ? 0 : (Math.random() - 0.5) * 130;
    const y = i === 0 ? -64 : -50 - Math.random() * 80;
    const tilt = (Math.random() - 0.5) * 70;
    return bit.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.2)', opacity: 1, easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)' },
        { transform: `translate(calc(-50% + ${x * 0.8}px), calc(-50% + ${y * 0.8}px)) scale(1.15) rotate(${tilt}deg)`, opacity: 1, offset: 0.5 },
        { transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y - 26}px)) scale(0.7) rotate(${tilt * 1.4}deg)`, opacity: 0 },
      ],
      { duration: 700 + Math.random() * 350, fill: 'both' },
    ).finished;
  });
  document.body.append(layer);
  void Promise.allSettled(flights).then(() => layer.remove());
}

/** Points out the message a jump landed on. Only a colour change, so it runs with reduced motion too. */
export function flashMessage(row: HTMLElement) {
  row.animate(
    [
      { backgroundColor: 'transparent' },
      { backgroundColor: 'color-mix(in srgb, var(--facet-accent) 26%, transparent)', offset: 0.3 },
      { backgroundColor: 'color-mix(in srgb, var(--facet-accent) 26%, transparent)', offset: 0.55 },
      { backgroundColor: 'transparent' },
    ],
    { duration: 1700, easing: 'ease-in-out' },
  );
}

/** Your name gets highlighted by hand: the marker sweeps across it, the name pops, the message takes the knock. */
export function strikeTag(name: HTMLElement, motion: MotionMode) {
  if (motion === 'reduced') return;
  name.animate(
    [{ backgroundSize: '0% 100%' }, { backgroundSize: '100% 100%' }],
    { duration: 300, delay: 160, easing: 'cubic-bezier(0.6, 0, 0.2, 1)', fill: 'backwards' },
  );
  const pop = name.animate(
    [
      { transform: 'none' },
      { transform: 'scale(1.32) rotate(-5deg)', offset: 0.3 },
      { transform: 'scale(0.94) rotate(2deg)', offset: 0.6 },
      { transform: 'none' },
    ],
    { duration: 520, delay: 430, easing: 'ease-out' },
  );
  name.closest('[data-bubble]')?.animate(
    [
      { transform: 'none' },
      { transform: 'translateY(-7px) rotate(-1.6deg)', offset: 0.25 },
      { transform: 'translateY(2px) rotate(0.9deg)', offset: 0.55 },
      { transform: 'translateY(-1px) rotate(-0.3deg)', offset: 0.8 },
      { transform: 'none' },
    ],
    { duration: 640, delay: 430, easing: 'ease-out' },
  );
  window.setTimeout(() => {
    if (pop.playState !== 'idle' && name.isConnected) burst(name, motion);
  }, 500);
}
