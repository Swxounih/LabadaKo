import { cn } from '../../utils';
import { getStatusLabel, STATUS_TONE } from '../../utils/status';

const variantStyles = {
  default: 'bg-cloth-2 text-ink-2',
  brand: 'bg-brand-soft text-brand',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  ticket: 'bg-ticket-soft text-ticket',
};

export function StatusBadge({ status, className = '', dot = true }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium',
        STATUS_TONE[status] || variantStyles.default,
        className
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />}
      {getStatusLabel(status)}
    </span>
  );
}

export function Badge({ children, variant = 'default', className = '', dot = false }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-medium',
        variantStyles[variant] || variantStyles.default,
        className
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  );
}

export default Badge;
