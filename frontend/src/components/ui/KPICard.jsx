import Card from './Card';

/**
 * KPI Card Component
 * Stat display card for dashboard metrics
 */
export function KPICard({
  label,
  value,
  icon,
  trend,
  trendLabel,
  className = '',
}) {
  return (
    <Card className={`${className} bg-sky-50 dark:bg-sky-900/20 border-sky-200 dark:border-sky-800`} padding="md">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-sky-700 dark:text-sky-300 uppercase tracking-wider">
            {label}
          </p>
          <p className="mt-1 text-2xl font-bold text-sky-800 dark:text-sky-200 tabular-nums">
            {value}
          </p>
          {trend !== undefined && (
            <p className={`mt-1 text-xs font-medium ${trend >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
              {trend >= 0 ? '↑' : '↓'} {Math.abs(trend)}% {trendLabel || 'vs last period'}
            </p>
          )}
        </div>
        {icon && (
          <div className="flex-shrink-0 p-3 bg-white/50 dark:bg-slate-800/50 rounded-xl text-sky-600 dark:text-sky-400">
            {icon}
          </div>
        )}
      </div>
    </Card>
  );
}

export default KPICard;