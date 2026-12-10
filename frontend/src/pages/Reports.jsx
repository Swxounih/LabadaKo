import { useState, useEffect } from 'react';
import { Printer, AlertTriangle, Calendar, Clock } from 'lucide-react';
import { reportsApi } from '../services/api';
import { useApi } from '../hooks';
import Card from '../components/ui/Card';
import { Table, Badge, KPICard, Input, Select } from '../components/ui';
import { formatPeso, formatDate, formatShortDate, getServiceLabel, cn } from '../utils';

/**
 * Reports Page - Daily Sales and Unclaimed Items
 */
export function Reports() {
  const [selectedDate, setSelectedDate] = useState(() => {
    // Default to today in Manila time
    const now = new Date();
    const manilaOffset = 8 * 60; // UTC+8 in minutes
    const local = new Date(now.getTime() + manilaOffset * 60 * 1000);
    return local.toISOString().slice(0, 10);
  });

  const [minDays, setMinDays] = useState(0);
  const [services, setServices] = useState({});

  // Fetch services for labels
  useEffect(() => {
    fetch('/api/services')
      .then(r => r.json())
      .then(data => setServices(data.services || {}))
      .catch(console.error);
  }, []);

  // Fetch daily sales report
  const { data: dailyReport, loading: dailyLoading } = useApi(
    () => reportsApi.daily({ date: selectedDate }),
    { immediate: true, deps: [selectedDate] }
  );

  // Fetch unclaimed report
  const { data: unclaimedReport, loading: unclaimedLoading } = useApi(
    () => reportsApi.unclaimed({ minDays }),
    { immediate: true, deps: [minDays] }
  );

  const handlePrint = () => window.print();

  return (
    <div className="space-y-6">
      {/* Daily Sales Report */}
      <Card header={
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="text-lg font-bold mr-auto">Daily Sales Report</h3>
          <Input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-40"
          />
          <Button variant="outline" size="sm" onClick={handlePrint}>
            <Printer className="w-4 h-4 mr-1" />
            Print
          </Button>
        </div>
      }>
        {/* KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5">
          <KPICard label="Orders" value={dailyReport?.orderCount || 0} icon={<Calendar className="w-5 h-5" />} />
          <KPICard label="Total Kg" value={dailyReport?.totalKg || 0} icon={<Clock className="w-5 h-5" />} />
          <KPICard label="Total Sales" value={formatPeso(dailyReport?.totalSales || 0)} icon={<Clock className="w-5 h-5" />} />
          <KPICard label="Collected" value={formatPeso(dailyReport?.collected || 0)} icon={<Clock className="w-5 h-5" />} />
          <KPICard label="Receivable" value={formatPeso(dailyReport?.receivable || 0)} icon={<Clock className="w-5 h-5" />} />
        </div>

        {/* By Service */}
        <h4 className="font-semibold mb-2">By Service</h4>
        <Table
          columns={[
            { key: 'service', header: 'Service' },
            { key: 'count', header: 'Orders', align: 'right' },
            { key: 'sales', header: 'Sales', align: 'right', render: (v) => formatPeso(v) },
          ]}
          data={Object.entries(dailyReport?.byService || {}).map(([key, svc]) => ({
            service: getServiceLabel(key),
            count: svc.count,
            sales: svc.sales,
          }))}
          emptyMessage="No sales on this date."
        />

        {/* Orders that day */}
        <h4 className="font-semibold mt-5 mb-2">Orders for {formatShortDate(selectedDate)}</h4>
        <Table
          columns={[
            { key: 'claimNo', header: 'Claim #', className: 'font-mono text-xs' },
            { key: 'customerName', header: 'Customer' },
            { key: 'weightKg', header: 'Kg', align: 'right' },
            { key: 'total', header: 'Total', align: 'right', render: (v) => formatPeso(v) },
            { key: 'paid', header: 'Paid', render: (v) => v ? <Badge variant="success">✓</Badge> : <span className="text-slate-400">—</span> },
            { key: 'status', header: 'Status', render: (v) => <Badge variant="default">{v}</Badge> },
          ]}
          data={dailyReport?.orders || []}
          keyField="id"
          emptyMessage="No orders on this date."
        />
      </Card>

      {/* Unclaimed Items */}
      <Card header="Unclaimed Items (Ready, Not Picked Up)">
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <label className="text-sm flex items-center gap-2">
            Waiting at least
            <Select
              value={String(minDays)}
              onChange={(e) => setMinDays(Number(e.target.value))}
              options={[
                { value: '0', label: '0 days' },
                { value: '1', label: '1 day' },
                { value: '3', label: '3 days' },
                { value: '7', label: '7 days' },
                { value: '30', label: '30 days' },
              ]}
              className="w-28"
            />
          </label>
        </div>

        <Table
          columns={[
            { key: 'claimNo', header: 'Claim #', className: 'font-mono text-xs' },
            { key: 'customerName', header: 'Customer' },
            { key: 'phone', header: 'Phone' },
            { key: 'readyAt', header: 'Ready Since', render: (v) => formatDate(v) },
            { key: 'daysWaiting', header: 'Days Waiting', align: 'right', className: 'font-semibold' },
            {
              key: 'balance',
              header: 'Balance',
              align: 'right',
              render: (_, row) => row.paid ? 'Paid' : formatPeso(row.total),
            },
          ]}
          data={unclaimedReport || []}
          keyField="id"
          emptyMessage="No unclaimed items. 🎉"
          className="max-h-96"
        />
      </Card>
    </div>
  );
}

export default Reports;