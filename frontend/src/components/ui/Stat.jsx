import { cn } from '../../utils';

/**
 * Stat — a number with a plain-language label. No icon tile.
 */
export function Stat({ label, value, hint, tone = 'default', className = '' }) {
  const toneClass = {
    default: 'text-ink',
    brand: 'text-brand',
    ticket: 'text-ticket',
    ready: 'text-ready',
  }[tone];

  return (
    <div className={cn('px-4 py-3.5', className)}>
      <p className="text-[12.5px] leading-snug text-muted">{label}</p>
      <p className={cn('tnum mt-1 font-display text-[27px] leading-none', toneClass)}>{value}</p>
      {hint && <p className="mt-1.5 text-[12px] leading-snug text-muted">{hint}</p>}
    </div>
  );
}

export function StatBand({ children, className = '' }) {
  return (
    <div
      className={cn(
        'grid divide-y divide-line rounded-panel border border-line bg-cloth shadow-panel sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x',
        className
      )}
    >
      {children}
    </div>
  );
}

export default Stat;
