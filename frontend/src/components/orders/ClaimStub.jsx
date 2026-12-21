import { createPortal } from 'react-dom';
import QRCode from 'react-qr-code';
import { LogoMark } from '../ui';
import {
  formatDate,
  formatDateOnly,
  formatPeso,
  formatWeight,
  getAddonLabel,
  getDeliveryKindLabel,
  getFulfillmentLabel,
  getServiceLabel,
  isPricePending,
} from '../../utils';

/**
 * ClaimStub — the physical ticket, on screen and on paper.
 * Supports both v1 and v2 order formats.
 */
export function ClaimStub({ order, className = '' }) {
  if (!order) return null;

  // Normalize order fields
  const customerName = order.customer?.fullName || order.customerName || 'Unknown Customer';
  const phone = order.customer?.phone || order.phone || '';
  const serviceCode = order.service?.code || order.serviceType || 'unknown';
  const serviceName = order.service?.name || getServiceLabel(serviceCode);
  const addons = order.addons || (order.addonIds ? order.addonIds : []);
  const rush = order.rush ?? false;
  const weightKg = order.weightKg ?? 0;
  const total = order.total ?? 0;
  const paid = order.paid ?? false;
  const createdAt = order.createdAt ?? order.created_at;
  const fulfillmentType = order.fulfillmentType || 'dropoff';
  const deliveries = order.deliveries || [];
  const deliveryFee = order.deliveryFee ?? 0;
  const pricePending = isPricePending(order);
  const paysOnDelivery = fulfillmentType === 'delivery' || fulfillmentType === 'pickup_and_delivery';

  return (
    <article className={`stub-sheet rounded-stub border border-line bg-cloth p-5 ${className}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-2">
          <LogoMark className="h-7 w-7" />
          <span className="font-display text-[16px] font-semibold text-ink">LabadaKo</span>
        </div>
        <span className="text-[11px] text-muted">Claim stub</span>
      </div>

      <div className="mt-4 flex items-start justify-between gap-4">
        <p className="font-mono text-[23px] font-medium tracking-wide text-ink">{order.claimNo}</p>
        <div className="shrink-0 rounded-field border border-line bg-white p-1.5" aria-hidden="true">
          <QRCode
            value={`${window.location.origin}/track?c=${order.claimNo}`}
            size={64}
            bgColor="#FFFFFF"
            fgColor="#0B1220"
          />
        </div>
      </div>

      <dl className="mt-4 space-y-1.5 text-[12.5px]">
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Customer</dt>
          <dd className="text-right font-medium text-ink">{customerName}</dd>
        </div>
        {phone && (
          <div className="flex justify-between gap-4">
            <dt className="text-muted">Phone</dt>
            <dd className="text-right text-ink text-[11px]">{phone}</dd>
          </div>
        )}
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Service</dt>
          <dd className="text-right text-ink">
            {serviceName}
            {rush ? <span className="ml-1.5 font-medium text-ticket">· Rush</span> : null}
          </dd>
        </div>
        {fulfillmentType !== 'dropoff' && (
          <div className="flex justify-between gap-4">
            <dt className="text-muted">Fulfillment</dt>
            <dd className="text-right text-ink">{getFulfillmentLabel(fulfillmentType)}</dd>
          </div>
        )}
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Weight</dt>
          <dd className="text-right text-ink">
            {pricePending ? 'Recorded at pickup' : formatWeight(weightKg)}
          </dd>
        </div>
        {deliveries.map((leg) => (
          <div key={leg.id || `${leg.kind}-${leg.scheduledDate}`} className="flex justify-between gap-4">
            <dt className="text-muted">{getDeliveryKindLabel(leg.kind)}</dt>
            <dd className="text-right text-ink">
              {formatDateOnly(leg.scheduledDate)} · {leg.slotLabel}
            </dd>
          </div>
        ))}
        {addons?.length > 0 && (
          <div className="flex justify-between gap-4">
            <dt className="text-muted">Add-ons</dt>
            <dd className="text-right text-ink">
              {Array.isArray(addons[0])
                ? addons.map(getAddonLabel).join(', ')
                : addons.map((a) => getAddonLabel(a.code || a)).join(', ')}
            </dd>
          </div>
        )}
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Received</dt>
          <dd className="text-right text-ink">{formatDate(createdAt, { hour: undefined, minute: undefined })}</dd>
        </div>
      </dl>

      <div className="ticket-tear my-4" />

      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-[11.5px] text-muted">
            Total{deliveryFee > 0 ? ` (incl. ${formatPeso(deliveryFee)} delivery)` : ''}
          </p>
          <p className="tnum font-display text-[22px] leading-tight text-ink">
            {pricePending ? 'Pending' : formatPeso(total)}
          </p>
        </div>
        <span className={`text-[11.5px] font-medium ${paid ? 'text-ready' : 'text-ticket'}`}>
          {paid
            ? 'Paid'
            : pricePending
              ? 'Price confirmed at pickup'
              : paysOnDelivery
                ? 'Pay on delivery'
                : 'Pay on pickup'}
        </span>
      </div>

      <p className="mt-4 text-[10.5px] leading-snug text-muted">
        Keep this ticket. Track your order anytime at /track with the number above.
      </p>
    </article>
  );
}

/**
 * StubPrintPortal — only visible on paper, via body.printing.
 */
export function StubPrintPortal({ order }) {
  if (!order) return null;

  return createPortal(
    <div id="print-root">
      <div className="stub-sheet" style={{ width: '136mm' }}>
        <ClaimStub order={order} />
      </div>
    </div>,
    document.body
  );
}

export default ClaimStub;