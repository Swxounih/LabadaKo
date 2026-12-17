import { useCallback, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Download,
  Printer,
  SearchX,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { reportsApi } from '../services/api';
import { useApi } from '../hooks';
import { Button, EmptyState, PageHeader, Segmented, Skeleton, Switch, Table } from '../components/ui';
import {
  RANGE_PRESETS,
  cn,
  daysApart,
  formatDateOnly,
  formatPeso,
  formatRangeLabel,
  formatWeight,
  getServiceLabel,
  rangeForPreset,
  shopDate,
} from '../utils';

const METRICS = [
  { value: 'sales', label: 'Sales' },
  { value: 'orders', label: 'Orders' },
  { value: 'kg', label: 'Kilos' },
];

function compactPeso(value) {
  if (value >= 1000) return `₱${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
  return `₱${Math.round(value)}`;
}

function niceMax(value) {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const normalized = value / magnitude;
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
}

function Delta({ value, previous, invert = false }) {
  if (previous === undefined || previous === null) return null;
  if (!previous) {
    return value > 0 ? <span className="text-[11.5px] text-muted">No previous activity</span> : null;
  }

  const change = ((value - previous) / previous) * 100;
  if (Math.abs(change) < 0.05) return <span className="text-[11.5px] text-muted">No change</span>;

  const up = change > 0;
  const good = invert ? !up : up;

  return (
    <span className={cn('inline-flex items-center gap-1 text-[11.5px] font-medium', good ? 'text-ready' : 'text-danger')}>
      {up ? <ArrowUpRight className="h-3 w-3" aria-hidden="true" /> : <ArrowDownRight className="h-3 w-3" aria-hidden="true" />}
      {Math.abs(change).toFixed(1)}%
      <span className="font-normal text-muted">vs previous</span>
    </span>
  );
}

function MetricBand({ summary, previous }) {
  const items = [
    { label: 'Sales', value: formatPeso(summary.sales), raw: summary.sales, prev: previous?.sales },
    { label: 'Collected', value: formatPeso(summary.collected), raw: summary.collected, prev: previous?.collected },
    {
      label: 'Receivable',
      value: formatPeso(summary.receivable),
      raw: summary.receivable,
      prev: previous?.receivable,
      invert: true,
    },
    { label: 'Orders', value: summary.orders, raw: summary.orders, prev: previous?.orders },
    { label: 'Kilos washed', value: formatWeight(summary.kg), raw: summary.kg, prev: previous?.kg },
    { label: 'Average ticket', value: formatPeso(summary.avgTicket), raw: summary.avgTicket, prev: previous?.avgTicket },
  ];

  return (
    <div className="report-block grid grid-cols-2 gap-px overflow-hidden rounded-panel border border-line bg-line shadow-panel sm:grid-cols-3 xl:grid-cols-6">
      {items.map((item) => (
        <div key={item.label} className="bg-cloth px-4 py-4">
          <p className="text-[12px] text-muted">{item.label}</p>
          <p className="tnum mt-1 font-display text-[24px] leading-none text-ink">{item.value}</p>
          <p className="mt-1.5">
            <Delta value={item.raw} previous={item.prev} invert={item.invert} />
          </p>
        </div>
      ))}
    </div>
  );
}

function TrendChart({ series, metric }) {
  const isMoney = metric === 'sales';
  const max = niceMax(Math.max(...series.map((point) => point[metric]), 1));
  const labelEvery = Math.ceil(series.length / (series.length > 16 ? 8 : series.length));
  const ticks = [1, 0.75, 0.5, 0.25, 0];

  if (!series.length) {
    return <div className="flex h-56 items-center justify-center text-[13px] text-muted">No activity in this range.</div>;
  }

  const formatTick = (value) => {
    if (value === 0) return '0';
    if (isMoney) return compactPeso(value);
    if (metric === 'kg') return `${Math.round(value)} kg`;
    return Math.round(value);
  };

  const formatValue = (point) => {
    if (isMoney) return formatPeso(point[metric]);
    if (metric === 'kg') return formatWeight(point[metric]);
    return `${point[metric]} ${point[metric] === 1 ? 'order' : 'orders'}`;
  };

  return (
    <div className="mt-4">
      <div className="flex gap-2">
        <div className="tnum flex h-48 w-12 shrink-0 flex-col justify-between text-right text-[10px] text-muted">
          {ticks.map((fraction) => (
            <span key={fraction}>{formatTick(max * fraction)}</span>
          ))}
        </div>

        <div className="relative h-48 flex-1">
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between" aria-hidden="true">
            {ticks.map((fraction) => (
              <span key={fraction} className="h-px w-full bg-line/70" />
            ))}
          </div>

          <div className="absolute inset-0 flex items-end gap-1">
            {series.map((point) => {
              const height = Math.max((point[metric] / max) * 100, point[metric] > 0 ? 1.5 : 0);
              return (
                <div key={point.key} className="group flex h-full min-w-0 flex-1 items-end">
                  <div
                    className={cn(
                      'w-full rounded-t-[2px] transition-colors',
                      point[metric] > 0 ? 'bg-brand/75 group-hover:bg-brand' : 'bg-cloth-2'
                    )}
                    style={{ height: `${height}%` }}
                    title={`${point.label}: ${formatValue(point)}`}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="ml-14 mt-1.5 flex gap-1">
        {series.map((point, index) => (
          <span
            key={point.key}
            className="min-w-0 flex-1 truncate text-center text-[9.5px] text-muted"
            aria-hidden="true"
          >
            {index % labelEvery === 0 || index === series.length - 1 ? point.short : ''}
          </span>
        ))}
      </div>

      <table className="sr-only">
        <caption>{isMoney ? 'Sales' : metric === 'kg' ? 'Kilos' : 'Orders'} by period</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            <th scope="col">{metric}</th>
          </tr>
        </thead>
        <tbody>
          {series.map((point) => (
            <tr key={point.key}>
              <td>{point.label}</td>
              <td>{point[metric]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function buildSeries(report) {
  if (!report?.byDay?.length) return [];

  const span = daysApart(report.from, report.to) + 1;

  if (span <= 31) {
    return report.byDay.map((day) => ({
      key: day.date,
      label: formatDateOnly(day.date),
      short: formatDateOnly(day.date).replace(/ \d{4}$/, ''),
      orders: day.orders,
      kg: day.kg,
      sales: day.sales,
      collected: day.collected,
    }));
  }

  const months = new Map();
  for (const day of report.byDay) {
    const key = day.date.slice(0, 7);
    const entry = months.get(key) || { key, orders: 0, kg: 0, sales: 0, collected: 0 };
    entry.orders += day.orders;
    entry.kg += day.kg;
    entry.sales += day.sales;
    entry.collected += day.collected;
    months.set(key, entry);
  }

  return Array.from(months.values()).map((entry) => ({
    ...entry,
    label: new Intl.DateTimeFormat('en-PH', { month: 'long', year: 'numeric' }).format(
      new Date(`${entry.key}-15T12:00:00+08:00`)
    ),
    short: new Intl.DateTimeFormat('en-PH', { month: 'short' }).format(new Date(`${entry.key}-15T12:00:00+08:00`)),
  }));
}

function downloadCsv(filename, rows) {
  const escape = (value) => {
    const text = String(value ?? '');
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const csv = rows.map((row) => row.map(escape).join(',')).join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Reports — sales and unclaimed, for the owner's notebook and the wall.
 */
export function Reports() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'unclaimed' ? 'unclaimed' : 'sales';

  const today = shopDate();
  const [preset, setPreset] = useState('week');
  const [from, setFrom] = useState(() => rangeForPreset('week', today).from);
  const [to, setTo] = useState(today);
  const [compare, setCompare] = useState(true);
  const [metric, setMetric] = useState('sales');
  const [minDays, setMinDays] = useState(0);

  const setTab = (value) => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === 'sales') next.delete('tab');
        else next.set('tab', value);
        return next;
      },
      { replace: true }
    );
  };

  const applyPreset = (key) => {
    const range = rangeForPreset(key, today);
    setPreset(key);
    setFrom(range.from);
    setTo(range.to);
  };

  const fetchRange = useCallback(
    () => reportsApi.range({ from, to, compare: compare ? '1' : '' }),
    [from, to, compare]
  );
  const fetchUnclaimed = useCallback(() => reportsApi.unclaimed({ minDays }), [minDays]);

  const { data: report, loading, error } = useApi(fetchRange, { immediate: true, deps: [fetchRange] });
  const { data: unclaimed, loading: unclaimedLoading } = useApi(fetchUnclaimed, {
    immediate: true,
    deps: [fetchUnclaimed],
  });

  const series = useMemo(() => buildSeries(report), [report]);
  const services = useMemo(
    () =>
      Object.entries(report?.byService || {})
        .map(([key, value]) => ({ key, label: getServiceLabel(key), ...value }))
        .sort((a, b) => b.sales - a.sales),
    [report]
  );
  const totalServiceSales = services.reduce((sum, item) => sum + item.sales, 0) || 1;
  const collectedShare = report?.summary.sales
    ? Math.round((report.summary.collected / report.summary.sales) * 100)
    : 0;

  const rangeLabel = formatRangeLabel(from, to);

  const exportCsv = () => {
    if (tab === 'unclaimed') {
      downloadCsv(`labadako-unclaimed-${today}.csv`, [
        ['Claim no', 'Customer', 'Phone', 'Service', 'Weight (kg)', 'Total', 'Ready at', 'Days waiting'],
        ...(unclaimed || []).map((order) => [
          order.claimNo,
          order.customer?.fullName || order.customerName || '',
          order.customer?.phone || order.phone || '',
          order.service?.name || getServiceLabel(order.service?.code || order.serviceType),
          order.weightKg,
          order.total,
          formatDateOnly(order.readyAt?.slice(0, 10)),
          order.daysWaiting,
        ]),
      ]);
      return;
    }

    downloadCsv(`labadako-sales-${from}-to-${to}.csv`, [
      ['LabadaKo sales report'],
      ['Range', rangeLabel],
      [],
      ['Period', 'Orders', 'Kg', 'Sales', 'Collected'],
      ...series.map((point) => [point.label, point.orders, point.kg, point.sales, point.collected]),
      [],
      ['Summary'],
      ['Orders', report?.summary.orders ?? 0],
      ['Kilos', report?.summary.kg ?? 0],
      ['Sales', report?.summary.sales ?? 0],
      ['Collected', report?.summary.collected ?? 0],
      ['Receivable', report?.summary.receivable ?? 0],
      ['Delivery fees (included in sales)', report?.summary.deliveryFees ?? 0],
      ['Average ticket', report?.summary.avgTicket ?? 0],
      ['Orders awaiting weigh-in', report?.summary.pendingCount ?? 0],
    ]);
  };

  const handlePrint = () => window.print();

  return (
    <div className="space-y-6 animate-rise">
      <PageHeader
        eyebrow="Books"
        title="Reports"
        description="Sales for any stretch of days, and the laundry still waiting on the shelf."
        className="no-print"
        actions={
          <>
            <Button variant="secondary" onClick={exportCsv} className="no-print">
              <Download className="h-4 w-4" aria-hidden="true" />
              Export CSV
            </Button>
            <Button variant="secondary" onClick={handlePrint} className="no-print">
              <Printer className="h-4 w-4" aria-hidden="true" />
              Print
            </Button>
          </>
        }
      />

      {/* On-screen controls */}
      <section className="no-print rounded-panel border border-line bg-cloth p-3 shadow-panel sm:p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <Segmented
            options={[
              { value: 'sales', label: 'Sales' },
              { value: 'unclaimed', label: 'Unclaimed' },
            ]}
            value={tab}
            onChange={setTab}
            ariaLabel="Report type"
          />

          {tab === 'sales' ? (
            <div className="flex flex-wrap items-center gap-2">
              <Segmented
                options={RANGE_PRESETS.map((item) => ({ value: item.key, label: item.label }))}
                value={preset}
                onChange={applyPreset}
                ariaLabel="Date range preset"
                size="sm"
              />
              <div className="flex items-center gap-1.5">
                <label className="sr-only" htmlFor="report-from">
                  From date
                </label>
                <input
                  id="report-from"
                  type="date"
                  value={from}
                  max={to}
                  onChange={(event) => {
                    setPreset('custom');
                    setFrom(event.target.value);
                  }}
                  className="h-8 rounded-field border border-line bg-cloth px-2 text-[12.5px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
                <span className="text-[12px] text-muted">to</span>
                <label className="sr-only" htmlFor="report-to">
                  To date
                </label>
                <input
                  id="report-to"
                  type="date"
                  value={to}
                  min={from}
                  max={today}
                  onChange={(event) => {
                    setPreset('custom');
                    setTo(event.target.value);
                  }}
                  className="h-8 rounded-field border border-line bg-cloth px-2 text-[12.5px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <span className="text-[12.5px] text-muted">Waiting at least</span>
              <Segmented
                options={[
                  { value: 0, label: 'Any' },
                  { value: 1, label: '1 day' },
                  { value: 3, label: '3 days' },
                  { value: 7, label: '1 week' },
                ]}
                value={minDays}
                onChange={setMinDays}
                ariaLabel="Days waiting"
                size="sm"
              />
            </div>
          )}
        </div>
      </section>

      {/* Print heading */}
      <div className="print-only">
        <h1 className="font-display text-2xl">LabadaKo — {tab === 'sales' ? 'Sales report' : 'Unclaimed items'}</h1>
        <p className="mt-1 text-sm">
          {tab === 'sales' ? rangeLabel : `As of ${formatDateOnly(today)}`} · Printed {formatDateOnly(today)}
        </p>
      </div>

      {tab === 'sales' ? (
        <>
          <div className="no-print flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-display text-[18px] text-ink">{rangeLabel}</p>
              <p className="text-[12.5px] text-muted">
                {report
                  ? `${report.summary.orders} orders · ${formatWeight(report.summary.kg)} washed${
                      report.summary.pendingCount > 0
                        ? ` · ${report.summary.pendingCount} awaiting weigh-in (not in totals)`
                        : ''
                    }`
                  : 'Loading…'}
              </p>
            </div>
            <div className="no-print">
              <Switch
                checked={compare}
                onChange={setCompare}
                label="Compare to previous period"
              />
            </div>
          </div>

          {error ? (
            <div className="rounded-panel border border-danger/30 bg-danger-soft px-4 py-3 text-[13px] text-danger" role="alert">
              {error.message}
            </div>
          ) : loading && !report ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className="space-y-2 rounded-panel border border-line bg-cloth p-4">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-7 w-28" />
                </div>
              ))}
            </div>
          ) : report ? (
            <>
              <MetricBand summary={report.summary} previous={compare ? report.previous : null} />

              <div className="grid gap-4 xl:grid-cols-5">
                <section className="report-block rounded-panel border border-line bg-cloth p-5 shadow-panel xl:col-span-3" aria-labelledby="trend-heading">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 id="trend-heading" className="font-display text-[18px] text-ink">
                        {metric === 'sales' ? 'Sales' : metric === 'kg' ? 'Kilos' : 'Orders'} over time
                      </h2>
                      <p className="mt-0.5 text-[12.5px] text-muted">
                        {daysApart(from, to) + 1 > 31 ? 'Grouped by month.' : 'Each bar is one day.'}
                      </p>
                    </div>
                    <div className="no-print">
                      <Segmented options={METRICS} value={metric} onChange={setMetric} ariaLabel="Chart metric" size="sm" />
                    </div>
                  </div>
                  <TrendChart series={series} metric={metric} />
                </section>

                <section className="report-block rounded-panel border border-line bg-cloth p-5 shadow-panel xl:col-span-2" aria-labelledby="mix-heading">
                  <h2 id="mix-heading" className="font-display text-[18px] text-ink">
                    Service mix
                  </h2>
                  <p className="mt-0.5 text-[12.5px] text-muted">Where the sales came from.</p>

                  {services.length ? (
                    <ul className="mt-4 space-y-3">
                      {services.map((service) => {
                        const share = Math.round((service.sales / totalServiceSales) * 100);
                        return (
                          <li key={service.key}>
                            <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
                              <span className="truncate text-ink">{service.label}</span>
                              <span className="tnum shrink-0 text-muted">{formatPeso(service.sales)}</span>
                            </div>
                            <div className="mt-1.5 flex items-center gap-2">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-cloth-2">
                                <div className="h-full rounded-full bg-brand/70" style={{ width: `${share}%` }} />
                              </div>
                              <span className="tnum w-9 text-right text-[11px] text-muted">{share}%</span>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="mt-6 text-[13px] text-muted">No orders in this range.</p>
                  )}

                  <div className="mt-5 border-t border-line pt-4">
                    <div className="mb-3 flex items-center justify-between text-[12.5px]">
                      <span className="text-muted">Delivery fees included in sales</span>
                      <span className="tnum font-medium text-ink">{formatPeso(report.summary.deliveryFees ?? 0)}</span>
                    </div>
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="text-muted">Collected</span>
                      <span className="tnum font-medium text-ink">{formatPeso(report.summary.collected)}</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-warning-soft">
                      <div className="h-full rounded-full bg-ready" style={{ width: `${collectedShare}%` }} />
                    </div>
                    <div className="mt-1.5 flex justify-between text-[11.5px] text-muted">
                      <span>{collectedShare}% of sales collected</span>
                      <span>{formatPeso(report.summary.receivable)} to collect</span>
                    </div>
                  </div>
                </section>
              </div>

              <section className="report-block overflow-hidden rounded-panel border border-line bg-cloth shadow-panel" aria-labelledby="detail-heading">
                <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
                  <h2 id="detail-heading" className="font-display text-[18px] text-ink">
                    Period detail
                  </h2>
                  <span className="text-[12px] text-muted">
                    {daysApart(from, to) + 1 > 31 ? 'Month by month' : 'Day by day'}
                  </span>
                </div>
                <Table
                  columns={[
                    { key: 'label', header: 'Period' },
                    { key: 'orders', header: 'Orders', align: 'right', className: 'tnum' },
                    { key: 'kg', header: 'Kg', align: 'right', className: 'tnum', render: (value) => formatWeight(value) },
                    {
                      key: 'sales',
                      header: 'Sales',
                      align: 'right',
                      className: 'tnum',
                      render: (value) => formatPeso(value),
                    },
                  ]}
                  data={series.map((point) => ({ ...point, id: point.key }))}
                  keyField="id"
                  emptyMessage="Nothing sold in this range yet."
                />
              </section>
            </>
          ) : null}
        </>
      ) : (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-display text-[18px] text-ink">Ready but not picked up</p>
              <p className="text-[12.5px] text-muted">
                {unclaimed?.length
                  ? `${unclaimed.length} ${unclaimed.length === 1 ? 'order is' : 'orders are'} waiting · ${formatPeso(
                      unclaimed.reduce((sum, order) => sum + order.total, 0)
                    )} on the shelf`
                  : 'Nothing is sitting on the shelf.'}
              </p>
            </div>
            <p className="no-print text-[12px] text-muted">As of {formatDateOnly(today)}</p>
          </div>

          {unclaimedLoading && !unclaimed ? (
            <Skeleton className="h-48 w-full" />
          ) : unclaimed?.length ? (
            <section className="overflow-hidden rounded-panel border border-line bg-cloth shadow-panel">
              <Table
                columns={[
                  { key: 'claimNo', header: 'Claim no', className: 'font-mono text-[12px]' },
                  {
                    key: 'customer',
                    header: 'Customer',
                    render: (_, row) => (
                      <div>
                        <div className="font-medium text-ink">{row.customer?.fullName || row.customerName || '—'}</div>
                        {(row.customer?.phone || row.phone) && (
                          <div className="text-[11.5px] text-muted">{row.customer?.phone || row.phone}</div>
                        )}
                      </div>
                    ),
                  },
                  {
                    key: 'service',
                    header: 'Service',
                    render: (_, row) => row.service?.name || getServiceLabel(row.service?.code || row.serviceType),
                  },
                  {
                    key: 'total',
                    header: 'Total',
                    align: 'right',
                    className: 'tnum',
                    render: (value) => formatPeso(value),
                  },
                  {
                    key: 'readyAt',
                    header: 'Ready since',
                    render: (value) => (value ? formatDateOnly(value.slice(0, 10)) : '—'),
                  },
                  {
                    key: 'daysWaiting',
                    header: 'Waiting',
                    align: 'right',
                    render: (value) => (
                      <span
                        className={cn(
                          'inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-medium',
                          value >= 7 ? 'bg-danger-soft text-danger' : value >= 3 ? 'bg-warning-soft text-warning' : 'bg-ready-soft text-ready'
                        )}
                      >
                        {value === 0 ? 'Today' : `${value} ${value === 1 ? 'day' : 'days'}`}
                      </span>
                    ),
                  },
                  {
                    key: 'actions',
                    header: '',
                    nowrap: false,
                    className: 'no-print',
                    render: (_, row) => (
                      <Link
                        to={`/orders?q=${encodeURIComponent(row.claimNo)}&status=all`}
                        className="inline-flex items-center gap-1 text-[12px] font-medium text-brand hover:underline"
                      >
                        Open
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    ),
                  },
                ]}
                data={unclaimed.map((order) => ({ ...order, id: order.id }))}
                keyField="id"
                emptyMessage="No unclaimed orders."
              />
            </section>
          ) : (
            <EmptyState
              icon={SearchX}
              title="The shelf is clear"
              description="Every order that was marked ready has been picked up. Nothing to chase today."
            />
          )}
        </>
      )}

      <p className="no-print text-[11.5px] text-muted">
        Reports are built from the orders on record. Use Print for a paper copy — navigation is hidden automatically.
      </p>
    </div>
  );
}

export default Reports;
