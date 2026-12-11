import { forwardRef } from 'react';
import { cn } from '../../utils';

/**
 * Card — the quiet panel everything sits on.
 */
const Card = forwardRef(({
  children,
  className = '',
  header,
  footer,
  padding = 'md',
  elevated = false,
  ...props
}, ref) => {
  const paddingStyles = {
    none: '',
    sm: 'p-4',
    md: 'p-5',
    lg: 'p-6',
  };

  return (
    <div
      ref={ref}
      className={cn(
        'rounded-panel border border-line bg-cloth',
        elevated ? 'shadow-panel' : '',
        paddingStyles[padding],
        className
      )}
      {...props}
    >
      {header && (
        <div className={cn('mb-4 flex flex-wrap items-start justify-between gap-3', padding !== 'none' && '')}>
          {typeof header === 'string' ? (
            <h2 className="font-display text-[19px] font-semibold text-ink">{header}</h2>
          ) : (
            header
          )}
        </div>
      )}
      {children}
      {footer && <div className="mt-4 border-t border-line pt-4">{footer}</div>}
    </div>
  );
});

Card.displayName = 'Card';

export default Card;
