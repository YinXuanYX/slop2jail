import { Lock } from 'lucide-react';

export function GatedNotice({ title, description }: { title: string; description: string }) {
  return (
    <div className="tray flex flex-col items-center px-6 py-14 text-center">
      <Lock aria-hidden="true" className="mb-4 size-9 text-[var(--app-secondary-fg)]" />
      <h2 className="font-display text-2xl font-extrabold tracking-[-0.03em]">{title}</h2>
      <p className="mt-2 max-w-xl text-base leading-relaxed text-[var(--facet-text-muted)]">{description}</p>
    </div>
  );
}
