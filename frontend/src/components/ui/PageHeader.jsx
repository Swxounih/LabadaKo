import { cn } from '../../utils';

/**
 * PageHeader — the one heading every staff page starts with.
 */
export function PageHeader({ eyebrow, title, description, actions, className = '' }) {
  return (
    <div className={cn('flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-muted">{eyebrow}</p>
        )}
        <h1 className="font-display text-[27px] leading-[1.1] text-ink sm:text-[32px]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export default PageHeader;
