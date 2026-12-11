import { cn } from '../../utils';

/**
 * Switch — a labelled toggle with a plain-language description.
 */
export function Switch({ checked, onChange, label, description, disabled = false, className = '' }) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-start justify-between gap-4',
        disabled && 'cursor-not-allowed opacity-60',
        className
      )}
    >
      <span className="min-w-0">
        <span className="block text-[13.5px] font-medium text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-[12.5px] leading-snug text-muted">{description}</span>}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className={cn(
            'h-5 w-9 rounded-full border transition-colors duration-150',
            checked ? 'border-brand bg-brand' : 'border-line-strong bg-cloth-2',
            'peer-focus-visible:ring-2 peer-focus-visible:ring-brand/30 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-cloth'
          )}
        />
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-150',
            checked && 'translate-x-4'
          )}
        />
      </span>
    </label>
  );
}

export default Switch;
