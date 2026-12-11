import { cn, STATUS, STATUS_ORDER, getStatusLabel } from '../../utils';

/**
 * OrderFilters — status tabs with live counts, plus the secondary filters.
 */
export function OrderFilters({
  counts,
  status,
  service,
  paid,
  rush,
  sort,
  services,
  onChange,
  onClear,
  hasFilters,
}) {
  const statusTabs = [
    { value: '', label: 'All', count: counts?.all ?? 0 },
    ...STATUS_ORDER.map((key) => ({
      value: key,
      label: STATUS[key].short,
      count: counts?.[key] ?? 0,
    })),
  ];

  return (
    <div className="space-y-3">
      <div className="no-scrollbar -mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-0.5">
        {statusTabs.map((tab) => {
          const active = status === tab.value;
          return (
            <button
              key={tab.value || 'all'}
              type="button"
              onClick={() => onChange({ status: tab.value, page: '' })}
              aria-pressed={active}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium transition-colors',
                active
                  ? 'border-brand bg-brand text-white'
                  : 'border-line bg-cloth text-ink-2 hover:border-line-strong hover:text-ink'
              )}
            >
              {tab.label}
              <span className={cn('tnum text-[11px]', active ? 'text-white/70' : 'text-muted')}>{tab.count}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="grid flex-1 grid-cols-2 gap-2 sm:flex sm:items-center">
          <select
            aria-label="Filter by service"
            value={service}
            onChange={(event) => onChange({ service: event.target.value, page: '' })}
            className="h-9 rounded-field border border-line bg-cloth px-2.5 text-[12.5px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          >
            <option value="">All services</option>
            {services.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by payment"
            value={paid}
            onChange={(event) => onChange({ paid: event.target.value, page: '' })}
            className="h-9 rounded-field border border-line bg-cloth px-2.5 text-[12.5px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          >
            <option value="">Any payment</option>
            <option value="paid">Paid</option>
            <option value="unpaid">Unpaid</option>
          </select>

          <select
            aria-label="Filter by rush"
            value={rush}
            onChange={(event) => onChange({ rush: event.target.value, page: '' })}
            className="h-9 rounded-field border border-line bg-cloth px-2.5 text-[12.5px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          >
            <option value="">All orders</option>
            <option value="1">Rush only</option>
            <option value="0">Standard only</option>
          </select>

          <select
            aria-label="Sort orders"
            value={sort}
            onChange={(event) => onChange({ sort: event.target.value, page: '' })}
            className="h-9 rounded-field border border-line bg-cloth px-2.5 text-[12.5px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="waiting">Longest waiting</option>
            <option value="total">Highest total</option>
          </select>
        </div>

        {hasFilters && (
          <button
            type="button"
            onClick={onClear}
            className="h-9 shrink-0 rounded-field px-2.5 text-[12.5px] font-medium text-muted transition-colors hover:bg-cloth-2 hover:text-ink"
          >
            Clear filters
          </button>
        )}
      </div>

      {status && (
        <p className="sr-only" role="status">
          Showing {getStatusLabel(status)} orders
        </p>
      )}
    </div>
  );
}

export default OrderFilters;
