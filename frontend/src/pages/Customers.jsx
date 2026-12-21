import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, UserPlus, X } from 'lucide-react';
import { customersApi } from '../services/api';
import { useApi } from '../hooks';
import { AddressPicker, Button, Drawer, EmptyState, Input, PageHeader, Skeleton, Table } from '../components/ui';
import { addressStateFromRecord, addressStateToPayload, validateAddressState } from '../utils/address';
import { formatPeso } from '../utils';

function CustomerDrawer({ customer, open, onClose, onSaved }) {
  const [form, setForm] = useState(() => {
    if (customer) {
      return {
        givenName: customer.givenName || '',
        middleName: customer.middleName || '',
        surname: customer.surname || '',
        phone: customer.phone || '',
        email: customer.email || '',
        addressState: addressStateFromRecord(customer),
        notes: customer.notes || '',
      };
    }
    return {
      givenName: '',
      middleName: '',
      surname: '',
      phone: '',
      email: '',
      addressState: addressStateFromRecord(null),
      notes: '',
    };
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const isEditing = Boolean(customer);

  const { mutate: saveCustomer, loading } = useApi(
    isEditing ? (data) => customersApi.update(customer.id, data) : customersApi.create,
    { immediate: false }
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.givenName) nextErrors.givenName = 'Given name is required';
    if (!form.surname) nextErrors.surname = 'Surname is required';
    const addressIssue = validateAddressState(form.addressState);
    if (addressIssue) nextErrors.address = addressIssue;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setBusy(true);
    setError(null);
    try {
      const { addressState, ...rest } = form;
      const payload = { ...rest, ...addressStateToPayload(addressState) };
      await saveCustomer(payload);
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
      title={isEditing ? 'Edit customer' : 'New customer'}
      description={isEditing ? 'Update customer details.' : 'Add a new customer for faster order intake.'}
      footer={
        <div className="flex items-center justify-end gap-2">
          {error && <p className="text-[12.5px] text-danger" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose} disabled={busy || loading}>
            Cancel
          </Button>
          <Button type="submit" form="customer-form" loading={busy || loading} disabled={busy || loading}>
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            {isEditing ? 'Save changes' : 'Create customer'}
          </Button>
        </div>
      }
    >
      <form id="customer-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Given name"
            name="givenName"
            value={form.givenName}
            onChange={(e) => setForm((p) => ({ ...p, givenName: e.target.value }))}
            error={errors.givenName}
            required
            autoFocus
          />
          <Input
            label="Middle name"
            name="middleName"
            value={form.middleName}
            onChange={(e) => setForm((p) => ({ ...p, middleName: e.target.value }))}
          />
          <Input
            label="Surname"
            name="surname"
            value={form.surname}
            onChange={(e) => setForm((p) => ({ ...p, surname: e.target.value }))}
            error={errors.surname}
            required
          />
          <Input
            label="Phone"
            name="phone"
            type="tel"
            value={form.phone}
            onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
            placeholder="0917 000 0000"
          />
          <Input
            label="Email"
            name="email"
            type="email"
            value={form.email}
            onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
            placeholder="customer@email.com"
          />
        </div>
        <AddressPicker
          label="Address"
          idPrefix="customer-address"
          value={form.addressState}
          onChange={(next) => {
            setForm((p) => ({ ...p, addressState: next }));
            if (errors.address) setErrors((p) => ({ ...p, address: null }));
          }}
          error={errors.address}
          helperText="Optional: used to prefill delivery orders."
        />
        <Input
          label="Notes"
          name="notes"
          as="textarea"
          rows={2}
          value={form.notes}
          onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
          placeholder="Preferences, allergies, etc."
        />
      </form>
    </Drawer>
  );
}

export function Customers() {
  const [searchParams, setSearchParams] = useSearchParams();
  const searchRef = useRef(null);
  const searchTimer = useRef(null);

  const q = searchParams.get('q') || '';
  const page = Number(searchParams.get('page') || 1);

  const updateParams = useCallback(
    (changes) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          Object.entries(changes).forEach(([key, value]) => {
            if (value === '' || value === null || value === undefined) next.delete(key);
            else next.set(key, String(value));
          });
          if (!('page' in changes)) next.delete('page');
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

  const fetchCustomers = useCallback(
    () => customersApi.list({ q, page, limit: 24 }),
    [q, page]
  );

  const { data, loading, refetch } = useApi(fetchCustomers, { immediate: true, deps: [fetchCustomers] });

  const customers = data?.customers || [];
  const pagination = data?.pagination;

  const [selected, setSelected] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleSaved = () => {
    setDrawerOpen(false);
    refetch();
  };

  return (
    <div className="space-y-6 animate-rise">
      <PageHeader
        eyebrow="Address book"
        title="Customers"
        description="Regulars and walk-ins. Add them once, pick them fast at the counter."
        actions={
          <Button onClick={() => { setSelected(null); setDrawerOpen(true); }}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New customer
          </Button>
        }
      />

      <section className="rounded-panel border border-line bg-cloth p-3 shadow-panel sm:p-4">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1 sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              ref={searchRef}
              type="search"
              defaultValue={q}
              onChange={handleSearchInput}
              placeholder="Search name, phone or email"
              aria-label="Search customers"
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
      ) : customers.length === 0 ? (
        <EmptyState
          icon={UserPlus}
          title={q ? 'No customers match that search' : 'No customers yet'}
          description={
            q
              ? 'Try a different search term.'
              : 'Add your first customer to speed up order intake.'
          }
          action={
            <Button onClick={() => { setSelected(null); setDrawerOpen(true); }}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New customer
            </Button>
          }
        />
      ) : (
        <Table
          columns={[
            { key: 'fullName', header: 'Customer', render: (_, row) => (
              <div className="font-medium text-ink">{row.fullName}</div>
            )},
            { key: 'phone', header: 'Phone', className: 'hidden sm:table-cell' },
            { key: 'email', header: 'Email', className: 'hidden md:table-cell' },
            { key: 'stats', header: 'Stats', render: (_, row) => (
              <div className="flex items-center gap-4 text-[12.5px] text-muted">
                {row.stats?.orderCount > 0 && (
                  <>
                    <span>{row.stats.orderCount} order{row.stats.orderCount > 1 ? 's' : ''}</span>
                    <span>·</span>
                    <span className="tnum">{formatPeso(row.stats.totalSpent)} spent</span>
                    <span>·</span>
                    <span className="tnum text-ready">{formatPeso(row.stats.totalPaid)} paid</span>
                    {row.stats.balance > 0 && (
                      <>
                        <span>·</span>
                        <span className="tnum text-ticket">{formatPeso(row.stats.balance)} due</span>
                      </>
                    )}
                  </>
                ) || (
                  <span>No orders yet</span>
                )}
              </div>
            )},
            { key: 'actions', header: '', align: 'right', className: 'no-print', render: (_, row) => (
              <Button variant="ghost" size="sm" onClick={() => { setSelected(row); setDrawerOpen(true); }}>
                Edit
              </Button>
            )},
          ]}
          data={customers.map(c => ({ ...c, id: c.id }))}
          keyField="id"
          emptyMessage="No customers found."
        />
      )}

      {pagination && pagination.totalPages > 1 && (
        <nav
          className="flex flex-col items-center justify-between gap-3 border-t border-line pt-4 sm:flex-row"
          aria-label="Customer pages"
        >
          <p className="text-[12.5px] text-muted">
            Showing {(pagination.page - 1) * pagination.limit + 1}–
            {Math.min(pagination.page * pagination.limit, pagination.totalItems)} of {pagination.totalItems}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page <= 1}
              onClick={() => updateParams({ page: pagination.page - 1 })}
            >
              Previous
            </Button>
            <span className="tnum px-2 text-[12.5px] text-muted">
              {pagination.page} / {pagination.totalPages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => updateParams({ page: pagination.page + 1 })}
            >
              Next
            </Button>
          </div>
        </nav>
      )}

      <CustomerDrawer
        key={selected?.id ?? 'new'}
        customer={selected}
        open={drawerOpen}
        onClose={() => { setDrawerOpen(false); setSelected(null); }}
        onSaved={handleSaved}
      />
    </div>
  );
}

export default Customers;