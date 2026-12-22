import { useRef, type KeyboardEvent } from 'react';

interface SegmentedControlProps<T extends string> {
  options: readonly { value: T; label: string; count?: number | string; disabled?: boolean }[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  mode?: 'tabs' | 'radio';
  size?: 'sm' | 'md';
  idPrefix?: string;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options, value, onChange, ariaLabel, mode = 'tabs', size = 'md', idPrefix, className = '',
}: SegmentedControlProps<T>) {
  const buttons = useRef(new Map<T, HTMLButtonElement>());
  const enabled = options.filter(option => !option.disabled);
  const tabStop = (enabled.find(option => option.value === value) ?? enabled[0])?.value;
  const tabs = mode === 'tabs';

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, current: T) {
    const index = enabled.findIndex(option => option.value === current);
    let next: (typeof enabled)[number] | undefined;
    switch (event.key) {
      case 'ArrowLeft':
        next = enabled[(index + enabled.length - 1) % enabled.length];
        break;
      case 'ArrowRight':
        next = enabled[(index + 1) % enabled.length];
        break;
      case 'ArrowUp':
        // Radiogroups also accept the vertical arrows; tablists stay horizontal.
        if (tabs) return;
        next = enabled[(index + enabled.length - 1) % enabled.length];
        break;
      case 'ArrowDown':
        if (tabs) return;
        next = enabled[(index + 1) % enabled.length];
        break;
      case 'Home':
        next = enabled[0];
        break;
      case 'End':
        next = enabled.at(-1);
        break;
      default:
        return;
    }
    event.preventDefault();
    if (next) {
      buttons.current.get(next.value)?.focus();
      if (next.value !== value) onChange(next.value);
    }
  }

  return (
    <div role={tabs ? 'tablist' : 'radiogroup'} aria-label={ariaLabel} className={`inline-flex max-w-full flex-wrap items-center gap-1 rounded-[11px] bg-[var(--facet-bg)] p-1 shadow-[inset_0_1px_4px_rgb(0_0_0/0.32),0_0_0_1px_var(--app-edge)] ${className}`}>
      {options.map(option => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            ref={node => {
              if (node) buttons.current.set(option.value, node);
              else buttons.current.delete(option.value);
            }}
            type="button"
            role={tabs ? 'tab' : 'radio'}
            id={tabs && idPrefix ? `${idPrefix}-tab-${option.value}` : undefined}
            aria-controls={tabs && idPrefix ? `${idPrefix}-panel-${option.value}` : undefined}
            aria-selected={tabs ? selected : undefined}
            aria-checked={tabs ? undefined : selected}
            data-active={selected}
            tabIndex={option.value === tabStop ? 0 : -1}
            disabled={option.disabled}
            onClick={() => { if (!selected) onChange(option.value); }}
            onKeyDown={event => handleKeyDown(event, option.value)}
            className={`app-segment flex min-w-0 cursor-pointer items-center gap-1.5 rounded-lg font-semibold hover:text-[var(--facet-text)] data-[active=true]:hover:text-[var(--facet-bg)] disabled:cursor-not-allowed disabled:opacity-50 ${size === 'sm' ? 'min-h-9 px-3 text-sm' : 'min-h-10 px-4 text-[15px]'}`}
          >
            <span>{option.label}</span>
            {option.count != null && <span className="font-mono-score text-[0.85em]">{option.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
