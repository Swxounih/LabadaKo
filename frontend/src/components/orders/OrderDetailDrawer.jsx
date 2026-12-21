import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { Check, CircleAlert, CreditCard, Phone, Printer, QrCode, Receipt, RotateCcw, Truck, User } from 'lucide-react';
import { deliveriesApi, ordersApi } from '../../services/api';
import { Badge, Button, Drawer, Input, Select, StatusBadge } from '../ui';
import { ClaimStub, StubPrintPortal } from './ClaimStub';
import { DeliveryLegPanel } from './DeliveryLegPanel';
import { PaymentQrModal } from './PaymentQrModal';
import {
  STATUS,
  STATUS_ORDER,
  cn,
  formatDate,
  formatPeso,
  formatTimeOfDay,
  formatWeight,
  getAddonLabel,
  getFulfillmentLabel,
  getNextStatus,
  getServiceLabel,
} from '../../utils';

/**
 * OrderDetailDrawer — one order, its history, and the next thing to do.
 * Supports both v1 and v2 order formats.
 */
export function OrderDetailDrawer({ order, open, onClose, onChanged }) {
  const { user } = useAuth();
  const [detail, setDetail] = useState(order);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payTendered, setPayTendered] = useState('');
  const [payMethod, setPayMethod] = useState('cash');
  const [payReference, setPayReference] = useState('');
  const [qrAttempt, setQrAttempt] = useState(null);
  const [riders, setRiders] = useState([]);

  // Helper to normalize order fields from both v1 and v2 formats
  const normalizeOrder = (o) => {
    if (!o) return o;
    const weightKg = o.weightKg === null || o.weightKg === undefined
      ? (o.weight_kg === null || o.weight_kg === undefined ? null : Number(o.weight_kg))
      : Number(o.weightKg);
    return {
      ...o,
      customerName: o.customer?.fullName || o.customerName || 'Unknown Customer',
      phone: o.customer?.phone || o.phone || '—',
      serviceType: o.service?.code || o.serviceType || 'unknown',
      serviceLabel: o.service?.name || (o.service?.code ? getServiceLabel(o.service.code) : getServiceLabel(o.serviceType || 'unknown')),
      addons: o.addons || (o.addonIds ? o.addonIds : []),
      fulfillmentType: o.fulfillmentType || 'dropoff',
      deliveries: o.deliveries || [],
      // Ensure price fields exist
      base: o.base ?? o.base_price ?? 0,
      addonTotal: o.addonTotal ?? o.addon_total ?? 0,
      rushFee: o.rushFee ?? o.rush_fee ?? 0,
      deliveryFee: o.deliveryFee ?? o.delivery_fee ?? 0,
      total: o.total ?? 0,
      paid: o.paid ?? false,
      pricePending: weightKg === null || o.pricePending === true,
      paidAmount:
        o.paidAmount ??
        (o.payments || []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0),
      payments: o.payments || [],
      rush: o.rush ?? false,
      weightKg,
      createdAt: o.createdAt ?? o.created_at,
      readyAt: o.readyAt ?? o.ready_at,
      claimedAt: o.claimedAt ?? o.claimed_at,
      history: o.history || [],
    };
  };

  useEffect(() => {
    if (!open || !order?.id) return;
    let active = true;

    ordersApi
      .get(order.id)
      .then((fresh) => {
        if (active) setDetail(normalizeOrder(fresh));
      })
      .catch(() => {
        // The list row is still usable if the history fetch fails.
      });

    return () => {
      active = false;
    };
  }, [open, order?.id]);

  // Pre-fill the payment form whenever the opened order (or its paid total)
  // changes: amount defaults to the remaining balance, tendered/reference reset.
  useEffect(() => {
    if (!detail?.id) return;
    const remaining = Math.max(0, Number(detail.total || 0) - Number(detail.paidAmount || 0));
    /* eslint-disable react-hooks/set-state-in-effect -- syncing payment defaults from the loaded order */
    setPayAmount(remaining > 0 ? remaining.toFixed(2) : '');
    setPayTendered('');
    setPayReference('');
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [detail?.id, detail?.total, detail?.paidAmount]);

  // Live updates: while open, refetch this order whenever the server
  // publishes a status/payment change for it (another terminal may be acting)
  useEffect(() => {
    if (!open || !detail?.id) return;
    const source = new EventSource(`/api/orders/${detail.id}/events`);
    const onMessage = () => {
      ordersApi
        .get(detail.id)
        .then((fresh) => setDetail(normalizeOrder(fresh)))
        .catch(() => {
          // Transient fetch failures self-heal on the next event/refetch
        });
    };
    source.addEventListener('order-status', onMessage);
    return () => source.close();
  }, [open, detail?.id]);

  useEffect(() => {
    const clear = () => document.body.classList.remove('printing');
    window.addEventListener('afterprint', clear);
    return () => {
      window.removeEventListener('afterprint', clear);
      document.body.classList.remove('printing');
    };
  }, []);

  const handlePrint = () => {
    document.body.classList.add('printing');
    window.print();
  };

  // Eligible riders = active staff accounts (loaded while the drawer is open)
  useEffect(() => {
    if (!open) return;
    let active = true;
    deliveriesApi
      .riders()
      .then((data) => {
        if (active) setRiders(data.riders || []);
      })
      .catch(() => {
        // Rider assignment is optional; panel still shows its error if used.
      });
    return () => {
      active = false;
    };
  }, [open]);

  const refresh = useCallback(async () => {
    if (!detail?.id) return;
    const fresh = await ordersApi.get(detail.id);
    setDetail(normalizeOrder(fresh));
    onChanged?.();
  }, [detail?.id, onChanged]);

  const runAction = async (action) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const advance = () => {
    const next = getNextStatus(detail.status);
    if (!next) return;
    if (!user?.id) {
      setError('You must be signed in to update this order.');
      return;
    }
    const normalized = normalizeOrder(detail);
    // Pickup requests have no price until the rider records the actual weight
    if (next === 'washing' && normalized.pricePending) {
      setError('Record the actual weight at pickup before starting the wash.');
      return;
    }
    // Return deliveries are completed from the delivery panel, not the order
    // status button (the return leg drives delivered → claimed).
    if (next === 'claimed') {
      const openReturn = (normalized.deliveries || []).find(
        (d) => d.kind === 'return' && !['delivered', 'cancelled'].includes(d.status)
      );
      if (openReturn) {
        setError('This order goes back by delivery — complete the return delivery leg instead.');
        return;
      }
      // Pay-before-release: hand over needs the full payment collected first.
      // Guide staff straight to the payment field instead of failing on the API.
      if (!normalized.paid && normalized.paidAmount < normalized.total) {
        setError('Collect the full payment before claiming this order.');
        const el = document.getElementById(payMethod === 'cash' ? 'payTendered' : 'payReference');
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el?.focus({ preventScroll: true });
        return;
      }
    }
    runAction(() => ordersApi.updateStatus(detail.id, next, user.id));
  };

  const recordPayment = () => {
    if (!user?.id) {
      setError('You must be signed in to collect a payment.');
      return;
    }
    const normalized = normalizeOrder(detail);
    const remaining = Math.max(0, (normalized.total || 0) - (normalized.paidAmount || 0));
    const amount = Number(payAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter the payment amount.');
      return;
    }
    if (amount > remaining) {
      setError(`Amount exceeds the remaining balance of ${formatPeso(remaining)}.`);
      return;
    }
    // Tendered (cash handed over) must cover the applied amount; change is computed from it
    let tenderedAmount = amount;
    if (payMethod === 'cash') {
      if (payTendered.trim() === '') {
        setError('Enter the amount received from the customer.');
        return;
      }
      tenderedAmount = Number(payTendered);
      if (!Number.isFinite(tenderedAmount) || tenderedAmount < amount) {
        setError('Amount received must be at least the payment amount.');
        return;
      }
    } else if (!payReference.trim()) {
      setError('Reference is required for non-cash payments.');
      return;
    }
    runAction(() =>
      ordersApi.recordPayment(detail.id, {
        amount,
        tenderedAmount,
        method: payMethod,
        reference: payReference.trim() || null,
        receivedBy: user.id,
      })
    );
  };

  // Xendit QR: create/reuse the pending attempt server-side, then show the
  // QR to the customer. Channel switch = cancel + create (replacePending).
  const openXenditQr = async (channel = 'QRPH', replacePending = false) => {
    if (!detail?.id) return;
    setError(null);
    try {
      const attempt = await ordersApi.createXenditPayment(detail.id, { channel, replacePending });
      setQrAttempt(attempt);
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const handleQrPaid = () => {
    if (!detail?.id) return;
    ordersApi
      .get(detail.id)
      .then((fresh) => {
        setDetail(normalizeOrder(fresh));
        onChanged?.();
      })
      .catch(() => {
        // SSE refetch on this drawer will also refresh the payment state.
      });
  };

  if (!detail) return null;

  const normalized = normalizeOrder(detail);
  const next = getNextStatus(normalized.status);
  const currentIndex = STATUS_ORDER.indexOf(normalized.status);
  const historyByStatus = new Map((normalized.history || []).map((entry) => [entry.status, entry]));

  const pricePending = normalized.pricePending === true;
  const remainingBalance = Math.max(0, normalized.total - normalized.paidAmount);
  const payAmountNum = Number(payAmount);
  const tenderedNum = Number(payTendered);
  const payChange =
    payTendered.trim() !== '' && Number.isFinite(tenderedNum) ? tenderedNum - payAmountNum : null;
  const canRecord =
    !!user?.id &&
    !pricePending &&
    Number.isFinite(payAmountNum) &&
    payAmountNum > 0 &&
    payAmountNum <= remainingBalance &&
    (payMethod !== 'cash' || (payTendered.trim() !== '' && tenderedNum >= payAmountNum)) &&
    (payMethod === 'cash' || !!payReference.trim());

  return (
    <>
      <Drawer
        open={open}
        onClose={onClose}
        title={normalized.claimNo}
        description={`${normalized.customerName} · received ${formatDate(normalized.createdAt, {
          hour: undefined,
          minute: undefined,
        })}`}
        footer={
          <div className="space-y-2.5">
            {error && (
              <p className="text-[12.5px] text-danger" role="alert">
                {error}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {next && (
                <Button onClick={advance} loading={busy} className="flex-1">
                  <Check className="h-4 w-4" aria-hidden="true" />
                  {STATUS[normalized.status].action}
                </Button>
              )}
              {!normalized.paid && !pricePending && (
                <Button
                  variant="secondary"
                  onClick={recordPayment}
                  loading={busy}
                  aria-disabled={!canRecord}
                  className={canRecord ? undefined : 'cursor-not-allowed opacity-50'}
                >
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                  Collect payment
                </Button>
              )}
              <Button variant="outline" onClick={handlePrint}>
                <Printer className="h-4 w-4" aria-hidden="true" />
                Print stub
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <StatusBadge status={normalized.status} className="px-3 py-1.5 text-[12.5px]" />
            <div className="flex flex-wrap items-center justify-end gap-2">
              {normalized.fulfillmentType !== 'dropoff' && (
                <Badge variant="brand" dot>
                  {getFulfillmentLabel(normalized.fulfillmentType)}
                </Badge>
              )}
              {normalized.rush && (
                <span className="rounded-full bg-ticket-soft px-2 py-0.5 text-[11px] font-semibold text-ticket">
                  Rush
                </span>
              )}
              {pricePending ? (
                <span className="text-[12.5px] font-medium text-warning">Price pending</span>
              ) : (
                <span
                  className={cn(
                    'text-[12.5px] font-medium',
                    normalized.paid ? 'text-ready' : 'text-ticket'
                  )}
                >
                  {normalized.paid ? 'Paid' : 'Unpaid'}
                </span>
              )}
            </div>
          </div>

          <section aria-labelledby="progress-heading">
            <h3 id="progress-heading" className="mb-3 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">
              Progress
            </h3>
            <ol className="space-y-0">
              {STATUS_ORDER.map((key, index) => {
                const current = index === currentIndex && normalized.status !== 'claimed';
                const done = index < currentIndex || normalized.status === 'claimed';
                const entry = historyByStatus.get(key);
                const isLast = index === STATUS_ORDER.length - 1;

                return (
                  <li key={key} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <span
                        className={cn(
                          'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold',
                          current
                            ? 'border-brand bg-brand text-white ring-2 ring-brand/20'
                            : done
                              ? 'border-ready bg-ready text-white'
                              : 'border-line bg-cloth text-muted'
                        )}
                        aria-hidden="true"
                      >
                        {done || current ? <Check className="h-3.5 w-3.5" /> : index + 1}
                      </span>
                      {!isLast && <span className={cn('w-px flex-1', done ? 'bg-ready/40' : 'bg-line')} />}
                    </div>
                    <div className={cn('pb-4', isLast && 'pb-0')}>
                      <p
                        className={cn(
                          'text-[13.5px]',
                          current ? 'font-semibold text-ink' : done ? 'text-ink' : 'text-muted'
                        )}
                      >
                        {STATUS[key].label}
                      </p>
                      <p className="text-[11.5px] text-muted">
                        {entry?.changedAt
                          ? `${formatDate(entry.changedAt, {
                              hour: undefined,
                              minute: undefined,
                            })} · ${formatTimeOfDay(entry.changedAt)}`
                          : current
                            ? STATUS[key].blurb
                            : 'Not yet'}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          <section aria-labelledby="details-heading">
            <h3 id="details-heading" className="mb-3 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">
              Order details
            </h3>
            <dl className="divide-y divide-line rounded-panel border border-line bg-cloth text-[13px]">
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="flex items-center gap-2 text-muted">
                  <User className="h-3.5 w-3.5" aria-hidden="true" /> Customer
                </dt>
                <dd className="text-right font-medium text-ink">{normalized.customerName}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="flex items-center gap-2 text-muted">
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" /> Phone
                </dt>
                <dd className="text-right text-ink">{normalized.phone}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="flex items-center gap-2 text-muted">
                  <Receipt className="h-3.5 w-3.5" aria-hidden="true" /> Service
                </dt>
                <dd className="text-right text-ink">
                  {normalized.serviceLabel}
                  {normalized.rush && <span className="ml-1.5 text-ticket">· Rush</span>}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="flex items-center gap-2 text-muted">
                  <Truck className="h-3.5 w-3.5" aria-hidden="true" /> Fulfillment
                </dt>
                <dd className="text-right text-ink">{getFulfillmentLabel(normalized.fulfillmentType)}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted">Weight</dt>
                <dd className="text-right text-ink">
                  {pricePending ? (
                    <span className="text-warning">Recorded at pickup</span>
                  ) : (
                    formatWeight(normalized.weightKg)
                  )}
                </dd>
              </div>
              {normalized.addons?.length > 0 && (
                <div className="flex items-start justify-between gap-4 px-4 py-2.5">
                  <dt className="text-muted">Add-ons</dt>
                  <dd className="text-right text-ink">
                    {Array.isArray(normalized.addons[0])
                      ? normalized.addons.map(getAddonLabel).join(', ')
                      : normalized.addons.map((a) => getAddonLabel(a.code || a)).join(', ')}
                  </dd>
                </div>
              )}
              {!pricePending && (
                <>
                  <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                    <dt className="text-muted">Base</dt>
                    <dd className="tnum text-right text-ink">{formatPeso(normalized.base)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                    <dt className="text-muted">Add-ons</dt>
                    <dd className="tnum text-right text-ink">{formatPeso(normalized.addonTotal)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                    <dt className="text-muted">Rush fee</dt>
                    <dd className="tnum text-right text-ink">{formatPeso(normalized.rushFee)}</dd>
                  </div>
                </>
              )}
              {normalized.fulfillmentType !== 'dropoff' && (
                <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                  <dt className="text-muted">Delivery fee</dt>
                  <dd className="tnum text-right text-ink">{formatPeso(normalized.deliveryFee)}</dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-4 bg-cloth-2/60 px-4 py-3">
                <dt className="text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">Total</dt>
                <dd className="tnum text-right font-display text-[19px] text-ink">
                  {pricePending ? (
                    <span className="font-sans text-[13px] font-medium text-warning">Pending weigh-in</span>
                  ) : (
                    formatPeso(normalized.total)
                  )}
                </dd>
              </div>
              {!pricePending && (
                <>
                  <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                    <dt className="text-muted">Paid amount</dt>
                    <dd className="tnum text-right text-ink">{formatPeso(normalized.paidAmount)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                    <dt className="text-muted">Balance</dt>
                    <dd className={cn('tnum text-right font-medium', normalized.paid ? 'text-ready' : 'text-ticket')}>
                      {formatPeso(Math.max(0, normalized.total - normalized.paidAmount))}
                    </dd>
                  </div>
                </>
              )}
            </dl>
          </section>

          {normalized.deliveries.length > 0 && (
            <section aria-labelledby="delivery-heading">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 id="delivery-heading" className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">
                  Pickup &amp; delivery
                </h3>
                <span className="text-[11.5px] text-muted">
                  {pricePending
                    ? 'Weigh the bag at pickup to price the order'
                    : 'Rider flow uses active staff accounts'}
                </span>
              </div>
              <div className="space-y-3">
                {normalized.deliveries.map((leg) => (
                  <DeliveryLegPanel
                    key={leg.id}
                    leg={leg}
                    order={normalized}
                    riders={riders}
                    refresh={refresh}
                  />
                ))}
              </div>
            </section>
          )}

          <section aria-labelledby="payments-heading">
            <h3 id="payments-heading" className="mb-3 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">
              Payments
            </h3>
            {normalized.payments?.length ? (
              <ul className="divide-y divide-line rounded-panel border border-line bg-cloth px-4 text-[13px]">
                {normalized.payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span>
                      <span className="font-medium text-ink">{formatPeso(p.amount)}</span>
                      <span className="text-muted">
                        {' · '}
                        {p.method}
                        {p.channel
                          ? ` (${{ GCASH: 'GCash', PAYMAYA: 'Maya', QRPH: 'QRPh' }[p.channel] || p.channel})`
                          : ''}
                      </span>
                      {p.reference && <span className="text-muted"> · {p.reference}</span>}
                      {p.tenderedAmount != null && p.method === 'cash' && (
                        <span className="text-muted"> · cash received {formatPeso(p.tenderedAmount)}</span>
                      )}
                      {p.changeDue > 0 && (
                        <span className="text-muted"> · change {formatPeso(p.changeDue)}</span>
                      )}
                    </span>
                    <span className="text-right text-[12px] text-muted">
                      {p.receivedBy?.fullName || p.receivedBy?.username || ''}
                      {p.createdAt ? ` · ${formatDate(p.createdAt, { hour: undefined, minute: undefined })}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-panel border border-line bg-cloth px-4 py-3 text-[13px] text-muted">
                No payments recorded yet.
              </p>
            )}

            {pricePending && !normalized.paid && (
              <p className="mt-3 rounded-panel border border-warning/30 bg-warning-soft px-4 py-3 text-[12.5px] text-warning">
                Payment is collected once the rider records the actual weight at pickup. The price is
                computed from the catalog at that moment.
              </p>
            )}

            {!normalized.paid && !pricePending && (
              <div className="mt-3 grid gap-3 rounded-panel border border-line bg-cloth-2/50 px-4 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-medium text-muted">Payment amount</span>
                  <span className="tnum text-[15px] font-semibold text-ink">
                    {formatPeso(remainingBalance)}
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {payMethod === 'cash' && (
                    <Input
                      label="Cash received from customer"
                      name="payTendered"
                      type="number"
                      inputMode="decimal"
                      value={payTendered}
                      onChange={(e) => setPayTendered(e.target.value)}
                      placeholder={formatPeso(Math.max(0, normalized.total - normalized.paidAmount))}
                      helperText="Cash handed over — change is calculated from this."
                      required
                    />
                  )}
                  <Select
                    label="Payment method"
                    name="payMethod"
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className={payMethod === 'cash' ? undefined : 'sm:col-span-2'}
                    options={[
                      { value: 'cash', label: 'Cash' },
                      { value: 'ewallet', label: 'E-wallet (manual)' },
                      { value: 'bank_transfer', label: 'Bank transfer' },
                      { value: 'card', label: 'Card' },
                      { value: 'other', label: 'Other' },
                    ]}
                  />
                </div>
                <Input
                  label={payMethod === 'cash' ? 'Reference number (optional)' : 'Reference number'}
                  name="payReference"
                  value={payReference}
                  onChange={(e) => setPayReference(e.target.value)}
                  placeholder="Transaction / auth code"
                  required={payMethod !== 'cash'}
                />
                {payMethod === 'cash' && payChange !== null && (
                  <p
                    className={cn(
                      'text-[12.5px] font-medium',
                      payChange >= 0 ? 'text-ready' : 'text-danger'
                    )}
                    role="status"
                  >
                    {payChange >= 0
                      ? `Change to customer: ${formatPeso(payChange)}`
                      : `Short ${formatPeso(-payChange)} — amount received is less than the payment amount.`}
                  </p>
                )}
                {payMethod !== 'cash' && (
                  <p className="text-[12px] text-muted">Exact amount — no change for non-cash payments.</p>
                )}
                <Button
                  onClick={recordPayment}
                  loading={busy}
                  aria-disabled={!canRecord}
                  className={cn('justify-self-start', !canRecord && 'cursor-not-allowed opacity-50')}
                >
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                  Collect payment
                </Button>
              </div>
            )}

            {!normalized.paid && !pricePending && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-panel border border-brand-line bg-brand-soft/50 px-4 py-3.5">
                <div>
                  <p className="text-[13px] font-medium text-ink">GCash, Maya, or any QRPh app</p>
                  <p className="text-[12px] text-muted">
                    Show a QR for the customer to scan — payment is verified by Xendit.
                  </p>
                </div>
                <Button variant="secondary" onClick={() => openXenditQr('QRPH').catch(() => {})}>
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  Show payment QR
                </Button>
              </div>
            )}
          </section>

          {normalized.notes && (
            <section aria-labelledby="notes-heading">
              <h3 id="notes-heading" className="mb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">
                Notes
              </h3>
              <p className="rounded-panel border border-line bg-cloth-2/50 px-4 py-3 text-[13px] leading-relaxed text-ink-2">
                {normalized.notes}
              </p>
            </section>
          )}

          <section aria-labelledby="stub-heading">
            <div className="mb-2 flex items-center justify-between gap-3">
              <h3 id="stub-heading" className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">
                Customer stub
              </h3>
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-brand hover:underline"
              >
                <Printer className="h-3 w-3" aria-hidden="true" />
                Print
              </button>
            </div>
            <ClaimStub order={normalized} />
          </section>

          <p className="flex items-start gap-2 rounded-panel bg-brand-soft/60 px-3.5 py-3 text-[12px] leading-snug text-brand">
            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Customers can check this order at <span className="font-mono">/track</span> with the claim number.
            </span>
          </p>

          {normalized.status !== 'received' && (
            <p className="flex items-center gap-1.5 text-[11.5px] text-muted">
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Status changes are recorded in the order history.
            </p>
          )}
        </div>
      </Drawer>

      {qrAttempt && (
        <PaymentQrModal
          key={qrAttempt.id}
          attempt={qrAttempt}
          claimNo={normalized.claimNo}
          onClose={() => setQrAttempt(null)}
          onPaid={handleQrPaid}
          onSwitchChannel={(channel) => openXenditQr(channel, true)}
        />
      )}

      <StubPrintPortal order={open ? normalized : null} />
    </>
  );
}

export default OrderDetailDrawer;