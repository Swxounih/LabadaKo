import { useEffect, useMemo, useState } from 'react';
import { Check, CircleAlert, Plus } from 'lucide-react';
import { catalogApi, ordersApi } from '../../services/api';
import { useMutation } from '../../hooks';
import { Button, Drawer, Input, Select, Switch } from '../ui';
import { cn, formatPeso, getAddonLabel } from '../../utils';

const EMPTY_FORM = {
  customerName: '',
  phone: '',
  serviceType: 'wash_dry_fold',
  weightKg: '',
  rush: false,
  addons: [],
  paid: false,
  notes: '',
};

/**
 * OrderIntakeDrawer — the counter form. Everything the staff needs to take
 * a bag of laundry and hand back a claim stub.
 */
export function OrderIntakeDrawer({ open, onClose, onCreated }) {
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
    let active = true;
    catalogApi
      .getServices()
      .then((data) => {
        if (active) setCatalog(data);
      })
      .catch(() => {
        if (active) setCatalog(null);
      });
    return () => {
      active = false;
    };
  }, [open, catalog]);

  const weight = Number(form.weightKg);
  const hasWeight = Number.isFinite(weight) && weight > 0;

  useEffect(() => {
    if (!open || !hasWeight) {
      const timer = setTimeout(() => {
        setQuote(null);
        setQuoteError(null);
      }, 0);
      return () => clearTimeout(timer);
    }

    let active = true;
    const timer = setTimeout(() => {
      catalogApi
        .getQuote({
          weightKg: weight,
          serviceType: form.serviceType,
          rush: form.rush,
          addons: form.addons,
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
  }, [open, weight, hasWeight, form.serviceType, form.rush, form.addons]);

  const serviceOptions = useMemo(
    () =>
      Object.entries(catalog?.services || {}).map(([key, value]) => ({
        value: key,
        label: `${value.label} · ${formatPeso(value.perKg)}/kg`,
      })),
    [catalog]
  );

  const minKg = catalog?.minKg ?? 3;
  const rushRate = catalog?.rushSurcharge ?? 0.25;
  const rate = catalog?.services?.[form.serviceType]?.perKg;

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: null }));
  };

  const toggleAddon = (key) => {
    setForm((prev) => ({
      ...prev,
      addons: prev.addons.includes(key) ? prev.addons.filter((item) => item !== key) : [...prev.addons, key],
    }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (!form.customerName.trim()) nextErrors.customerName = 'Enter the customer’s name.';
    if (!hasWeight) nextErrors.weightKg = 'Enter a weight greater than 0.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    createOrder({
      customerName: form.customerName.trim(),
      phone: form.phone.trim(),
      serviceType: form.serviceType,
      weightKg: weight,
      rush: form.rush,
      addons: form.addons,
      paid: form.paid,
      notes: form.notes.trim(),
    });
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="New order"
      description="Weigh the bag, pick the service, hand back a stub."
      widthClass="max-w-[520px]"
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
              <Button type="submit" form="intake-form" loading={creating} disabled={!quote}>
                <Check className="h-4 w-4" aria-hidden="true" />
                Create &amp; print stub
              </Button>
            </div>
          </div>
        </div>
      }
    >
      <form id="intake-form" onSubmit={handleSubmit} className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Customer name"
            name="customerName"
            value={form.customerName}
            onChange={(event) => setField('customerName', event.target.value)}
            error={errors.customerName}
            placeholder="Juan Dela Cruz"
            autoFocus
            required
            className="sm:col-span-2"
          />
          <Input
            label="Phone"
            name="phone"
            type="tel"
            value={form.phone}
            onChange={(event) => setField('phone', event.target.value)}
            placeholder="0917 000 0000"
            helperText="For pickup reminders."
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
            helperText={hasWeight && weight < minKg ? `Billed at the ${minKg} kg minimum.` : undefined}
          />
          <Select
            label="Service"
            name="serviceType"
            value={form.serviceType}
            onChange={(event) => setField('serviceType', event.target.value)}
            options={serviceOptions}
            className="sm:col-span-2"
            helperText={rate ? `${formatPeso(rate)} per billable kilo.` : undefined}
          />
        </div>

        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-ink-2">Add-ons</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(catalog?.addons || {}).map(([key, price]) => {
              const checked = form.addons.includes(key);
              return (
                <label
                  key={key}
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
                    onChange={() => toggleAddon(key)}
                    className="h-3.5 w-3.5 accent-[var(--color-brand)]"
                  />
                  <span className="flex-1">{getAddonLabel(key)}</span>
                  <span className="tnum text-[12px] text-muted">+{formatPeso(price)}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="space-y-4 rounded-panel border border-line bg-cloth-2/50 px-4 py-3.5">
          <Switch
            checked={form.rush}
            onChange={(value) => setField('rush', value)}
            label="Rush / same-day"
            description={`Adds ${Math.round(rushRate * 100)}% to the base price.`}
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
              Enter a weight to see the price.
            </div>
          )}
        </div>
      </form>
    </Drawer>
  );
}

export default OrderIntakeDrawer;
