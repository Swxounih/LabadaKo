import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Check,
  CircleAlert,
  Clock,
  CreditCard,
  MapPin,
  Package,
  Phone,
  Search,
  Truck,
  User,
  Weight,
} from 'lucide-react';
import { trackApi } from '../services/api';
import { useApi } from '../hooks';
import { Badge, Button, Card, EmptyState, StatusBadge } from '../components/ui';
import {
  STATUS,
  STATUS_ORDER,
  cn,
  formatDate,
  formatDateOnly,
  formatPeso,
  formatRelativeTime,
  formatWeight,
  getDeliveryKindLabel,
  getDeliveryStatusMeta,
  getFulfillmentLabel,
  includesReturn,
} from '../utils';

const MESSAGES = {
  received: 'We have your laundry. It is in the intake basket, waiting for a machine.',
  washing: 'Your laundry is in the wash right now.',
  ready: 'Your laundry is clean, folded, and ready. See you soon!',
  claimed: 'This order is complete. Thank you for trusting us with your laundry.',
};

function deliveryHeadline(deliveries) {
  const active = (deliveries || []).find((leg) =>
    ['assigned', 'out_for_delivery'].includes(leg.status)
  );
  if (!active) return null;
  if (active.status === 'out_for_delivery') {
    return active.kind === 'pickup'
      ? 'A rider is on the way to collect your laundry.'
      : 'Your clean laundry is on the way back to you.';
  }
  return active.kind === 'pickup'
    ? 'A rider has been assigned to pick up your laundry.'
    : 'A rider has been assigned to deliver your laundry back.';
}

/**
 * Tracking — the customer side of the claim stub.
 */
