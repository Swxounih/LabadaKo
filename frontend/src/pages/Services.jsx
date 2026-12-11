import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, X, Tag, RotateCcw } from 'lucide-react';
import { servicesApi, addonsApi } from '../services/api';
import { useApi } from '../hooks';
import { Button, Drawer, EmptyState, Input, PageHeader, Select, Skeleton, Switch, Table, Tabs } from '../components/ui';
import { cn, formatPeso } from '../utils';

function ServiceDrawer({ service, open, onClose, onSaved }) {
  const [form, setForm] = useState(() => {
    if (service) {
      return {
        code: service.code || '',
        name: service.name || '',
        description: service.description || '',
        pricePerKg: service.pricePerKg || '',
        minKg: service.minKg || '3',
        active: service.active !== false,
        sortOrder: service.sortOrder || '0',
      };
    }
    return {
      code: '',
      name: '',
      description: '',
      pricePerKg: '',
      minKg: '3',
      active: true,
      sortOrder: '0',
    };
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const isEditing = Boolean(service);

  const { mutate: saveService, loading } = useApi(
    isEditing ? (data) => servicesApi.update(service.id, data) : servicesApi.create,
    { immediate: false }
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.code.trim()) nextErrors.code = 'Service code is required';
    if (!form.name.trim()) nextErrors.name = 'Service name is required';
    if (!form.pricePerKg || Number(form.pricePerKg) < 0) nextErrors.pricePerKg = 'Valid price per kg is required';
    if (!form.minKg || Number(form.minKg) < 0) nextErrors.minKg = 'Valid minimum kg is required';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const payload = {
      code: form.code.trim().toUpperCase(),
      name: form.name.trim(),
      description: form.description.trim(),
      pricePerKg: Number(form.pricePerKg),
      minKg: Number(form.minKg),
      active: form.active,
      sortOrder: Number(form.sortOrder),
    };

    setBusy(true);
    setError(null);
    try {
      await saveService(payload);
      onSaved?.();
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit service' : 'New service'}
      description={isEditing ? 'Update service details and pricing.' : 'Add a new wash or dry-clean service.'}
      footer={
        <div className="flex items-center justify-end gap-2">
          {error && <p className="text-[12.5px] text-danger" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose} disabled={busy || loading}>
            Cancel
          </Button>
          <Button type="submit" form="service-form" loading={busy || loading} disabled={busy || loading}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {isEditing ? 'Save changes' : 'Create service'}
          </Button>
        </div>
      }
    >
      <form id="service-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Code"
            name="code"
            value={form.code}
            onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
            error={errors.code}
            required
            maxLength={16}
            placeholder="e.g., WASH, DRYCLEAN"
            autoFocus
          />
          <Input
            label="Name"
            name="name"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            error={errors.name}
            required
            placeholder="e.g., Wash & Fold"
          />
        </div>
        <Input
          label="Description"
          name="description"
          as="textarea"
          rows={2}
          value={form.description}
          onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
          placeholder="Optional: details for staff or customers"
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Price per kg"
            name="pricePerKg"
            type="number"
            step="0.01"
            min="0"
            value={form.pricePerKg}
            onChange={(e) => setForm((p) => ({ ...p, pricePerKg: e.target.value }))}
            error={errors.pricePerKg}
            required
            placeholder="0.00"
          />
          <Input
            label="Minimum kg"
            name="minKg"
            type="number"
            step="0.1"
            min="0"
            value={form.minKg}
            onChange={(e) => setForm((p) => ({ ...p, minKg: e.target.value }))}
            error={errors.minKg}
            required
            placeholder="3"
          />
          <Input
            label="Sort order"
            name="sortOrder"
            type="number"
            min="0"
            value={form.sortOrder}
            onChange={(e) => setForm((p) => ({ ...p, sortOrder: e.target.value }))}
            placeholder="0"
          />
        </div>
        <div className="flex items-center gap-3">
          <Switch
            name="active"
            checked={form.active}
            onChange={(checked) => setForm((p) => ({ ...p, active: checked }))}
            label="Active service"
          />
        </div>
      </form>
    </Drawer>
  );
}

function AddonDrawer({ addon, open, onClose, onSaved }) {
  const [form, setForm] = useState({
    code: '',
    name: '',
    description: '',
    price: '',
    type: 'flat',
    active: true,
    sortOrder: '0',
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const isEditing = Boolean(addon);

  const { mutate: saveAddon, loading } = useApi(
    isEditing ? (data) => addonsApi.update(addon.id, data) : addonsApi.create,
    { immediate: false }
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.code.trim()) nextErrors.code = 'Add-on code is required';
    if (!form.name.trim()) nextErrors.name = 'Add-on name is required';
    if (!form.price || Number(form.price) < 0) nextErrors.price = 'Valid price is required';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const payload = {
      code: form.code.trim().toUpperCase(),
      name: form.name.trim(),
      description: form.description.trim(),
      price: Number(form.price),
      type: form.type,
      active: form.active,
      sortOrder: Number(form.sortOrder),
    };

    setBusy(true);
    setError(null);
    try {
      await saveAddon(payload);
      onSaved?.();
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit add-on' : 'New add-on'}
      description={isEditing ? 'Update add-on details.' : 'Add an extra charge like stain removal or express service.'}
      footer={
        <div className="flex items-center justify-end gap-2">
          {error && <p className="text-[12.5px] text-danger" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose} disabled={busy || loading}>
            Cancel
          </Button>
          <Button type="submit" form="addon-form" loading={busy || loading} disabled={busy || loading}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {isEditing ? 'Save changes' : 'Create add-on'}
          </Button>
        </div>
      }
    >
      <form id="addon-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Code"
            name="code"
            value={form.code}
            onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
            error={errors.code}
            required
            maxLength={16}
            placeholder="e.g., EXPRESS, STAIN"
            autoFocus
          />
          <Input
            label="Name"
            name="name"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            error={errors.name}
            required
            placeholder="e.g., Express Service"
          />
        </div>
        <Input
          label="Description"
          name="description"
          as="textarea"
          rows={2}
          value={form.description}
          onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
          placeholder="Optional: details for staff or customers"
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Price"
            name="price"
            type="number"
            step="0.01"
            min="0"
            value={form.price}
            onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))}
            error={errors.price}
            required
            placeholder="0.00"
          />
          <Select
            label="Type"
            name="type"
            value={form.type}
            onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
            options={[
              { value: 'flat', label: 'Flat amount' },
              { value: 'percent', label: 'Percentage' },
            ]}
          />
          <Input
            label="Sort order"
            name="sortOrder"
            type="number"
            min="0"
            value={form.sortOrder}
            onChange={(e) => setForm((p) => ({ ...p, sortOrder: e.target.value }))}
            placeholder="0"
          />
        </div>
        <div className="flex items-center gap-3">
          <Switch
            name="active"
            checked={form.active}
            onChange={(checked) => setForm((p) => ({ ...p, active: checked }))}
            label="Active add-on"
          />
        </div>
      </form>
    </Drawer>
  );
}

export function Services() {
  const [searchParams, setSearchParams] = useSearchParams();
  const searchRef = useRef(null);
  const searchTimer = useRef(null);

  const q = searchParams.get('q') || '';
  const type = searchParams.get('type') || 'services';

  const updateParams = useCallback(
    (changes) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          Object.entries(changes).forEach(([key, value]) => {
            if (value === '' || value === null || value === undefined) next.delete(key);
            else next.set(key, String(value));
          });
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const handleSearchInput = (event) => {
    const value = event.target.value;
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      updateParams({ q: value.trim() || '' }, { replace: true });
    }, 320);
  };

  useEffect(() => {
    if (searchRef.current && searchRef.current.value !== q) {
      searchRef.current.value = q;
    }
  }, [q]);

  useEffect(() => () => clearTimeout(searchTimer.current), []);

  const fetchServices = useCallback(
    () => servicesApi.list({ activeOnly: 'false' }),
    []
  );
  const fetchAddons = useCallback(
    () => addonsApi.list({ activeOnly: 'false' }),
    []
  );

  const isServicesTab = type === 'services';

  const { data, loading, refetch } = useApi(
    isServicesTab ? fetchServices : fetchAddons,
    { immediate: true, deps: [isServicesTab ? fetchServices : fetchAddons] }
  );

  const items = data || [];

  const [selectedService, setSelectedService] = useState(null);
  const [selectedAddon, setSelectedAddon] = useState(null);
  const [serviceDrawerOpen, setServiceDrawerOpen] = useState(false);
  const [addonDrawerOpen, setAddonDrawerOpen] = useState(false);

  const handleSaved = () => {
    setServiceDrawerOpen(false);
    setAddonDrawerOpen(false);
    refetch();
  };

  // Client-side search filter
  const filteredItems = items.filter(item => {
    if (!q) return true;
    const search = q.toLowerCase();
    return (
      item.name?.toLowerCase().includes(search) ||
      item.code?.toLowerCase().includes(search) ||
      item.description?.toLowerCase().includes(search)
    );
  });

  return (
    <div className="space-y-6 animate-rise">
      <PageHeader
        eyebrow="Catalog"
        title="Services & Add-ons"
        description="Define what you sell and the extras customers can choose."
        actions={
          <Button
            onClick={() => {
              if (isServicesTab) {
                setSelectedService(null);
                setServiceDrawerOpen(true);
              } else {
                setSelectedAddon(null);
                setAddonDrawerOpen(true);
              }
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {isServicesTab ? 'New service' : 'New add-on'}
          </Button>
        }
      />

      <section className="rounded-panel border border-line bg-cloth p-3 shadow-panel sm:p-4">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <Tabs
            value={type}
            onChange={(value) => updateParams({ type: value, q: '' })}
            tabs={[
              { value: 'services', label: 'Services' },
              { value: 'addons', label: 'Add-ons' },
            ]}
          />
        </div>
        <div className="relative min-w-0 sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            ref={searchRef}
            type="search"
            defaultValue={q}
            onChange={handleSearchInput}
            placeholder={isServicesTab ? 'Search service name or code' : 'Search add-on name or code'}
            aria-label="Search catalog"
            className="h-9 w-full rounded-field border border-line bg-cloth pl-9 pr-9 text-[13.5px] text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
          {q && (
            <button
              type="button"
              onClick={() => {
                if (searchRef.current) searchRef.current.value = '';
                updateParams({ q: '' });
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted hover:text-ink"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </section>

      {loading && !data ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="space-y-3 rounded-panel border border-line bg-cloth p-4">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={Tag}
          title={q ? 'No matches for that search' : isServicesTab ? 'No services yet' : 'No add-ons yet'}
          description={
            q
              ? 'Try a different search term.'
              : isServicesTab
              ? 'Add your first service to start taking orders.'
              : 'Add-ons let you upsell extras like express or stain removal.'
          }
          action={
            <Button
              onClick={() => {
                if (isServicesTab) {
                  setSelectedService(null);
                  setServiceDrawerOpen(true);
                } else {
                  setSelectedAddon(null);
                  setAddonDrawerOpen(true);
                }
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {isServicesTab ? 'New service' : 'New add-on'}
            </Button>
          }
        />
      ) : (
        <Table
          columns={
            isServicesTab
              ? [
                  { key: 'code', header: 'Code', className: 'hidden sm:table-cell', render: (_, row) => (
                    <span className="font-mono text-[12.5px] text-muted">{row.code}</span>
                  )},
                  { key: 'name', header: 'Service', render: (_, row) => (
                    <div>
                      <div className="font-medium text-ink">{row.name}</div>
                      {row.description && <div className="text-[12.5px] text-muted">{row.description}</div>}
                    </div>
                  )},
                  { key: 'pricePerKg', header: 'Price/kg', className: 'hidden sm:table-cell', render: (_, row) => (
                    <span className="tnum font-medium text-ink">{formatPeso(row.pricePerKg)}</span>
                  )},
                  { key: 'minKg', header: 'Min kg', className: 'hidden md:table-cell', render: (_, row) => (
                    <span className="tnum text-[13.5px] text-muted">{Number(row.minKg).toFixed(1)} kg</span>
                  )},
                  { key: 'active', header: 'Status', className: 'hidden sm:table-cell', render: (_, row) => (
                    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium', row.active ? 'bg-ready/10 text-ready' : 'bg-muted/10 text-muted')}>
                      {row.active ? 'Active' : 'Inactive'}
                    </span>
                  )},
                  { key: 'actions', header: '', align: 'right', className: 'no-print', render: (_, row) => (
                    <Button variant="ghost" size="sm" onClick={() => { setSelectedService(row); setServiceDrawerOpen(true); }}>
                      Edit
                    </Button>
                  )},
                ]
              : [
                  { key: 'code', header: 'Code', render: (_, row) => (
                    <div className="font-mono font-medium text-ink">{row.code}</div>
                  )},
                  { key: 'name', header: 'Add-on', render: (_, row) => (
                    <div className="font-medium text-ink">{row.name}</div>
                  )},
                  { key: 'price', header: 'Price', className: 'hidden sm:table-cell', render: (_, row) => (
                    <span className="tnum font-medium text-ink">{formatPeso(row.price)}</span>
                  )},
                  { key: 'type', header: 'Type', className: 'hidden md:table-cell', render: (_, row) => (
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-medium text-brand capitalize">
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      {row.type}
                    </span>
                  )},
                  { key: 'active', header: 'Status', className: 'hidden sm:table-cell', render: (_, row) => (
                    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium', row.active ? 'bg-ready/10 text-ready' : 'bg-muted/10 text-muted')}>
                      {row.active ? 'Active' : 'Inactive'}
                    </span>
                  )},
                  { key: 'actions', header: '', align: 'right', className: 'no-print', render: (_, row) => (
                    <Button variant="ghost" size="sm" onClick={() => { setSelectedAddon(row); setAddonDrawerOpen(true); }}>
                      Edit
                    </Button>
                  )},
                ]
          }
          data={filteredItems.map(i => ({ ...i, id: i.id }))}
          keyField="id"
          emptyMessage="No items found."
        />
      )}

      <ServiceDrawer
        key={selectedService?.id ?? 'new'}
        service={selectedService}
        open={serviceDrawerOpen}
        onClose={() => { setServiceDrawerOpen(false); setSelectedService(null); }}
        onSaved={handleSaved}
      />
      <AddonDrawer
        key={selectedAddon?.id ?? 'new'}
        addon={selectedAddon}
        open={addonDrawerOpen}
        onClose={() => { setAddonDrawerOpen(false); setSelectedAddon(null); }}
        onSaved={handleSaved}
      />
    </div>
  );
}

export default Services;