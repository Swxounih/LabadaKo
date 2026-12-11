import { useCallback, useEffect, useState } from 'react';
import { Building2, Clock, Save } from 'lucide-react';
import { settingsApi } from '../services/api';
import { useApi } from '../hooks';
import { Button, Input, PageHeader, Select, Toast } from '../components/ui';

const DAYS = [
  { key: 'monday', label: 'Monday' },
  { key: 'tuesday', label: 'Tuesday' },
  { key: 'wednesday', label: 'Wednesday' },
  { key: 'thursday', label: 'Thursday' },
  { key: 'friday', label: 'Friday' },
  { key: 'saturday', label: 'Saturday' },
  { key: 'sunday', label: 'Sunday' },
];

export function Settings() {
  const [business, setBusiness] = useState({
    shopName: '',
    address: '',
    phone: '',
    email: '',
    hours: {
      monday: '9:00-18:00',
      tuesday: '9:00-18:00',
      wednesday: '9:00-18:00',
      thursday: '9:00-18:00',
      friday: '9:00-18:00',
      saturday: '9:00-16:00',
      sunday: 'CLOSED',
    },
    timezone: 'Asia/Manila',
    currency: 'PHP',
    receiptFooter: '',
  });
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);

  const fetchSettings = useCallback(() => settingsApi.get(), []);
  const { data, loading } = useApi(fetchSettings, { immediate: true });

  // Initialize business state from API data on first load
  const [initialized, setInitialized] = useState(false);
  useEffect(() => {
    if (data && !initialized) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setBusiness({
        shopName: data.shopName || '',
        address: data.address || '',
        phone: data.phone || '',
        email: data.email || '',
        hours: data.hours || business.hours,
        timezone: data.timezone || 'Asia/Manila',
        currency: data.currency || 'PHP',
        receiptFooter: data.receiptFooter || '',
      });
      setInitialized(true);
    }
  }, [data, initialized, business.hours]);

  const saveAll = async () => {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const payload = {
        shopName: business.shopName,
        address: business.address,
        phone: business.phone,
        email: business.email,
        hours: business.hours,
        timezone: business.timezone,
        currency: business.currency,
        receiptFooter: business.receiptFooter,
      };
      await settingsApi.update(payload);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleBusinessChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (name.startsWith('hours.')) {
      const day = name.split('.')[1];
      setBusiness(p => ({ ...p, hours: { ...p.hours, [day]: value } }));
    } else {
      setBusiness(p => ({ ...p, [name]: type === 'checkbox' ? checked : value }));
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-rise">
        <PageHeader title="Settings" description="Configure your shop details and operating hours." />
        <div className="space-y-4" aria-hidden="true">
          <div className="rounded-panel border border-line bg-cloth p-5 space-y-4 animate-pulse">
            <div className="h-5 w-32 bg-line rounded" />
            <div className="h-4 w-full bg-line rounded" />
            <div className="h-4 w-2/3 bg-line rounded" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-rise">
      <PageHeader
        title="Settings"
        description="Configure your shop details and operating hours."
        actions={
          <Button onClick={saveAll} loading={busy} disabled={busy}>
            <Save className="h-4 w-4" aria-hidden="true" />
            Save changes
          </Button>
        }
      />

      {saved && (
        <Toast variant="success" onClose={() => setSaved(false)} duration={3000}>
          Settings saved
        </Toast>
      )}
      {error && (
        <Toast variant="error" onClose={() => setError(null)}>
          {error}
        </Toast>
      )}

      <section className="rounded-panel border border-line bg-cloth p-5">
        <header className="mb-4">
          <div className="flex items-start gap-3">
            <div className="shrink-0 rounded-lg p-2 bg-brand/10 text-brand">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-[17px] font-semibold text-ink">Shop details</h3>
              <p className="mt-1 text-[13px] text-muted">Information printed on receipts and claim stubs.</p>
            </div>
          </div>
        </header>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Input label="Shop name" name="shopName" value={business.shopName} onChange={handleBusinessChange} required placeholder="LabadaKo Laundry" />
          <Input label="Phone" name="phone" type="tel" value={business.phone} onChange={handleBusinessChange} placeholder="+63 9XX XXX XXXX" />
          <Input label="Email" name="email" type="email" value={business.email} onChange={handleBusinessChange} placeholder="hello@labadako.com" />
          <Input label="Address" name="address" value={business.address} onChange={handleBusinessChange} placeholder="123 Main St, Quezon City" className="sm:col-span-2 lg:col-span-3" />
          <Input label="Receipt footer" name="receiptFooter" value={business.receiptFooter} onChange={handleBusinessChange} placeholder="Thank you for choosing us!" className="sm:col-span-2 lg:col-span-3" />
        </div>
      </section>

      <section className="rounded-panel border border-line bg-cloth p-5">
        <header className="mb-4">
          <div className="flex items-start gap-3">
            <div className="shrink-0 rounded-lg p-2 bg-brand/10 text-brand">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-[17px] font-semibold text-ink">Operating hours</h3>
              <p className="mt-1 text-[13px] text-muted">Set open hours for each day. Use format like '9:00-18:00' or 'CLOSED'.</p>
            </div>
          </div>
        </header>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {DAYS.map(({ key, label }) => (
            <div key={key} className={key === 'sunday' ? 'lg:col-span-2' : ''}>
              <Input
                label={label}
                name={`hours.${key}`}
                value={business.hours[key]}
                onChange={handleBusinessChange}
                placeholder="9:00-18:00"
              />
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-panel border border-line bg-cloth p-5">
        <header className="mb-4">
          <h3 className="font-display text-[17px] font-semibold text-ink">Regional settings</h3>
          <p className="mt-1 text-[13px] text-muted">Currency and timezone for money and dates.</p>
        </header>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Currency"
            name="currency"
            value={business.currency}
            onChange={handleBusinessChange}
            options={[{ value: 'PHP', label: 'Philippine Peso (PHP)' }]}
          />
          <Select
            label="Timezone"
            name="timezone"
            value={business.timezone}
            onChange={handleBusinessChange}
            options={[
              { value: 'Asia/Manila', label: 'Asia/Manila (PHT)' },
              { value: 'UTC', label: 'UTC' },
            ]}
          />
        </div>
      </section>
    </div>
  );
}

export default Settings;