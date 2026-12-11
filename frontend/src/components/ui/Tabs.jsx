import { forwardRef } from 'react';
import { cn } from '../../utils';

/**
 * Tabs — segmented control for switching views.
 */
const Tabs = forwardRef(({
  value,
  onChange,
  tabs,
  className = '',
  ...props
}, ref) => {
  return (
    <div
      ref={ref}
      role="tablist"
      className={cn('inline-flex items-center gap-1 rounded-field bg-cloth p-1', className)}
      {...props}
    >
      {tabs.map(({ value: tabValue, label }) => (
        <button
          key={tabValue}
          role="tab"
          aria-selected={value === tabValue}
          onClick={() => onChange(tabValue)}
          className={cn(
            'relative z-10 rounded-field px-3 py-1.5 text-[13px] font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-brand/20',
            value === tabValue
              ? 'bg-cloth text-ink shadow-sm'
              : 'text-muted hover:text-ink'
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
});

Tabs.displayName = 'Tabs';

export default Tabs;