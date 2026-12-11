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
 */
export function OrderTile({ order, onOpen, onAdvance, onPay, busy = false }) {
  const next = getNextStatus(order.status);
  const nextMeta = next ? STATUS[next] : null;

  return (
    <article
      className={cn(
        'relative flex flex-col overflow-hidden rounded-panel border border-line bg-cloth shadow-panel',
        'transition-colors duration-150 hover:border-line-strong'
      )}
    >
      {order.rush && (
        <span className="absolute inset-x-0 top-0 h-[3px] bg-ticket" aria-hidden="true" />
      )}

      <button
        type="button"
        onClick={() => onOpen(order)}
        className="w-full flex-1 px-4 pb-3 pt-4 text-left"
        aria-label={`Open order ${order.claimNo} for ${order.customerName}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-mono text-[11.5px] tracking-wide text-muted">{order.claimNo}</span>
              {order.rush && (
                <span className="rounded-full bg-ticket-soft px-1.5 py-0.5 text-[10px] font-semibold text-ticket">
                  Rush
                </span>
              )}
            </div>
            <h3 className="mt-1.5 truncate text-[15.5px] font-semibold text-ink">{order.customerName}</h3>
            <p className="mt-0.5 truncate text-[12.5px] text-muted">
              {getServiceLabel(order.serviceType)} · {formatWeight(order.weightKg)} ·{' '}
              {formatRelativeTime(order.createdAt)}
            </p>
          </div>
          <StatusBadge status={order.status} className="shrink-0" />
        </div>

        <div className="mt-4 flex items-end justify-between gap-3">
          <p className="tnum font-display text-[22px] leading-none text-ink">{formatPeso(order.total)}</p>
          <span
            className={cn(
              'flex items-center gap-0.5 text-[11.5px] font-medium',
              order.paid ? 'text-muted' : 'text-ticket'
            )}
          >
            {order.paid ? 'Paid' : 'Unpaid'}
            <ChevronRight className="h-3 w-3 opacity-50" aria-hidden="true" />
          </span>
        </div>
      </button>

      <div className="ticket-tear mx-4 flex items-center justify-between gap-2 py-3">
        <div>
          {!order.paid ? (
            <button
              type="button"
              onClick={() => onPay(order)}
              disabled={busy}
              className="rounded-field px-2 py-1 text-[12px] font-medium text-ticket transition-colors hover:bg-ticket-soft disabled:opacity-50"
            >
              Mark paid
            </button>
          ) : (
            <span className="px-2 text-[12px] text-muted">Settled</span>
          )}
        </div>

        {nextMeta ? (
          <Button size="sm" variant="secondary" onClick={() => onAdvance(order)} loading={busy}>
            {STATUS[order.status].action}
          </Button>
        ) : (
          <span className="px-2 text-[12px] text-muted">Picked up</span>
        )}
      </div>
    </article>
  );
}

export default OrderTile;