export function Tracking() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialClaim = searchParams.get('c') || '';
  const [claimNo, setClaimNo] = useState(initialClaim);
  const [submitted, setSubmitted] = useState(Boolean(initialClaim));
  const inputRef = useRef(null);
  const didInitialLookup = useRef(false);
  const [liveStatus, setLiveStatus] = useState(null);

  const lookup = useCallback((claim) => trackApi.lookup(String(claim).trim().toUpperCase()), []);
  const { data: order, loading, error, execute } = useApi(lookup, { immediate: false });

  useEffect(() => {
    if (didInitialLookup.current || !initialClaim) return;
    didInitialLookup.current = true;
    execute(initialClaim);
  }, [execute, initialClaim]);

  // Live status: subscribe to SSE while the looked-up order is not claimed yet.
  // The browser auto-reconnects on drops; we close on claimed/unmount/new lookup.
  useEffect(() => {
    if (!order?.claimNo || order.status === 'claimed') return;
    const source = new EventSource(`/api/track/${encodeURIComponent(order.claimNo)}/events`);
    const onMessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        setLiveStatus(payload);
        if (payload.status === 'claimed') source.close();
      } catch {
        // Ignore malformed frames; the next update will resync the UI
      }
    };
    source.addEventListener('order-status', onMessage);
    return () => source.close();
  }, [order?.claimNo, order?.status]);

  const handleSubmit = (event) => {
    event.preventDefault();
    const trimmed = claimNo.trim().toUpperCase();
    if (!trimmed) {
      inputRef.current?.focus();
      return;
    }
    setClaimNo(trimmed);
    setSubmitted(true);
    setSearchParams({ c: trimmed }, { replace: true });
    execute(trimmed);
  };

  const handleClear = () => {
    setClaimNo('');
    setSubmitted(false);
    setSearchParams({}, { replace: true });
    inputRef.current?.focus();
  };

  // Live SSE payloads merge over the lookup snapshot (guarded by claimNo so
  // a previous lookup's payload never leaks into a new one)
  const displayOrder =
    order && liveStatus && liveStatus.claimNo === order.claimNo ? { ...order, ...liveStatus } : order;
  const stepIndex = displayOrder ? STATUS_ORDER.indexOf(displayOrder.status) : -1;
  const historyByStatus = new Map((displayOrder?.history || []).map((entry) => [entry.status, entry]));
  const deliveries = displayOrder?.deliveries || [];
  const fulfillmentType = displayOrder?.fulfillmentType || 'dropoff';
  const pricePending = displayOrder?.pricePending === true || displayOrder?.weightKg === null;
  const payOnDelivery = includesReturn(fulfillmentType);
  const riderHeadline = deliveryHeadline(deliveries);
  const hasOpenDelivery = deliveries.some((leg) => !['delivered', 'cancelled'].includes(leg.status));

  return (
      <div className="mx-auto max-w-2xl">
        <div className="text-center">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand">
            <Package className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="mt-5 text-[11.5px] font-semibold uppercase tracking-[0.16em] text-muted">Track an order</p>
          <h1 className="mt-2 font-display text-[30px] leading-tight text-ink sm:text-[36px]">
            Is my laundry ready?
          </h1>
          <p className="mx-auto mt-2 max-w-md text-[14px] leading-relaxed text-muted">
            Type the claim number printed on your stub. No account, no app — just the number.
          </p>
        </div>

        <Card padding="lg" elevated className="mt-7">
          <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <label htmlFor="claim-no" className="sr-only">
                Claim stub number
              </label>
              <input
                ref={inputRef}
                id="claim-no"
                type="text"
                value={claimNo}
                onChange={(event) => setClaimNo(event.target.value.toUpperCase())}
                placeholder="LS-20261211-0001"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck="false"
                className="h-12 w-full rounded-field border border-line bg-cloth pl-10 pr-3 font-mono text-[15px] uppercase tracking-wide text-ink placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                disabled={loading}
                required
              />
            </div>
            <Button type="submit" size="lg" loading={loading} className="sm:w-auto">
              Check status
            </Button>
          </form>
          <p className="mt-2.5 text-[12px] text-muted">
            The number looks like <span className="font-mono text-ink-2">LS-20261211-0001</span> and is on your stub.
          </p>
        </Card>

        <div className="mt-6" aria-live="polite">
          {loading && (
            <Card padding="lg" className="text-center">
              <div className="flex items-center justify-center gap-3 text-brand">
                <span
                  className="h-5 w-5 animate-spin rounded-full border-2 border-brand-line border-t-brand"
                  aria-hidden="true"
                />
                <span className="text-[13.5px] font-medium">Looking up your order…</span>
              </div>
            </Card>
          )}

          {error && !loading && submitted && (
            <Card padding="lg" className="border-danger/30 bg-danger-soft">
              <div className="flex items-start gap-3">
                <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden="true" />
                <div>
                  <p className="text-[15px] font-semibold text-danger">We could not find that claim number.</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-danger/80">
                    Check the stub for typos. If it still will not work, call the shop and we will look it up for you.
                  </p>
                  <Button variant="secondary" size="sm" onClick={handleClear} className="mt-3">
                    Try another number
                  </Button>
                </div>
              </div>
            </Card>
          )}

          {!loading && !error && !order && submitted && (
            <EmptyState
              icon={Search}
              title="Enter a claim number above"
              description="We will show the order status, what it contains, and what you will pay."
            />
          )}

          {order && !loading && (
            <Card padding="none" elevated className="overflow-hidden animate-rise">
              <div className="border-b border-line px-5 py-4 sm:px-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[12.5px] text-muted">
                      Hello, <span className="font-medium text-ink">{displayOrder.customerName}</span>
                    </p>
                    <p className="mt-0.5 font-mono text-[20px] font-medium tracking-wide text-ink">{displayOrder.claimNo}</p>
                  </div>
                  <StatusBadge status={displayOrder.status} className="px-3 py-1.5 text-[12.5px]" />
                </div>
                {fulfillmentType !== 'dropoff' && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge variant="brand">
                      <Truck className="h-3 w-3" aria-hidden="true" />
                      {getFulfillmentLabel(fulfillmentType)}
                    </Badge>
                  </div>
                )}
                <p className="mt-3 text-[13.5px] leading-relaxed text-ink-2">{MESSAGES[displayOrder.status]}</p>
                {riderHeadline && (
                  <p className="mt-1.5 flex items-start gap-1.5 text-[13px] font-medium text-brand">
                    <Truck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {riderHeadline}
                  </p>
                )}
                {liveStatus && (displayOrder.status !== 'claimed' || hasOpenDelivery) && (
                  <p className="mt-2 flex items-center gap-1.5 text-[11.5px] font-medium text-ready" role="status">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ready" aria-hidden="true" />
                    Live — this page updates itself as your order moves.
                  </p>
                )}
              </div>

              <div className="px-5 py-5 sm:px-6">
                <ol className="grid grid-cols-4" aria-label="Order progress">
                  {STATUS_ORDER.map((key, index) => {
                    const current = index === stepIndex && displayOrder.status !== 'claimed';
                    const done = index < stepIndex || displayOrder.status === 'claimed';
                    const entry = historyByStatus.get(key);

                    return (
                      <li key={key} className="relative flex flex-col items-center text-center">
                        {index < STATUS_ORDER.length - 1 && (
                          <span
                            className={cn(
                              'absolute left-1/2 top-[13px] h-0.5 w-full',
                              index < stepIndex ? 'bg-brand' : 'bg-line'
                            )}
                            aria-hidden="true"
                          />
                        )}
                        <span
                          className={cn(
                            'relative z-10 flex h-7 w-7 items-center justify-center rounded-full border text-[11px] font-semibold',
                            current
                              ? 'border-brand bg-brand text-white ring-2 ring-brand/20'
                              : done
                                ? 'border-brand bg-brand text-white'
                                : 'border-line bg-cloth text-muted'
                          )}
                        >
                          {done || current ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : index + 1}
                        </span>
                        <span
                          className={cn(
                            'mt-2 text-[11.5px] leading-tight',
                            done || current ? 'font-medium text-ink' : 'text-muted'
                          )}
                        >
                          {STATUS[key].short}
                        </span>
                        <span className="mt-0.5 hidden text-[10px] text-muted sm:block">
                          {entry?.changedAt ? formatRelativeTime(entry.changedAt) : current ? 'Now' : ''}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </div>

              <div className="border-t border-dashed border-line px-5 py-5 sm:px-6">
                <dl className="grid gap-4 sm:grid-cols-2">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cloth-2 text-ink-2">
                      <Package className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <dt className="text-[11.5px] text-muted">Service</dt>
                      <dd className="truncate text-[13.5px] font-medium text-ink">{displayOrder.serviceType}</dd>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cloth-2 text-ink-2">
                      <Weight className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <dt className="text-[11.5px] text-muted">Weight</dt>
                      <dd className="text-[13.5px] font-medium text-ink">
                        {pricePending ? (
                          <span className="text-warning">Recorded at pickup</span>
                        ) : (
                          formatWeight(displayOrder.weightKg)
                        )}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cloth-2 text-ink-2">
                      <CreditCard className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <dt className="text-[11.5px] text-muted">Amount</dt>
                      <dd className="flex flex-wrap items-center gap-2 text-[13.5px] font-medium text-ink">
                        {pricePending ? (
                          <span className="text-warning">Pending weigh-in</span>
                        ) : (
                          <>
                            {formatPeso(displayOrder.total)}
                            <span className={cn('text-[11.5px]', displayOrder.paid ? 'text-ready' : 'text-ticket')}>
                              {displayOrder.paid
                                ? 'Paid'
                                : payOnDelivery
                                  ? 'Pay on delivery'
                                  : 'Pay on pickup'}
                            </span>
                          </>
                        )}
                      </dd>
                      {(Number(displayOrder.deliveryFee) > 0 || pricePending) && (
                        <p className="text-[11px] text-muted">
                          {Number(displayOrder.deliveryFee) > 0
                            ? `Includes ${formatPeso(displayOrder.deliveryFee)} delivery`
                            : 'Final price confirmed when the rider records the weight'}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cloth-2 text-ink-2">
                      <Clock className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <dt className="text-[11.5px] text-muted">Dropped off</dt>
                      <dd className="text-[13.5px] font-medium text-ink">
                        {formatDate(displayOrder.createdAt, { hour: undefined, minute: undefined })}
                      </dd>
                    </div>
                  </div>
                </dl>

                {deliveries.length > 0 && (
                  <div className="mt-6 border-t border-dashed border-line pt-5">
                    <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-muted">
                      Pickup &amp; delivery
                    </p>
                    <ul className="mt-3 grid gap-3">
                      {deliveries.map((leg, index) => {
                        const statusMeta = getDeliveryStatusMeta(leg.status);
                        const isOpen = !['delivered', 'cancelled'].includes(leg.status);
                        return (
                          <li
                            key={`${leg.kind}-${leg.scheduledDate}-${index}`}
                            className="rounded-panel border border-line bg-cloth-2/40 px-4 py-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="flex items-center gap-1.5 text-[13.5px] font-semibold text-ink">
                                  {leg.kind === 'pickup' ? (
                                    <Truck className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                                  ) : (
                                    <MapPin className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                                  )}
                                  {getDeliveryKindLabel(leg.kind)}
                                </p>
                                <p className="mt-1 text-[12.5px] text-ink-2">
                                  {formatDateOnly(leg.scheduledDate)} · {leg.slotLabel}
                                </p>
                                <p className="mt-0.5 text-[12px] text-muted">
                                  {leg.zoneName ? `${leg.zoneName} · ` : ''}
                                  {leg.zoneEta ? `Est. ${leg.zoneEta} · ` : ''}
                                  {formatPeso(leg.fee)}
                                </p>
                              </div>
                              <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                            </div>
                            {(leg.riderName || leg.riderPhone) && isOpen && (
                              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-dashed border-line pt-2 text-[12px] text-ink-2">
                                {leg.riderName && (
                                  <span className="inline-flex items-center gap-1.5">
                                    <User className="h-3 w-3 text-muted" aria-hidden="true" />
                                    Rider: <span className="font-medium text-ink">{leg.riderName}</span>
                                  </span>
                                )}
                                {leg.riderPhone && (
                                  <a
                                    href={`tel:${leg.riderPhone}`}
                                    className="inline-flex items-center gap-1.5 text-brand hover:underline"
                                  >
                                    <Phone className="h-3 w-3" aria-hidden="true" />
                                    {leg.riderPhone}
                                  </a>
                                )}
                              </div>
                            )}
                            {leg.status === 'out_for_delivery' && (
                              <p className="mt-2 text-[12px] font-medium text-brand" role="status">
                                {leg.kind === 'pickup'
                                  ? 'Rider is on the way to pick up your laundry.'
                                  : 'Rider is on the way with your laundry.'}
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                <Button variant="outline" fullWidth onClick={handleClear} className="mt-5">
                  Check another order
                </Button>
              </div>
            </Card>
          )}
        </div>

        <p className="mt-8 text-center text-[12px] text-muted">
          Questions about a pickup? Bring the stub or the claim number and the shop can pull up the order.
        </p>
      </div>
  );
}

export default Tracking;
