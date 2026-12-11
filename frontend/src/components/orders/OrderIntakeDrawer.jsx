import { useEffect, useMemo, useState } from 'react';
import { Check, CircleAlert, Plus } from 'lucide-react';
import { catalogApi, ordersApi } from '../../services/api';
import { useMutation } from '../../hooks';
import { useAuth } from '../../hooks/useAuth';
import { Button, Drawer, Input, Select, Switch } from '../ui';
import { cn, formatPeso } from '../../utils';

const EMPTY_FORM = {
  // Customer: either customerId (registered) or walk-in names
  customerId: null,
  walkinGivenName: '',
  walkinMiddleName: '',
  walkinSurname: '',
  walkinPhone: '',
  // Service & order
  serviceId: null,
  weightKg: '',
  rush: false,
  addonIds: [],
  paid: false,
  notes: '',
};

export function OrderIntakeDrawer({ open, onClose, onCreated }) {
  const { user } = useAuth();
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [catalog, setCatalog] = useState(null);
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState(null);

  const { mutate: createOrder, loading: creating, error: createError } = useMutation(ordersApi.create, {
    onSuccess: (order) => {
      setForm(EMPTY_FORM);
      setErrors({});
      setQuote(null);
      onCreated?.(order);
      onClose?.();
    },
  });

  useEffect(() => {
    if (!open || catalog) return;
    let cancelled = false;
    catalogApi
      .getServices()
      .then((data) => {
        if (!cancelled) setCatalog(data);
      })
      .catch(() => {
        if (!cancelled) setCatalog(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, catalog]);

  const weight = Number(form.weightKg);
  const hasWeight = Number.isFinite(weight) && weight > 0;

  useEffect(() => {
    if (!open || !hasWeight || !form.serviceId) {
      const timer = setTimeout(() => {
        setQuote(null);
        setQuoteError(null);
      }, 0);
      return () => clearTimeout(timer);
    }

    let active = true;
    const timer = setTimeout(() => {
      // Find service and addon codes for quote API (still uses old format)
      const service = catalog?.services?.find(s => s.id === form.serviceId);
      const addons = catalog?.addons?.filter(a => form.addonIds.includes(a.id)) || [];

      catalogApi
        .getQuote({
          weightKg: weight,
          serviceType: service?.code || 'wash_dry_fold',
          rush: form.rush,
          addons: addons.map(a => ({ code: a.code, price: a.price, type: a.type })),
        })
        .then((result) => {
          if (!active) return;
          setQuote(result);
          setQuoteError(null);
        })
        .catch((error) => {
          if (!active) return;
          setQuote(null);
          setQuoteError(error.message);
        });
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, weight, hasWeight, form.serviceId, form.rush, form.addonIds, catalog]);

  const serviceOptions = useMemo(
    () =>
      (catalog?.services || []).map((s) => ({
        value: s.id,
        label: `${s.name} · ${formatPeso(s.pricePerKg)}/kg`,
      })),
    [catalog]
  );

  const addonOptions = useMemo(
    () =>
      (catalog?.addons || []).map((a) => ({
        id: a.id,
        code: a.code,
        name: a.name,
        price: a.price,
        type: a.type,
      })),
    [catalog]
  );

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: null }));
  };

  const toggleAddon = (addonId) => {
    setForm((prev) => ({
      ...prev,
      addonIds: prev.addonIds.includes(addonId)
        ? prev.addonIds.filter((id) => id !== addonId)
        : [...prev.addonIds, addonId],
    }));
  };

  const handleCustomerNameChange = (event) => {
    // Simple parsing: split into given/middle/surname
    const fullName = event.target.value.trim();
    const parts = fullName.split(/\s+/);
    const givenName = parts[0] || '';
    const surname = parts.length > 1 ? parts[parts.length - 1] : '';
    const middleName = parts.length > 2 ? parts.slice(1, -1).join(' ') : '';

    setForm((prev) => ({
      ...prev,
      walkinGivenName: givenName,
      walkinMiddleName: middleName,
      walkinSurname: surname,
      customerId: null, // Clear customerId when typing walk-in name
    }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    // Validation
    const nextErrors = {};

    // Customer validation
    const hasWalkinName = form.walkinGivenName && form.walkinSurname;
    if (!form.customerId && !hasWalkinName) {
      nextErrors.customerName = 'Enter customer name or select existing customer.';
    }

    if (!hasWeight) {
      nextErrors.weightKg = 'Enter a weight greater than 0.';
    }
    if (!form.serviceId) {
      nextErrors.serviceId = 'Select a service.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    // Prepare order data for v2 API
    const orderData = {
      customerId: form.customerId,
      walkinGivenName: form.walkinGivenName || null,
      walkinMiddleName: form.walkinMiddleName || null,
      walkinSurname: form.walkinSurname || null,
      walkinPhone: form.walkinPhone || null,
      serviceId: form.serviceId,
      userId: user?.id,
      weightKg: weight,
      rush: form.rush,
      addonIds: form.addonIds,
      paid: form.paid,
      notes: form.notes.trim(),
    };

    createOrder(orderData);
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="New order"
      description="Weigh the bag, pick the service, hand back a stub."
      widthClass="max-w-[560px]"
      footer={
        <div className="space-y-3">
          {quoteError && (
            <p className="flex items-center gap-1.5 text-[12.5px] text-danger" role="alert">
              <CircleAlert className="h-3.5 w-3.5" aria-hidden="true" />
              {quoteError}
            </p>
          )}
          {createError && (
            <p className="text-[12.5px] text-danger" role="alert">
              {createError.message}
            </p>
          )}
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-[11.5px] text-muted">Total to collect</p>
              <p className="tnum font-display text-[22px] leading-tight text-ink">
                {quote ? formatPeso(quote.total) : '—'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" onClick={onClose} disabled={creating}>
                Cancel
              </Button>
              <Button type="submit" form="intake-form" loading={creating} disabled={!quote || creating}>
                <Check className="h-4 w-4" aria-hidden="true" />
                Create &amp; print stub
              </Button>
            </div>
          </div>
        </div>
      }
    >
      <form id="intake-form" onSubmit={handleSubmit} className="space-y-6">
        {/* Customer Section */}
        <fieldset>
          <legend className="mb-3 text-[13px] font-medium text-ink-2">Customer</legend>
          <div className="space-y-3">
            {/* Walk-in name (single field that parses into parts) */}
            <Input
              label="Customer name"
              name="customerName"
              value={form.walkinGivenName + ' ' + (form.walkinMiddleName ? form.walkinMiddleName + ' ' : '') + form.walkinSurname}
              onChange={handleCustomerNameChange}
              error={errors.customerName}
              placeholder="Juan Dela Cruz"
              autoFocus
              required
              className="sm:col-span-2"
            />
            <p className="text-[12px] text-muted">
              Enter full name (e.g., "Juan Santos Dela Cruz").
              <br />Given: <span className="font-mono">{form.walkinGivenName || '—'}</span>
              Middle: <span className="font-mono">{form.walkinMiddleName || '—'}</span>
              Surname: <span className="font-mono">{form.walkinSurname || '—'}</span>
            </p>

            <Input
              label="Phone"
              name="phone"
              type="tel"
              value={form.walkinPhone}
              onChange={(event) => setField('walkinPhone', event.target.value)}
              placeholder="0917 000 0000"
              helperText="For pickup reminders."
            />
          </div>
        </fieldset>

        {/* Service & Weight */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Service"
            name="serviceId"
            value={form.serviceId}
            onChange={(event) => setField('serviceId', event.target.value ? Number(event.target.value) : null)}
            options={serviceOptions}
            className="sm:col-span-2"
            placeholder="Select service"
          />
          <Input
            label="Weight (kg)"
            name="weightKg"
            type="number"
            inputMode="decimal"
            step="0.1"
            min="0.1"
            value={form.weightKg}
            onChange={(event) => setField('weightKg', event.target.value)}
            error={errors.weightKg}
            placeholder="3.0"
            helperText={catalog && hasWeight && weight < (catalog.minKg || 3)
              ? `Billed at the ${catalog.minKg || 3} kg minimum.`
              : undefined}
          />
        </div>

        {/* Add-ons */}
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-ink-2">Add-ons</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {addonOptions.map((a) => {
              const checked = form.addonIds.includes(a.id);
              return (
                <label
                  key={a.id}
                  className={cn(
                    'flex cursor-pointer items-center gap-2.5 rounded-field border px-3 py-2.5 text-[13px] transition-colors',
                    checked
                      ? 'border-brand-line bg-brand-soft text-ink'
                      : 'border-line bg-cloth text-ink-2 hover:border-line-strong'
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleAddon(a.id)}
                    className="h-3.5 w-3.5 accent-[var(--color-brand)]"
                  />
                  <span className="flex-1">{a.name}</span>
                  <span className="tnum text-[12px] text-muted">+{formatPeso(a.price)}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* Options */}
        <div className="space-y-4 rounded-panel border border-line bg-cloth-2/50 px-4 py-3.5">
          <Switch
            checked={form.rush}
            onChange={(value) => setField('rush', value)}
            label="Rush / same-day"
            description={`Adds ${catalog ? Math.round((catalog.rushSurcharge || 0.25) * 100) : 25}% to the base price.`}
          />
          <div className="h-px bg-line" aria-hidden="true" />
          <Switch
            checked={form.paid}
            onChange={(value) => setField('paid', value)}
            label="Paid upfront"
            description="Leave off if the customer pays on pickup."
          />
        </div>

        <Input
          label="Notes"
          name="notes"
          as="textarea"
          rows={2}
          value={form.notes}
          onChange={(event) => setField('notes', event.target.value)}
          placeholder="Delicate items, stains to treat, instructions…"
        />

        {/* Price Breakdown */}
        <div className="rounded-panel border border-line bg-cloth">
          <div className="border-b border-line px-4 py-2.5">
            <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">Price breakdown</p>
          </div>
          {quote ? (
            <dl className="space-y-1.5 px-4 py-3 text-[13px]">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">
                  {quote.billableKg} kg × {formatPeso(quote.ratePerKg)}
                </dt>
                <dd className="tnum text-ink">{formatPeso(quote.base)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Add-ons</dt>
                <dd className="tnum text-ink">{formatPeso(quote.addonTotal)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Rush fee</dt>
                <dd className="tnum text-ink">{formatPeso(quote.rushFee)}</dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-line pt-2 text-[14px] font-semibold">
                <dt className="text-ink">Total</dt>
                <dd className="tnum text-ink">{formatPeso(quote.total)}</dd>
              </div>
            </dl>
          ) : (
            <div className="flex items-center gap-2 px-4 py-4 text-[12.5px] text-muted">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Enter a weight and select a service to see the price.
            </div>
          )}
        </div>
      </form>
    </Drawer>
  );
}

export default OrderIntakeDrawer;