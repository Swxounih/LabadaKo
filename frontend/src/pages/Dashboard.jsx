import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CircleAlert,
  ClipboardList,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { ordersApi } from '../services/api';
import { useApi } from '../hooks';
import { PageHeader, Skeleton } from '../components/ui';
import {
  STATUS,
  STATUS_BAR,
  STATUS_DOT,
  STATUS_ORDER,
  cn,
  formatDayHeading,
  formatDayNumber,
  formatPeso,
  formatRelativeTime,
  formatWeight,
  getServiceLabel,
  greetingFor,
  shopDate,
} from '../utils';

function Trend({ current, previous, label = 'vs yesterday' }) {
  if (previous === undefined || previous === null) return null;
  const diff = current - previous;
  if (diff === 0) {
    return <span className="text-[11.5px] text-muted">Same as {label}</span>;
  }
  const up = diff > 0;
  return (
    <span className={cn('inline-flex items-center gap-1 text-[11.5px]', up ? 'text-ready' : 'text-danger')}>
      {up ? <TrendingUp className="h-3 w-3" aria-hidden="true" /> : <TrendingDown className="h-3 w-3" aria-hidden="true" />}
      {up ? '+' : ''}
      {diff} {label}
    </span>
  );
}

function WeekBars({ week }) {
  const max = Math.max(...week.map((day) => day.revenue), 1);

  return (
    <div className="flex h-36 items-end gap-2" role="img" aria-label="Revenue for the last seven days">
      {week.map((day) => {
        const height = Math.max((day.revenue / max) * 100, day.revenue > 0 ? 6 : 2);
        return (
          <div key={day.date} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
            <span className="tnum text-[10.5px] text-muted">
              {day.revenue > 0 ? Math.round(day.revenue) : '—'}
            </span>
            <div className="flex h-24 w-full items-end">
              <div
                className={cn(
                  'w-full rounded-t-[3px] transition-colors',
                  day.date === shopDate() ? 'bg-brand' : 'bg-brand/25 hover:bg-brand/40'
                )}
                style={{ height: `${height}%` }}
                title={`${formatDayHeading(day.date)}: ${formatPeso(day.revenue)}`}
              />
            </div>
            <span className="text-[10.5px] text-muted">
              {formatDayNumber(day.date)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Dashboard — a calm read of what the shop looks like right now.
 */
export function Dashboard() {
  const [refreshKey, setRefreshKey] = useState(0);

  const fetchStats = useCallback(() => ordersApi.getStats(), []);
  const fetchLatest = useCallback(() => ordersApi.list({ limit: 5, sort: 'newest' }), []);

  const { data: stats, loading } = useApi(fetchStats, { immediate: true, deps: [refreshKey] });
  const { data: latest } = useApi(fetchLatest, {
    immediate: true,
    deps: [refreshKey],
  });

  const refresh = () => {
    setRefreshKey((key) => key + 1);
  };

  const today = shopDate();
  const statusCounts = stats?.byStatus || {};
  const inShop = stats?.inShop ?? 0;
  const unpaidOrders = stats?.unpaidCount ?? 0;
  const readyOver24h = stats?.readyOver24h ?? 0;
  const rushOpen = stats?.rushOpen ?? 0;
  const pendingPrice = stats?.pendingPriceCount ?? 0;
  const attentionCount = readyOver24h + rushOpen + unpaidOrders + pendingPrice;

  return (
    <div className="space-y-6 animate-rise">
      <PageHeader
        eyebrow={formatDayHeading(today)}
        title={`${greetingFor()}, how is the shop?`}
        description="A quick read of today's counter, the baskets in the back, and what needs a nudge."
        actions={
          <Link
            to="/reports"
            className="inline-flex h-10 items-center gap-2 rounded-field border border-line bg-cloth px-4 text-[14px] font-medium text-ink transition-colors hover:bg-cloth-2"
          >
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            Reports
          </Link>
        }
      />

      {/* Today's receipt */}
      <section className="overflow-hidden rounded-panel border border-line bg-cloth shadow-panel" aria-label="Today at a glance">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-line px-4 py-2.5 sm:px-5">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-muted">Today · {formatDayHeading(today)}</p>
          <p className="tnum text-[11.5px] text-muted">
            {stats ? `${stats.today.orders} orders · ${formatWeight(stats.today.kg)}` : '—'}
          </p>
        </div>

        {loading && !stats ? (
          <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="space-y-2">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-7 w-20" />
                <Skeleton className="h-3 w-28" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-px bg-line lg:grid-cols-4">
            <div className="bg-cloth px-4 py-4 sm:px-5">
              <p className="text-[12.5px] text-muted">Orders taken today</p>
              <p className="tnum mt-1 font-display text-[28px] leading-none text-ink">{stats?.today.orders ?? 0}</p>
              <p className="mt-1.5">
                <Trend current={stats?.today.orders ?? 0} previous={stats?.yesterday.orders ?? 0} />
              </p>
            </div>
            <div className="bg-cloth px-4 py-4 sm:px-5">
              <p className="text-[12.5px] text-muted">Sales today</p>
              <p className="tnum mt-1 font-display text-[28px] leading-none text-ink">
                {formatPeso(stats?.today.sales ?? 0)}
              </p>
              <p className="mt-1.5 text-[11.5px] text-muted">
                {formatPeso(stats?.today.collected ?? 0)} collected
              </p>
            </div>
            <div className="bg-cloth px-4 py-4 sm:px-5">
              <p className="text-[12.5px] text-muted">In the shop now</p>
              <p className="tnum mt-1 font-display text-[28px] leading-none text-ink">{inShop}</p>
              <p className="mt-1.5 text-[11.5px] text-muted">
                {statusCounts.received ?? 0} received · {statusCounts.washing ?? 0} washing
              </p>
            </div>
            <div className="bg-cloth px-4 py-4 sm:px-5">
              <p className="text-[12.5px] text-muted">Ready for pickup</p>
              <p className="tnum mt-1 font-display text-[28px] leading-none text-ready">{stats?.ready ?? 0}</p>
              <p className="mt-1.5 text-[11.5px] text-muted">
                {readyOver24h > 0
                  ? `${readyOver24h} waiting over a day`
                  : pendingPrice > 0
                    ? `${pendingPrice} pickup ${pendingPrice === 1 ? 'order' : 'orders'} awaiting weigh-in`
                    : 'All fresh on the shelf'}
              </p>
            </div>
          </div>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Pipeline */}
        <section className="rounded-panel border border-line bg-cloth p-5 shadow-panel lg:col-span-2" aria-labelledby="pipeline-heading">
          <div className="flex items-center justify-between gap-3">
            <h2 id="pipeline-heading" className="font-display text-[18px] text-ink">
              Where the laundry is
            </h2>
            <Link to="/orders?status=all" className="inline-flex items-center gap-1 text-[12.5px] font-medium text-brand hover:underline">
              All orders
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-4 space-y-2">
            {STATUS_ORDER.map((key) => {
              const count = statusCounts[key] ?? 0;
              const total = stats?.totalOrders || 1;
              const share = Math.round((count / total) * 100);

              return (
                <Link
                  key={key}
                  to={`/orders?status=${key}`}
                  className="group flex items-center gap-3 rounded-field border border-transparent px-2 py-2 transition-colors hover:border-line hover:bg-cloth-2/60"
                >
                  <span className={cn('h-2 w-2 shrink-0 rounded-full', STATUS_DOT[key])} aria-hidden="true" />
                  <span className="w-28 shrink-0 text-[13px] text-ink">{STATUS[key].label}</span>
                  <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-cloth-2" aria-hidden="true">
                    <span
                      className={cn('block h-full rounded-full', STATUS_BAR[key])}
                      style={{ width: `${Math.max(share, count > 0 ? 3 : 0)}%` }}
                    />
                  </span>
                  <span className="tnum w-8 shrink-0 text-right text-[13.5px] font-medium text-ink">{count}</span>
                  <span className="tnum hidden w-10 shrink-0 text-right text-[11.5px] text-muted sm:block">{share}%</span>
                </Link>
              );
            })}
          </div>

          <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3 text-[12.5px]">
            <span className="text-muted">
              {stats?.totalOrders ?? 0} orders on record · {stats?.completedOrders ?? 0} claimed
              {pendingPrice > 0 ? ` · ${pendingPrice} awaiting weigh-in` : ''}
            </span>
            <span className="tnum text-muted">Avg ticket {formatPeso(stats?.avgTicket ?? 0)}</span>
          </div>
        </section>

        {/* Attention */}
        <section className="rounded-panel border border-line bg-cloth p-5 shadow-panel" aria-labelledby="attention-heading">
          <div className="flex items-center gap-2">
            <CircleAlert className="h-4 w-4 text-warning" aria-hidden="true" />
            <h2 id="attention-heading" className="font-display text-[18px] text-ink">
              Needs attention
            </h2>
          </div>

          {loading && !stats ? (
            <div className="mt-4 space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : attentionCount === 0 ? (
            <div className="mt-5 rounded-field bg-ready-soft px-4 py-4">
              <p className="text-[13.5px] font-medium text-ready">Nothing is waiting on you.</p>
              <p className="mt-1 text-[12.5px] leading-snug text-ready/80">
                No overdue pickups, no rush orders open, and every ticket is paid.
              </p>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {readyOver24h > 0 && (
                <li>
                  <Link to="/reports?tab=unclaimed" className="group flex items-center gap-3 py-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ready-soft text-ready">
                      <ClipboardList className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium text-ink">{readyOver24h} ready over a day</span>
                      <span className="block text-[12px] text-muted">Call the customer or check the shelf.</span>
                    </span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-muted group-hover:text-ink" aria-hidden="true" />
                  </Link>
                </li>
              )}
              {rushOpen > 0 && (
                <li>
                  <Link to="/orders?rush=1" className="group flex items-center gap-3 py-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ticket-soft text-ticket">
                      <CircleAlert className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium text-ink">{rushOpen} rush orders open</span>
                      <span className="block text-[12px] text-muted">Same-day promise is still running.</span>
                    </span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-muted group-hover:text-ink" aria-hidden="true" />
                  </Link>
                </li>
              )}
              {pendingPrice > 0 && (
                <li>
                  <Link to="/orders?status=received" className="group flex items-center gap-3 py-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
                      <ClipboardList className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium text-ink">
                        {pendingPrice} {pendingPrice === 1 ? 'pickup request' : 'pickup requests'} to weigh
                      </span>
                      <span className="block text-[12px] text-muted">
                        Price is set when the rider records the actual weight.
                      </span>
                    </span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-muted group-hover:text-ink" aria-hidden="true" />
                  </Link>
                </li>
              )}
              {unpaidOrders > 0 && (
                <li>
                  <Link to="/orders?paid=unpaid" className="group flex items-center gap-3 py-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-warning-soft text-warning">
                      <CircleAlert className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium text-ink">
                        {unpaidOrders} {unpaidOrders === 1 ? 'ticket' : 'tickets'} unpaid
                      </span>
                      <span className="block text-[12px] text-muted">
                        {formatPeso(stats?.outstandingBalance ?? 0)} still to collect.
                      </span>
                    </span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-muted group-hover:text-ink" aria-hidden="true" />
                  </Link>
                </li>
              )}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Week */}
        <section className="rounded-panel border border-line bg-cloth p-5 shadow-panel lg:col-span-2" aria-labelledby="week-heading">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="week-heading" className="font-display text-[18px] text-ink">
                Last seven days
              </h2>
              <p className="mt-0.5 text-[12.5px] text-muted">Sales by day, newest on the right.</p>
            </div>
            <p className="tnum text-right text-[12.5px] text-muted">
              <span className="block font-display text-[18px] text-ink">
                {formatPeso((stats?.week || []).reduce((sum, day) => sum + day.revenue, 0))}
              </span>
              week to date
            </p>
          </div>

          <div className="mt-4">
            {stats?.week?.length ? (
              <WeekBars week={stats.week} />
            ) : (
              <Skeleton className="h-36 w-full" />
            )}
          </div>
        </section>

        {/* Latest */}
        <section className="rounded-panel border border-line bg-cloth p-5 shadow-panel" aria-labelledby="latest-heading">
          <div className="flex items-center justify-between gap-3">
            <h2 id="latest-heading" className="font-display text-[18px] text-ink">
              Latest orders
            </h2>
            <Link to="/orders" className="text-[12.5px] font-medium text-brand hover:underline">
              View all
            </Link>
          </div>

          <ul className="mt-2 divide-y divide-line">
            {latest?.orders?.length ? (
              latest.orders.map((order) => (
                <li key={order.id}>
                  <Link
                    to={`/orders?q=${encodeURIComponent(order.claimNo)}&status=all`}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-medium text-ink">
                        {order.customer?.fullName || order.customerName || 'Unknown Customer'}
                      </span>
                      <span className="block truncate text-[11.5px] text-muted">
                        {order.service?.name || getServiceLabel(order.service?.code || order.serviceType)} · {formatRelativeTime(order.createdAt)}
                      </span>
                    </span>
                    <span className="tnum shrink-0 text-[12.5px] text-ink">
                      {order.weightKg === null || order.weightKg === undefined
                        ? 'Pending'
                        : formatPeso(order.total)}
                    </span>
                  </Link>
                </li>
              ))
            ) : (
              <li className="py-3 text-[12.5px] text-muted">No orders yet today.</li>
            )}
          </ul>
        </section>
      </div>

      <p className="text-[11.5px] text-muted">
        Numbers update when you open this page. Use{' '}
        <button type="button" onClick={refresh} className="font-medium text-brand hover:underline">
          refresh
        </button>{' '}
        after a busy stretch at the counter.
      </p>
    </div>
  );
}

export default Dashboard;
