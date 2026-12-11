import { ChevronRight } from 'lucide-react';
import { Button, StatusBadge } from '../ui';
import {
  STATUS,
  cn,
  formatPeso,
  formatRelativeTime,
  formatWeight,
  getNextStatus,
  getServiceLabel,
} from '../../utils';

/**
 * OrderTile — a claim ticket with the next action attached.
 * Supports both v1 (customerName, serviceType) and v2 (customer.fullName, service.code) formats.
 */
export function OrderTile({ order, onOpen, onAdvance, onPay, busy = false }) {
  // Handle both v1 and v2 order formats
  const customerName = order.customer?.fullName || order.customerName || 'Unknown Customer';
  const serviceCode = order.service?.code || order.serviceType || 'unknown';
  const claimNo = order.claimNo;
  const weightKg = order.weightKg;
  const rush = order.rush;
  const total = order.total;
  const paid = order.paid;
  const status = order.status;
  const createdAt = order.createdAt;

  const next = getNextStatus(status);
  const nextMeta = next ? STATUS[next] : null;

  return (
    <article
      className={cn(
        'relative flex flex-col overflow-hidden rounded-panel border border-line bg-cloth shadow-panel',
        'transition-colors duration-150 hover:border-line-strong'
      )}
    >
      {rush && (
        <span className="absolute inset-x-0 top-0 h-[3px] bg-ticket" aria-hidden="true" />
      )}

      <button
        type="button"
        onClick={() => onOpen(order)}
        className="w-full flex-1 px-4 pb-3 pt-4 text-left"
        aria-label={`Open order ${claimNo} for ${customerName}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-mono text-[11.5px] tracking-wide text-muted">{claimNo}</span>
              {rush && (
                <span className="rounded-full bg-ticket-soft px-1.5 py-0.5 text-[10px] font-semibold text-ticket">
                  Rush
                </span>
              )}
            </div>
            <h3 className="mt-1.5 truncate text-[15.5px] font-semibold text-ink">{customerName}</h3>
            <p className="mt-0.5 truncate text-[12.5px] text-muted">
              {getServiceLabel(serviceCode)} · {formatWeight(weightKg)} ·{' '}
              {formatRelativeTime(createdAt)}
            </p>
          </div>
          <StatusBadge status={status} className="shrink-0" />
        </div>

        <div className="mt-4 flex items-end justify-between gap-3">
          <p className="tnum font-display text-[22px] leading-none text-ink">{formatPeso(total)}</p>
          <span
            className={cn(
              'flex items-center gap-0.5 text-[11.5px] font-medium',
              paid ? 'text-muted' : 'text-ticket'
            )}
          >
            {paid ? 'Paid' : 'Unpaid'}
            <ChevronRight className="h-3 w-3 opacity-50" aria-hidden="true" />
          </span>
        </div>
      </button>

      <div className="ticket-tear mx-4 flex items-center justify-between gap-2 py-3">
        <div>
          {!paid ? (
            <button
              type="button"
              onClick={() => onPay(order)}
              disabled={busy}
              className="rounded-field px-2 py-1 text-[12px] font-medium text-ticket transition-colors hover:bg-ticket-soft disabled:opacity-50"
            >
              Collect payment
            </button>
          ) : (
            <span className="px-2 text-[12px] text-muted">Settled</span>
          )}
        </div>

        {nextMeta ? (
          <Button size="sm" variant="secondary" onClick={() => onAdvance(order)} loading={busy}>
            {STATUS[status].action}
          </Button>
        ) : (
          <span className="px-2 text-[12px] text-muted">Picked up</span>
        )}
      </div>
    </article>
  );
}

export default OrderTile;