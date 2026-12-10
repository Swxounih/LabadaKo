/**
 * Badge Component
 * Status badges and labels
 */
const statusStyles = {
  received: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300',
  washing: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200',
  ready: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  claimed: 'bg-sky-100 text-sky-700 dark:bg-sky-900 dark:text-sky-200',
  paid: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200',
  unpaid: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200',
  partial: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200',
};

const variantStyles = {
  default: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300',
  primary: 'bg-sky-100 text-sky-700 dark:bg-sky-900 dark:text-sky-200',
  success: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  warning: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200',
  danger: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200',
  info: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
};

export function StatusBadge({ status, className = '' }) {
  return (
    <span
      className={`
        inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold
        ${statusStyles[status] || variantStyles.default}
        ${className}
      `}
    >
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

export function Badge({ children, variant = 'default', className = '', dot = false }) {
  return (
    <span
      className={`
        inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium
        ${variantStyles[variant] || variantStyles.default}
        ${className}
      `}
    >
      {dot && <span className="w-1.5 h-1.5 rounded-full bg-current opacity-50" />}
      {children}
    </span>
  );
}

export default Badge;