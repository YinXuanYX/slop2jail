import { Mars, Venus } from 'lucide-react';

export function GenderIcon({ gender }: { gender?: string }) {
  if (gender !== 'male' && gender !== 'female') return null;
  const Icon = gender === 'male' ? Mars : Venus;
  const label = gender === 'male' ? 'Male' : 'Female';
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={`inline-flex shrink-0 align-[-0.08em] ${gender === 'male' ? 'text-[var(--gender-m)]' : 'text-[var(--gender-f)]'}`}
    >
      <Icon aria-hidden="true" className="size-[0.95em]" strokeWidth={2.4} />
    </span>
  );
}
