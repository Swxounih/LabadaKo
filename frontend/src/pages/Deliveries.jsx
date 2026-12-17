import { useCallback, useState } from 'react';
import { CalendarDays, MapPin, Search, Truck, User, X } from 'lucide-react';
import { deliveriesApi, ordersApi } from '../services/api';
import { useApi, useDebounce } from '../hooks';
import { Badge, EmptyState, PageHeader, Skeleton, StatusBadge } from '../components/ui';
import { OrderDetailDrawer } from '../components/orders';
import {
  cn,
  formatDateOnly,
  formatPeso,
  getDeliveryKindLabel,
  getDeliveryStatusMeta,
  getFulfillmentLabel,
  isPricePending,
} from '../utils';

const STATUS_TABS = [
  { key: 'active', label: 'Active' },
  { key: 'scheduled', label: 'Scheduled' },
  { key: 'assigned', label: 'Assigned' },
  { key: 'out_for_delivery', label: 'Out for delivery' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'failed', label: 'Failed' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'all', label: 'All' },
];

const KIND_OPTIONS = [
  { value: 'all', label: 'All legs' },
  { value: 'pickup', label: 'Pickup legs' },
  { value: 'return', label: 'Return legs' },
];

/**
 * Deliveries — every pickup and return leg, grouped by rider workflow.
 */
