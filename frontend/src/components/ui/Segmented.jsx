import { cn } from '../../utils';

/**
 * Segmented — a small set of mutually exclusive options.
 * Uses aria-pressed buttons so it works with a keyboard and a screen reader.
 */
export function Segmented({ options, value, onChange, ariaLabel, className = '', size = 'md' }) {
  const sizes = {
    sm: 'h-7 px-2.5 text-[12px]',
    md: 'h-8 px-3 text-[12.5px]',
  };

  return (
    <div
      className={cn('inline-flex rounded-field border border-line bg-cloth p-0.5', className)}
      role="group"
      aria-label={ariaLabel}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={active}
            className={cn(
              'rounded-[6px] font-medium transition-colors',
              sizes[size],
              active ? 'bg-brand text-white' : 'text-muted hover:text-ink'
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export default Segmented;
