import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, Search, Filter, Truck, Package, CheckCircle,
  AlertCircle, Clock, CreditCard, Printer, X, ChevronRight
} from 'lucide-react';
import { api, ordersApi, catalogApi } from '../services/api';
import { useApi, useMutation, useDebounce } from '../hooks';
import {
  Button, Input, Select, Badge, Card, Table, Modal, KPICard, StatusBadge
} from '../components/ui';
import { formatPeso, formatDate, getServiceLabel, getStatusLabel, getAddonLabel, cn } from '../utils';

/**
 * Dashboard Page - Staff Orders Management
 */
export function Dashboard() {
  const navigate = useNavigate();

  // State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [modalOrder, setModalOrder] = useState(null);
  const [formData, setFormData] = useState({
    customerName: '',
    phone: '',
    serviceType: 'wash_dry_fold',
    weightKg: '',
    rush: false,
    addons: [],
    paid: false,
    notes: '',
  });
  const [formErrors, setFormErrors] = useState({});
  const [quote, setQuote] = useState(null);
  const [services, setServices] = useState({});
  const [addons, setAddons] = useState({});
  const [pricingRules, setPricingRules] = useState({});

  // Debounced search
  const debouncedSearch = useDebounce(searchQuery, 300);

  // Stable fetch functions for useApi
  const fetchOrders = useCallback(
    () => ordersApi.list({ q: debouncedSearch, status: statusFilter }),
    [debouncedSearch, statusFilter]
  );
  const fetchStats = useCallback(
    () => ordersApi.getStats(),
    []
  );

  // Fetch services on mount
  useEffect(() => {
    catalogApi.getServices().then(data => {
      setServices(data.services || {});
      setAddons(data.addons || {});
      setPricingRules({
        minKg: data.minKg,
        rushSurcharge: data.rushSurcharge,
      });
    }).catch(console.error);
  }, []);

  // Fetch orders
  const { data: ordersResponse, loading: ordersLoading, refetch: refetchOrders } = useApi(
    fetchOrders,
    { immediate: true, deps: [debouncedSearch, statusFilter] }
  );

  // Fetch stats
  const { data: stats, refetch: refetchStats } = useApi(
    fetchStats,
    { immediate: true }
  );

  // Create order mutation
  const { mutate: createOrder, loading: creating } = useMutation(
    ordersApi.create,
    {
      onSuccess: (newOrder) => {
        setShowModal(false);
        setFormData({
          customerName: '',
          phone: '',
          serviceType: 'wash_dry_fold',
          weightKg: '',
          rush: false,
          addons: [],
          paid: false,
          notes: '',
        });
        setFormErrors({});
        setQuote(null);
        refetchOrders();
        refetchStats();
        setModalOrder(newOrder);
        setShowModal(true);
      },
    }
  );

  // Update quote when form changes
  useEffect(() => {
    if (formData.weightKg && formData.serviceType) {
      catalogApi.getQuote({
        weightKg: Number(formData.weightKg),
        serviceType: formData.serviceType,
        rush: formData.rush,
        addons: formData.addons,
      }).then(setQuote).catch(() => setQuote(null));
    } else {
      setQuote(null);
    }
  }, [formData.weightKg, formData.serviceType, formData.rush, formData.addons.join(',')]);

  // Handle form input
  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
    // Clear error on change
    if (formErrors[name]) {
      setFormErrors(prev => ({ ...prev, [name]: null }));
    }
  };

  // Handle addon checkbox
  const handleAddonChange = (addonKey, checked) => {
    setFormData(prev => ({
      ...prev,
      addons: checked
        ? [...prev.addons, addonKey]
        : prev.addons.filter(a => a !== addonKey),
    }));
  };

  // Validate form
  const validateForm = () => {
    const errors = {};
    if (!formData.customerName.trim()) {
      errors.customerName = 'Customer name is required';
    }
    if (!formData.serviceType) {
      errors.serviceType = 'Service type is required';
    }
    if (!formData.weightKg || Number(formData.weightKg) <= 0) {
      errors.weightKg = 'Weight must be a positive number';
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Handle form submit
  const handleSubmit = (e) => {
    e.preventDefault();
    if (validateForm()) {
      createOrder({
        customerName: formData.customerName.trim(),
        phone: formData.phone,
        serviceType: formData.serviceType,
        weightKg: Number(formData.weightKg),
        rush: formData.rush,
        addons: formData.addons,
        paid: formData.paid,
        notes: formData.notes,
      });
    }
  };

  // Advance status
  const handleAdvance = async (order) => {
    const nextStatus = getNextStatus(order.status);
    if (!nextStatus) return;

    try {
      await ordersApi.updateStatus(order.id, nextStatus);
      refetchOrders();
      refetchStats();
    } catch (error) {
      alert(error.message);
    }
  };

  // Mark paid
  const handlePay = async (order) => {
    try {
      await ordersApi.markPaid(order.id);
      refetchOrders();
      refetchStats();
    } catch (error) {
      alert(error.message);
    }
  };

  // Print claim stub
  const handlePrint = () => {
    window.print();
  };

  // Table columns
  const columns = [
    { key: 'claimNo', header: 'Claim #', className: 'font-mono text-xs' },
    {
      key: 'customerName',
      header: 'Customer',
      render: (_, row) => (
        <div>
          <div className="font-medium">{row.customerName}</div>
          {row.phone && <div className="text-xs text-slate-500 dark:text-slate-400">{row.phone}</div>}
        </div>
      ),
    },
    {
      key: 'serviceType',
      header: 'Service',
      render: (_, row) => (
        <div>
          <span>{getServiceLabel(row.serviceType)}</span>
          {row.rush && <Badge variant="danger" className="ml-2">RUSH</Badge>}
        </div>
      ),
    },
    { key: 'weightKg', header: 'Kg', align: 'right', className: 'tabular-nums' },
    { key: 'total', header: 'Total', align: 'right', render: (v) => formatPeso(v) },
    {
      key: 'paid',
      header: 'Paid',
      render: (v, row) => v ? (
        <Badge variant="success">Paid</Badge>
      ) : (
        <Button variant="ghost" size="sm" onClick={() => handlePay(row)}>Mark Paid</Button>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (_, row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      header: '',
      render: (_, row) => {
        const next = getNextStatus(row.status);
        if (!next) return null;
        return (
          <Button
            variant="primary"
            size="sm"
            onClick={() => handleAdvance(row)}
            className="whitespace-nowrap"
          >
            <ChevronRight className="w-3 h-3" />
            {getStatusLabel(next)}
          </Button>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KPICard label="Total Orders" value={stats?.totalOrders || 0} icon={<Package className="w-6 h-6" />} />
        <KPICard label="Pending" value={stats?.pendingOrders || 0} icon={<Clock className="w-6 h-6" />} />
        <KPICard label="Completed" value={stats?.completedOrders || 0} icon={<CheckCircle className="w-6 h-6" />} />
        <KPICard label="Revenue" value={formatPeso(stats?.totalRevenue || 0)} icon={<CreditCard className="w-6 h-6" />} />
      </div>

      {/* Main Content Grid */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* New Order Form */}
        <div className="lg:col-span-1">
          <Card header="New Order">
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                label="Customer Name"
                name="customerName"
                value={formData.customerName}
                onChange={handleInputChange}
                error={formErrors.customerName}
                required
                placeholder="Juan Dela Cruz"
              />
              <Input
                label="Phone"
                name="phone"
                type="tel"
                value={formData.phone}
                onChange={handleInputChange}
                placeholder="09xxxxxxxxx"
              />
              <div className="grid grid-cols-2 gap-3">
                <Select
                  label="Service"
                  name="serviceType"
                  value={formData.serviceType}
                  onChange={handleInputChange}
                  error={formErrors.serviceType}
                  required
                  options={Object.entries(services).map(([k, v]) => ({
                    value: k,
                    label: `${v.label} – ${formatPeso(v.perKg)}/kg`,
                  }))}
                />
                <Input
                  label="Weight (kg)"
                  name="weightKg"
                  type="number"
                  step="0.1"
                  min={0.1}
                  value={formData.weightKg}
                  onChange={handleInputChange}
                  error={formErrors.weightKg}
                  required
                  placeholder="3.0"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Add-ons
                </label>
                <div className="space-y-1 text-sm">
                  {Object.entries(addons).map(([key, price]) => (
                    <label key={key} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.addons.includes(key)}
                        onChange={(e) => handleAddonChange(key, e.target.checked)}
                        className="w-4 h-4 text-sky-600 border-slate-300 rounded focus:ring-sky-500"
                      />
                      <span>{getAddonLabel(key)}</span>
                      <span className="text-sky-600 font-medium ml-auto">+{formatPeso(price)}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    name="rush"
                    checked={formData.rush}
                    onChange={handleInputChange}
                    className="w-4 h-4 text-sky-600 border-slate-300 rounded focus:ring-sky-500"
                  />
                  Rush / Same-day (+{pricingRules.rushSurcharge ? (pricingRules.rushSurcharge * 100) : 25}%)
                </label>
              </div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    name="paid"
                    checked={formData.paid}
                    onChange={handleInputChange}
                    className="w-4 h-4 text-sky-600 border-slate-300 rounded focus:ring-sky-500"
                  />
                  Paid upfront
                </label>
              </div>

              <Input
                label="Notes"
                name="notes"
                value={formData.notes}
                onChange={handleInputChange}
                placeholder="Special instructions..."
                as="textarea"
                rows={2}
              />

              {/* Quote Display */}
              <div className="bg-sky-50 dark:bg-sky-900/20 rounded-lg p-3 text-sm space-y-1">
                {quote ? (
                  <>
                    <div className="flex justify-between">
                      <span>{quote.billableKg} kg × {formatPeso(quote.ratePerKg)}</span>
                      <span>{formatPeso(quote.base)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Add-ons</span>
                      <span>{formatPeso(quote.addonTotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Rush fee</span>
                      <span>{formatPeso(quote.rushFee)}</span>
                    </div>
                    <div className="flex justify-between font-bold border-t border-sky-200 dark:border-sky-800 pt-1">
                      <span>Total</span>
                      <span>{formatPeso(quote.total)}</span>
                    </div>
                  </>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">Enter weight to see price</span>
                )}
              </div>

              {formErrors.general && (
                <p className="text-red-600 text-sm" role="alert">{formErrors.general}</p>
              )}

              <Button type="submit" fullWidth loading={creating}>
                <Plus className="w-4 h-4" />
                Save & Print Claim Stub
              </Button>
            </form>
          </Card>
        </div>

        {/* Orders List */}
        <div className="lg:col-span-2">
          <Card>
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <h3 className="text-lg font-bold mr-auto">Orders</h3>
              <Input
                placeholder="Search claim #, name, phone"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-64"
                icon={<Search className="w-4 h-4" />}
              />
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                options={[
                  { value: '', label: 'All Statuses' },
                  { value: 'received', label: 'Received' },
                  { value: 'washing', label: 'Washing' },
                  { value: 'ready', label: 'Ready' },
                  { value: 'claimed', label: 'Claimed' },
                ]}
                className="w-40"
              />
            </div>

            <Table
              columns={columns}
              data={ordersResponse?.orders || []}
              keyField="id"
              emptyMessage="No orders yet. Create your first order!"
            />

            {/* Pagination */}
            {ordersResponse?.pagination && ordersResponse.pagination.totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between">
                <p className="text-sm text-slate-500">
                  Page {ordersResponse.pagination.page} of {ordersResponse.pagination.totalPages}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={ordersResponse.pagination.page === 1}
                    onClick={() => {}}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={ordersResponse.pagination.page === ordersResponse.pagination.totalPages}
                    onClick={() => {}}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Claim Stub Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => { setShowModal(false); setModalOrder(null); }}
        title="Claim Stub"
        size="sm"
      >
        {modalOrder && (
          <div className="text-center border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl p-6">
            <div className="font-bold text-lg">🧺 LabadaKo</div>
            <div className="text-xs text-slate-500 mb-3">CLAIM STUB – Keep this</div>
            <div className="font-mono text-2xl font-bold tracking-wider mb-3">{modalOrder.claimNo}</div>
            <div className="text-sm text-left space-y-1">
              <div>Customer: <b>{modalOrder.customerName}</b></div>
              <div>Service: {getServiceLabel(modalOrder.serviceType)}{modalOrder.rush ? ' (RUSH)' : ''}</div>
              <div>Weight: {modalOrder.weightKg} kg</div>
              <div>Total: <b>{formatPeso(modalOrder.total)}</b> {modalOrder.paid ? '(PAID)' : '(Pay on pickup)'}</div>
              <div>Date: {formatDate(modalOrder.createdAt)}</div>
            </div>
            <div className="text-xs text-slate-500 mt-3">
              Track at: <b>{window.location.origin}/track</b>
            </div>
            <div className="flex gap-2 mt-4">
              <Button onClick={handlePrint} fullWidth>
                <Printer className="w-4 h-4" />
                Print
              </Button>
              <Button variant="secondary" onClick={() => setShowModal(false)} fullWidth>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/**
 * Get next status in workflow
 */
function getNextStatus(current) {
  const workflow = ['received', 'washing', 'ready', 'claimed'];
  const idx = workflow.indexOf(current);
  return idx >= 0 && idx < workflow.length - 1 ? workflow[idx + 1] : null;
}

export default Dashboard;