export function Deliveries() {
  const [status, setStatus] = useState('active');
  const [kind, setKind] = useState('all');
  const [date, setDate] = useState('');
  const [search, setSearch] = useState('');
  const q = useDebounce(search.trim(), 300);
  const [selected, setSelected] = useState(null);
  const [openingId, setOpeningId] = useState(null);
  const [openError, setOpenError] = useState(null);

  const fetchDeliveries = useCallback(
    () =>
      deliveriesApi.list({
        status,
        kind,
        date: date || undefined,
        q: q || undefined,
      }),
    [status, kind, date, q]
  );

  const { data, loading, error, refetch } = useApi(fetchDeliveries, {
    immediate: true,
    deps: [fetchDeliveries],
  });

  const deliveries = data?.deliveries || [];
  const counts = data?.counts || {};

  const openOrder = async (leg) => {
    setOpeningId(leg.id);
    setOpenError(null);
    try {
      const order = await ordersApi.get(leg.orderId);
      setSelected(order);
    } catch (err) {
      setOpenError(err.message);
    } finally {
      setOpeningId(null);
    }
  };

  const clearFilters = () => {
    setStatus('active');
    setKind('all');
    setDate('');
    setSearch('');
  };

  const hasFilters = status !== 'active' || kind !== 'all' || Boolean(date) || Boolean(search);

  return (
    <div className="space-y-6 animate-rise">
      <PageHeader
        eyebrow="Pickup & delivery"
        title="Deliveries"
        description="Pickup and return legs with their scheduled window, rider, and doorstep checks."
      />

      <section className="rounded-panel border border-line bg-cloth p-3 shadow-panel">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 basis-full sm:max-w-sm sm:flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search claim #, customer, zone, rider"
              aria-label="Search deliveries"
              className="h-9 w-full rounded-field border border-line bg-cloth pl-9 pr-3 text-[13.5px] text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <label className="flex items-center gap-1.5">
            <Truck className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            <span className="sr-only">Filter by leg kind</span>
            <select
              aria-label="Filter by leg kind"
              value={kind}
              onChange={(event) => setKind(event.target.value)}
              className="h-9 rounded-field border border-line bg-cloth px-2.5 text-[12.5px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            >
              {KIND_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            <span className="sr-only">Filter by scheduled date</span>
            <input
              type="date"
              aria-label="Filter by scheduled date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="h-9 rounded-field border border-line bg-cloth px-2.5 text-[12.5px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </label>

          <p className="ml-auto text-[12.5px] whitespace-nowrap text-muted" role="status" aria-live="polite">
            {loading ? 'Loading deliveries…' : `${deliveries.length} ${deliveries.length === 1 ? 'leg' : 'legs'}`}
          </p>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Delivery status">
          {STATUS_TABS.map((tab) => {
            const active = status === tab.key;
            const count = counts[tab.key] ?? 0;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatus(tab.key)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors',
                  active
                    ? 'border-brand bg-brand-soft text-brand'
                    : 'border-line bg-cloth text-ink-2 hover:border-line-strong hover:text-ink'
                )}
              >
                {tab.label}
                <span className={cn('tnum rounded-full px-1.5 text-[10.5px]', active ? 'bg-brand/15' : 'bg-cloth-2 text-muted')}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {openError && (
        <div className="flex items-start justify-between gap-3 rounded-panel border border-danger/30 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          <p role="alert">Couldn&apos;t open that order: {openError}</p>
          <button
            type="button"
            onClick={() => setOpenError(null)}
            className="shrink-0 rounded p-0.5 hover:bg-white/30"
            aria-label="Dismiss error"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {error && !loading && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-danger/30 bg-danger-soft px-4 py-3 text-[13px] text-danger" role="alert">
          <p>Couldn&apos;t load deliveries: {error.message}</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="rounded-field border border-danger/40 px-3 py-1 text-[12px] font-medium hover:bg-white/30"
          >
            Retry
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="space-y-3 rounded-panel border border-line bg-cloth p-4">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-3 w-3/4" />
            </div>
          ))}
        </div>
      ) : deliveries.length === 0 && !error ? (
        <EmptyState
          icon={Truck}
          title={hasFilters ? 'No deliveries match those filters' : 'No active deliveries'}
          description={
            hasFilters
              ? 'Try another status, date, or clear the filters.'
              : 'Pickup and delivery legs appear here once an order is booked with delivery.'
          }
          action={
            hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-field border border-line bg-cloth px-4 py-2 text-[13px] font-medium text-ink hover:bg-cloth-2"
              >
                Clear filters
              </button>
            ) : null
          }
        />
      ) : (
        <div className={cn('grid gap-3 transition-opacity duration-150 sm:grid-cols-2 xl:grid-cols-3', loading && 'opacity-60')}>
          {deliveries.map((leg) => {
            const statusMeta = getDeliveryStatusMeta(leg.status);
            const order = leg.order || {};
            const pending = order.pricePending ?? isPricePending(order);
            return (
              <article key={leg.id} className="flex flex-col rounded-panel border border-line bg-cloth shadow-panel">
                <button
                  type="button"
                  onClick={() => openOrder(leg)}
                  disabled={openingId === leg.id}
                  className="flex-1 p-4 text-left"
                  aria-label={`Open order ${order.claimNo || leg.orderId} — ${getDeliveryKindLabel(leg.kind)}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-mono text-[11.5px] tracking-wide text-muted">{order.claimNo}</span>
                        <Badge variant={leg.kind === 'pickup' ? 'brand' : 'default'}>
                          {getDeliveryKindLabel(leg.kind)}
                        </Badge>
                      </div>
                      <h3 className="mt-1.5 truncate text-[15px] font-semibold text-ink">
                        {order.customerName || 'Walk-in'}
                      </h3>
                    </div>
                    <Badge variant={statusMeta.variant} dot className="shrink-0">
                      {statusMeta.label}
                    </Badge>
                  </div>

                  <dl className="mt-3 space-y-1.5 text-[12.5px]">
                    <div className="flex items-center gap-2 text-muted">
                      <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="text-ink-2">
                        {formatDateOnly(leg.scheduledDate)} · {leg.slotLabel}
                      </span>
                    </div>
                    <div className="flex items-start gap-2 text-muted">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="text-ink-2">
                        {leg.zoneName || 'No zone'} · {leg.address}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-muted">
                      <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className={leg.rider ? 'text-ink-2' : 'text-warning'}>
                        {leg.rider ? leg.rider.fullName : 'Unassigned'}
                      </span>
                    </div>
                  </dl>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-line pt-3">
                    <span className="text-[12px] text-muted">
                      {getFulfillmentLabel(order.fulfillmentType || 'dropoff')} ·{' '}
                      {pending ? 'Price pending' : formatPeso(order.total)}
                    </span>
                    <StatusBadge status={order.status} />
                  </div>
                </button>
                <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-[12px]">
                  <span className="tnum text-muted">Leg fee {formatPeso(leg.fee)}</span>
                  <span className="font-medium text-brand">
                    {openingId === leg.id ? 'Opening…' : 'Manage →'}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <OrderDetailDrawer
        key={selected?.id ?? 'empty'}
        order={selected}
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        onChanged={() => refetch()}
      />
    </div>
  );
}

export default Deliveries;
