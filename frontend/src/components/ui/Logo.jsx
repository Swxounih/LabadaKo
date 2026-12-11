import { cn } from '../../utils';

export function LogoMark({ className = 'h-8 w-8', variant = 'brand' }) {
  const background = variant === 'nav' ? '#f5f6f3' : '#1e3a66';
  const line = variant === 'nav' ? '#1e3a66' : '#f5f6f3';
  const accent = variant === 'nav' ? '#4d6f9f' : '#a9c6ee';

  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill={background} />
      <path
        d="M8.5 11.5h15v4.2a3.3 3.3 0 0 1-3.3 3.3h-8.4a3.3 3.3 0 0 1-3.3-3.3v-4.2Z"
        fill="none"
        stroke={line}
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path d="M9.5 23h13" stroke={accent} strokeWidth="1.9" strokeLinecap="round" />
      <path d="M12.5 8.5h7" stroke={accent} strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

export default function Logo({ tone = 'ink', showWordmark = true, className = '' }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark variant={tone === 'nav' ? 'nav' : 'brand'} className="h-8 w-8 shrink-0" />
      {showWordmark && (
        <span
          className={cn(
            'font-display text-[19px] font-semibold tracking-[-0.01em]',
            tone === 'nav' ? 'text-nav-ink' : 'text-ink'
          )}
        >
          LabadaKo
        </span>
      )}
    </span>
  );
}
