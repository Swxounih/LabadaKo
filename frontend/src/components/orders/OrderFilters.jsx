import { useState } from 'react';
import { CalendarDays, ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import {
  cn,
  formatRangeLabel,
  getStatusLabel,
  rangeForPreset,
  shopDate,
  STATUS,
  STATUS_ORDER,
} from '../../utils';

const RANGE_OPTIONS = [
  { value: 'all', label: 'All time' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'week', label: 'Last 7 days' },
  { value: 'month', label: 'This month' },
  { value: 'custom', label: 'Custom' },
];

const selectClass =
  'h-9 rounded-field border border-line bg-cloth px-2.5 text-[12.5px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20';

/**
 * OrderFilters — status scope (Active by default, so claimed orders don't
 * crowd the shop floor), a compact date-range dropdown beside the
 * "More filters" toggle, and removable chips for whatever is applied.
 * Sorting lives in the Orders header next to search — it is a view
 * preference, not a filter.
 */
export function OrderFilters({
  counts,
  status,
  service,
  paid,
  rush,
  services,
  range,
  from,
  to,
  onChange,
  onClear,
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const today = shopDate();

  const statusTabs = [
    { value: 'active', label: 'Active', count: counts?.active ?? 0 },
    ...STATUS_ORDER.map((key) => ({
      value: key,
      label: STATUS[key].short,
      count: counts?.[key] ?? 0,
    })),
    { value: 'all', label: 'All', count: counts?.all ?? 0 },
  ];

  const secondaryActive = [service, paid, rush].filter(Boolean).length;

  // Removable chips for applied secondary filters + date range.
  const serviceLabel = services.find((item) => item.value === service)?.label;
  const chips = [
    ...(range !== 'all'
      ? [
          {
            key: 'range',
            label:
              range === 'custom'
                ? formatRangeLabel(from, to)
                : RANGE_OPTIONS.find((o) => o.value === range)?.label,
            onRemove: () => onChange({ range: 'all', from: '', to: '' }),
          },
        ]
      : []),
    ...(service
      ? [
          {
            key: 'service',
            label: serviceLabel ? `Service: ${serviceLabel}` : 'Service filter',
            onRemove: () => onChange({ service: '' }),
          },
        ]
      : []),
    ...(paid
      ? [
          {
            key: 'paid',
            label: paid === 'paid' ? 'Paid' : 'Unpaid',
            onRemove: () => onChange({ paid: '' }),
          },
        ]
      : []),
    ...(rush
      ? [
          {
            key: 'rush',
            label: rush === '1' ? 'Rush only' : 'Standard only',
            onRemove: () => onChange({ rush: '' }),
          },
        ]
      : []),
  ];

  const handleRange = (value) => {
    if (value === 'custom') {
      // Seed with the last-7-days range if no custom bounds exist yet.
      const seed = rangeForPreset('week', today);
      onChange({ range: 'custom', from: from || seed.from, to: to || seed.to });
    } else {
      onChange({ range: value === 'all' ? '' : value, from: '', to: '' });
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Status scope + compact controls. Tabs and the date/More-filters
          controls share one row on lg; on smaller screens the controls
          sit on their own row under the scrolling tabs. */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
      <div className="no-scrollbar -mx-1 flex min-w-0 flex-1 items-center gap-2 overflow-x-auto px-1 pb-0.5">
        {statusTabs.map((tab) => {
          const active = status === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => onChange({ status: tab.value })}
              aria-pressed={active}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium transition-colors',
                active
                  ? 'border-brand bg-brand text-white'
                  : 'border-line bg-cloth text-ink-2 hover:border-line-strong hover:text-ink'
              )}
            >
              {tab.label}
              <span className={cn('tnum text-[11px]', active ? 'text-white/70' : 'text-muted')}>
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Date dropdown + More filters, side by side */}
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-none">
          <CalendarDays className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          <span className="sr-only">Date range</span>
          <select
            aria-label="Date range"
            value={range}
            onChange={(event) => handleRange(event.target.value)}
            className="h-8 min-w-0 flex-1 rounded-field border border-line bg-cloth px-2.5 text-[12.5px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 sm:w-[150px] sm:flex-none"
          >
            {RANGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={() => setMoreOpen((open) => !open)}
          aria-expanded={moreOpen}
          className={cn(
            'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium transition-colors',
            secondaryActive > 0 || moreOpen
              ? 'border-brand-line bg-brand-soft text-brand'
              : 'border-line bg-cloth text-ink-2 hover:border-line-strong hover:text-ink'
          )}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          More filters
          {secondaryActive > 0 && (
            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold text-white">
              {secondaryActive}
            </span>
          )}
          <ChevronDown
            className={cn('h-3.5 w-3.5 transition-transform', moreOpen && 'rotate-180')}
            aria-hidden="true"
          />
        </button>

        {range === 'custom' && (
          <div className="flex basis-full items-center gap-1.5 sm:basis-auto">
            <label className="sr-only" htmlFor="orders-from">
              From date
            </label>
            <input
              id="orders-from"
              type="date"
              value={from}
              max={to || today}
              onChange={(event) => onChange({ range: 'custom', from: event.target.value })}
              className="h-8 min-w-0 flex-1 rounded-field border border-line bg-cloth px-2 text-[12.5px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 sm:flex-none"
            />
            <span className="text-[12px] text-muted">to</span>
            <label className="sr-only" htmlFor="orders-to">
              To date
            </label>
            <input
              id="orders-to"
              type="date"
              value={to}
              min={from || undefined}
              max={today}
              onChange={(event) => onChange({ range: 'custom', to: event.target.value })}
              className="h-8 min-w-0 flex-1 rounded-field border border-line bg-cloth px-2 text-[12.5px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 sm:flex-none"
            />
          </div>
        )}
      </div>
      </div>

      {/* Secondary filters */}
      {moreOpen && (
        <div className="grid gap-2 rounded-field border border-line bg-cloth-2/40 p-3 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-muted">Service</span>
            <select
              aria-label="Filter by service"
              value={service}
              onChange={(event) => onChange({ service: event.target.value })}
              className={cn(selectClass, 'w-full')}
            >
              <option value="">All services</option>
              {services.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-muted">Payment</span>
            <select
              aria-label="Filter by payment"
              value={paid}
              onChange={(event) => onChange({ paid: event.target.value })}
              className={cn(selectClass, 'w-full')}
            >
              <option value="">Any payment</option>
              <option value="paid">Paid</option>
              <option value="unpaid">Unpaid</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-muted">Speed</span>
            <select
              aria-label="Filter by rush"
              value={rush}
              onChange={(event) => onChange({ rush: event.target.value })}
              className={cn(selectClass, 'w-full')}
            >
              <option value="">All orders</option>
              <option value="1">Rush only</option>
              <option value="0">Standard only</option>
            </select>
          </label>
        </div>
      )}

      {/* Applied-filter chips */}
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1 rounded-full bg-brand-soft py-1 pl-2.5 pr-1.5 text-[12px] font-medium text-brand"
            >
              {chip.label}
              <button
                type="button"
                onClick={chip.onRemove}
                aria-label={`Remove filter ${chip.label}`}
                className="rounded-full p-0.5 transition-colors hover:bg-brand hover:text-white"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={onClear}
            className="px-2 text-[12.5px] font-medium text-muted transition-colors hover:text-ink"
          >
            Clear all
          </button>
        </div>
      )}

      {status && STATUS[status] && (
        <p className="sr-only" role="status">
          Showing {getStatusLabel(status)} orders
        </p>
      )}
    </div>
  );
}

export default OrderFilters;
