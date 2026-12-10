import { forwardRef } from 'react';

/**
 * Card Component
 * Container with header, content, and footer sections
 */
const Card = forwardRef(({
  children,
  className = '',
  header,
  footer,
  padding = 'md',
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
      className={`
        bg-white dark:bg-slate-800
        rounded-xl border border-slate-200 dark:border-slate-700
        shadow-sm
        ${paddingStyles[padding]}
        ${className}
      `}
      {...props}
    >
      {header && (
        <div className="mb-4 pb-4 border-b border-slate-200 dark:border-slate-700">
          {typeof header === 'string' ? (
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{header}</h3>
          ) : (
            header
          )}
        </div>
      )}
      <div>{children}</div>
      {footer && (
        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
          {footer}
        </div>
      )}
    </div>
  );
});

Card.displayName = 'Card';

export default Card;