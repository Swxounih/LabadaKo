import { useState } from 'react';
import { Check, MapPin, Phone, Truck, User, Weight, X } from 'lucide-react';
import { deliveriesApi } from '../../services/api';
import { Badge, Button, Input, Select } from '../ui';
import {
  cn,
  formatDateOnly,
  formatPeso,
  getDeliveryKindLabel,
  getDeliveryStatusMeta,
  isPricePending,
} from '../../utils';

/**
 * DeliveryLegPanel — one pickup or return leg of an order, with the rider
 * assignment, dispatch, doorstep weigh-in, and COD collection controls.
 */
export function DeliveryLegPanel({ leg, order, riders = [], refresh }) {
  const [acting, setActing] = useState(false);
  const [localError, setLocalError] = useState(null);
  const [riderId, setRiderId] = useState(leg.assignedTo ? String(leg.assignedTo) : '');
  const [weight, setWeight] = useState('');
  const [payMethod, setPayMethod] = useState('cash');
  const [payTendered, setPayTendered] = useState('');
  const [payReference, setPayReference] = useState('');
  const [showFail, setShowFail] = useState(false);
  const [failReason, setFailReason] = useState('');
  const [showCancel, setShowCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  const statusMeta = getDeliveryStatusMeta(leg.status);
  const pendingWeight = isPricePending(order);
  const remaining = Math.max(0, Number(order.total || 0) - Number(order.paidAmount || 0));
  const needsCod = leg.kind === 'return' && !order.paid && remaining > 0;

  const run = async (fn) => {
    setActing(true);
    setLocalError(null);
    try {
      await fn();
      await refresh();
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setActing(false);
    }
  };

  const assign = () => {
    if (!riderId) {
      setLocalError('Choose a rider first.');
      return;
    }
    run(() => deliveriesApi.assign(leg.id, Number(riderId)));
  };

  const dispatch = () => run(() => deliveriesApi.dispatch(leg.id));
  const unassign = () => run(() => deliveriesApi.unassign(leg.id));

  const deliver = () => {
    if (leg.kind === 'pickup') {
      run(async () => {
        const body = {};
        if (pendingWeight) {
          const w = Number(weight);
          if (!weight.trim() || !Number.isFinite(w) || w <= 0) {
            throw new Error('Enter the actual weight (kg) before completing pickup.');
          }
          body.weightKg = w;
        }
        await deliveriesApi.deliver(leg.id, body);
      });
      return;
    }

    run(async () => {
      const body = {};
      if (needsCod) {
        if (payMethod === 'cash') {
          const tendered = Number(payTendered);
          if (payTendered.trim() === '' || !Number.isFinite(tendered) || tendered < remaining) {
            throw new Error(
              `Enter the cash received — it must cover the ${formatPeso(remaining)} balance.`
            );
          }
          body.payment = { method: 'cash', tenderedAmount: tendered };
        } else {
          if (!payReference.trim()) {
            throw new Error('Reference is required for non-cash payments.');
          }
          body.payment = { method: payMethod, reference: payReference.trim() };
        }
      }
      await deliveriesApi.deliver(leg.id, body);
    });
  };

  const markFailed = () => {
    if (!failReason.trim()) {
      setLocalError('Enter a short reason for the failed delivery.');
      return;
    }
    run(async () => {
      await deliveriesApi.fail(leg.id, failReason.trim());
      setShowFail(false);
      setFailReason('');
    });
  };

  const cancelLeg = () => {
    run(async () => {
      await deliveriesApi.cancel(leg.id, cancelReason.trim());
      setShowCancel(false);
      setCancelReason('');
    });
  };

  const tenderedNum = Number(payTendered);
  const codChange =
    payMethod === 'cash' && payTendered.trim() !== '' && Number.isFinite(tenderedNum)
      ? tenderedNum - remaining
      : null;

  const canAssign = ['scheduled', 'failed'].includes(leg.status);
  const canCancel = ['scheduled', 'assigned', 'failed'].includes(leg.status);

  return (
    <article className="rounded-panel border border-line bg-cloth p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[13.5px] font-semibold text-ink">
            {leg.kind === 'pickup' ? (
              <Truck className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
            ) : (
              <MapPin className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
            )}
            {getDeliveryKindLabel(leg.kind)}
          </p>
          <p className="mt-0.5 text-[12px] text-muted">
            {formatDateOnly(leg.scheduledDate)} · {leg.slotLabel}
            {leg.zoneName ? ` · ${leg.zoneName}` : ''} · {formatPeso(leg.fee)}
          </p>
        </div>
        <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
      </header>

      <p className="mt-2 text-[12.5px] leading-snug text-ink-2">{leg.address}</p>

      {leg.rider && (
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-2">
          <span className="inline-flex items-center gap-1.5">
            <User className="h-3 w-3 text-muted" aria-hidden="true" />
            {leg.rider.fullName || leg.rider.username}
          </span>
          {leg.rider.phone && (
            <span className="inline-flex items-center gap-1.5 text-muted">
              <Phone className="h-3 w-3" aria-hidden="true" />
              {leg.rider.phone}
            </span>
          )}
        </p>
      )}

      {leg.status === 'failed' && leg.failureReason && (
        <p className="mt-2 rounded-field bg-danger-soft px-3 py-2 text-[12px] text-danger" role="status">
          Failed: {leg.failureReason}
        </p>
      )}
      {leg.status === 'delivered' && leg.deliveredAt && (
        <p className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-medium text-ready">
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          Delivered
        </p>
      )}

      {/* Assignment (scheduled / failed) */}
      {canAssign && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Select
            label="Assign rider"
            name={`rider-${leg.id}`}
            value={riderId}
            onChange={(event) => setRiderId(event.target.value)}
            options={riders.map((r) => ({
              value: String(r.id),
              label: `${r.fullName}${r.phone ? ` · ${r.phone}` : ''}`,
            }))}
            placeholder={riders.length ? 'Select active staff' : 'No active staff'}
            className="min-w-[180px] flex-1"
          />
          <Button variant="secondary" onClick={assign} loading={acting} disabled={acting || !riders.length}>
            {leg.status === 'failed' ? 'Reassign' : 'Assign'}
          </Button>
        </div>
      )}

      {/* Assigned: dispatch / unassign */}
      {leg.status === 'assigned' && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button onClick={dispatch} loading={acting} disabled={acting}>
            <Truck className="h-4 w-4" aria-hidden="true" />
            Out for delivery
          </Button>
          <Button variant="secondary" size="sm" onClick={unassign} disabled={acting}>
            Unassign
          </Button>
        </div>
      )}

      {/* Out for delivery: complete or fail */}
      {leg.status === 'out_for_delivery' && (
        <div className="mt-3 space-y-3">
          {leg.kind === 'pickup' && pendingWeight && (
            <div className="rounded-panel border border-brand-line bg-brand-soft/40 p-3">
              <Input
                label="Actual weight at pickup (kg)"
                name={`leg-weight-${leg.id}`}
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0.1"
                value={weight}
                onChange={(event) => setWeight(event.target.value)}
                icon={<Weight className="h-3.5 w-3.5" aria-hidden="true" />}
                placeholder="3.0"
                helperText="Price is computed from the catalog when the weight is saved."
                required
              />
            </div>
          )}

          {leg.kind === 'return' && needsCod && (
            <div className="rounded-panel border border-ticket/30 bg-ticket-soft/40 p-3">
              <p className="text-[12.5px] font-medium text-ink">
                Collect {formatPeso(remaining)} before releasing the laundry
              </p>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                {payMethod === 'cash' && (
                  <Input
                    label="Cash received"
                    name={`leg-cash-${leg.id}`}
                    type="number"
                    inputMode="decimal"
                    value={payTendered}
                    onChange={(event) => setPayTendered(event.target.value)}
                    placeholder={formatPeso(remaining)}
                    required
                  />
                )}
                <Select
                  label="Payment method"
                  name={`leg-method-${leg.id}`}
                  value={payMethod}
                  onChange={(event) => setPayMethod(event.target.value)}
                  className={payMethod === 'cash' ? undefined : 'sm:col-span-2'}
                  options={[
                    { value: 'cash', label: 'Cash (COD)' },
                    { value: 'ewallet', label: 'E-wallet (manual)' },
                    { value: 'bank_transfer', label: 'Bank transfer' },
                    { value: 'card', label: 'Card' },
                    { value: 'other', label: 'Other' },
                  ]}
                />
              </div>
              {payMethod !== 'cash' && (
                <Input
                  label="Reference number"
                  name={`leg-ref-${leg.id}`}
                  value={payReference}
                  onChange={(event) => setPayReference(event.target.value)}
                  placeholder="Transaction / auth code"
                  className="mt-3"
                  required
                />
              )}
              {codChange !== null && (
                <p
                  className={cn(
                    'mt-2 text-[12px] font-medium',
                    codChange >= 0 ? 'text-ready' : 'text-danger'
                  )}
                  role="status"
                >
                  {codChange >= 0
                    ? `Change to customer: ${formatPeso(codChange)}`
                    : `Short ${formatPeso(-codChange)} — must cover the balance.`}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={deliver} loading={acting} disabled={acting}>
              <Check className="h-4 w-4" aria-hidden="true" />
              {leg.kind === 'pickup'
                ? pendingWeight
                  ? 'Save weight & complete pickup'
                  : 'Complete pickup'
                : needsCod
                  ? `Collect ${formatPeso(remaining)} & deliver`
                  : 'Mark delivered'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowFail((v) => !v)}
              disabled={acting}
            >
              Mark failed
            </Button>
          </div>

          {showFail && (
            <div className="flex flex-wrap items-end gap-2 rounded-panel border border-line bg-cloth-2/40 p-3">
              <Input
                label="Failure reason"
                name={`leg-fail-${leg.id}`}
                value={failReason}
                onChange={(event) => setFailReason(event.target.value)}
                placeholder="No one home, wrong address…"
                className="min-w-[180px] flex-1"
              />
              <Button variant="danger" size="sm" onClick={markFailed} loading={acting} disabled={acting}>
                Confirm failed
              </Button>
            </div>
          )}
        </div>
      )}

      {leg.status === 'cancelled' && (
        <p className="mt-2 text-[12px] text-muted">This leg was cancelled.</p>
      )}

      {/* Cancel leg (scheduled / assigned / failed) */}
      {canCancel && (
        <div className="mt-2">
          {showCancel ? (
            <div className="flex flex-wrap items-end gap-2 rounded-panel border border-line bg-cloth-2/40 p-3">
              <Input
                label="Cancellation reason (optional)"
                name={`leg-cancel-${leg.id}`}
                value={cancelReason}
                onChange={(event) => setCancelReason(event.target.value)}
                placeholder="Customer asked to hold the bag…"
                className="min-w-[180px] flex-1"
              />
              <Button variant="danger" size="sm" onClick={cancelLeg} loading={acting} disabled={acting}>
                Confirm cancel
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setShowCancel(false)} disabled={acting}>
                Keep
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowCancel(true)}
              disabled={acting}
              className="inline-flex items-center gap-1 text-[11.5px] font-medium text-muted hover:text-danger"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              Cancel this leg
            </button>
          )}
        </div>
      )}

      {localError && (
        <p className="mt-2 text-[12px] text-danger" role="alert">
          {localError}
        </p>
      )}
    </article>
  );
}

export default DeliveryLegPanel;
