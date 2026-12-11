import { forwardRef } from 'react';
import { cn } from '../../utils';

/**
 * Section — a grouped card with an optional icon and description.
 * Use for settings panels, form groups, etc.
 */
const Section = forwardRef(({
  children,
  className = '',
  title,
  description,
  icon: Icon,
  iconColor = 'brand',
  ...props
}, ref) => {
  return (
    <div
      ref={ref}
      className={cn('rounded-panel border border-line bg-cloth p-5', className)}
      {...props}
    >
      {title && (
        <header className="mb-4">
          <div className="flex items-start gap-3">
            {Icon && (
              <div className={cn(
                'shrink-0 rounded-lg p-2',
                iconColor === 'brand' && 'bg-brand/10 text-brand',
                iconColor === 'ready' && 'bg-ready/10 text-ready',
                iconColor === 'ticket' && 'bg-ticket/10 text-ticket',
                iconColor === 'muted' && 'bg-muted/10 text-muted',
              )}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0">
              <h3 className="font-display text-[17px] font-semibold text-ink">{title}</h3>
              {description && <p className="mt-1 text-[13px] text-muted">{description}</p>}
            </div>
          </div>
        </header>
      )}
      {children}
    </div>
  );
});

Section.displayName = 'Section';

export default Section;