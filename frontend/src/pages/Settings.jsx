import { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, Clock, MapPin, Pencil, Plus, Save, Trash2, Truck } from 'lucide-react';
import { settingsApi } from '../services/api';
import { useApi } from '../hooks';
import { useGeoList } from '../hooks/useGeo';
import {
  AddressPicker,
  Button,
  Input,
  PageHeader,
  Select,
  Switch,
  Toast,
} from '../components/ui';
import {
  EMPTY_ADDRESS_STATE,
  addressStateFromRecord,
  addressStateToPayload,
  validateAddressState,
} from '../utils/address';
import { cn, formatPeso } from '../utils';

const DAYS = [
  { key: 'monday', label: 'Monday' },
  { key: 'tuesday', label: 'Tuesday' },
  { key: 'wednesday', label: 'Wednesday' },
  { key: 'thursday', label: 'Thursday' },
  { key: 'friday', label: 'Friday' },
  { key: 'saturday', label: 'Saturday' },
  { key: 'sunday', label: 'Sunday' },
];

const EMPTY_ZONE = { barangayCode: '', fee: '', etaText: '', sortOrder: 0 };

function ZonesEditor({
  deliveryMunicipalityCode,
  deliveryMunicipalityName,
  deliveryMunicipalitySaved,
}) {
  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [form, setForm] = useState(EMPTY_ZONE);
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({ fee: '', etaText: '' });
  const [editError, setEditError] = useState(null);
  const [editBusy, setEditBusy] = useState(false);

  const municipalityKey = deliveryMunicipalityCode || '';
  const barangaysQuery = useGeoList('barangays', municipalityKey, Boolean(municipalityKey));
  const barangays = useMemo(() => barangaysQuery.data || [], [barangaysQuery.data]);

  const usedBarangayCodes = useMemo(
    () => new Set(zones.map((zone) => zone.barangayCode).filter(Boolean)),
    [zones]
  );
  const barangayOptions = useMemo(
    () =>
      barangays
        .filter((barangay) => !usedBarangayCodes.has(barangay.code))
        .map((barangay) => ({ value: barangay.code, label: barangay.name })),
    [barangays, usedBarangayCodes]
  );

  useEffect(() => {
    // Reset the draft when the delivery municipality changes; its barangays no longer apply.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForm(EMPTY_ZONE);
    setEditingId(null);
    setEditError(null);
  }, [municipalityKey]);

  const loadZones = useCallback(async () => {
    setLoading(true);
    try {
      const data = await settingsApi.listZones();
      setZones(data.zones || []);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    loadZones();
  }, [loadZones]);

  const flash = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2500);
  };

  const createZone = async (event) => {
    event.preventDefault();
    setFormError(null);
    if (!deliveryMunicipalitySaved) {
      setFormError('Save changes to apply the delivery municipality before adding zones.');
      return;
    }
    if (!form.barangayCode) {
      setFormError('Select a barangay.');
      return;
    }
    const fee = Number(form.fee);
    if (!Number.isFinite(fee) || fee < 0) {
      setFormError('Enter a fee of 0 or greater.');
      return;
    }
    setBusy(true);
    try {
      const barangay = barangays.find((item) => item.code === form.barangayCode);
      await settingsApi.createZone({
        name: barangay?.name || '',
        barangayCode: form.barangayCode,
        fee,
        etaText: form.etaText.trim() || null,
        sortOrder: Number(form.sortOrder) || 0,
        active: true,
      });
      setForm(EMPTY_ZONE);
      await loadZones();
      flash('Zone added');
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const patchZone = async (zone, changes) => {
    setError(null);
    try {
      await settingsApi.updateZone(zone.id, changes);
      await loadZones();
      flash('Zone updated');
    } catch (err) {
      setError(err.message);
    }
  };

  const startEdit = (zone) => {
    setError(null);
    setEditError(null);
    setEditingId(zone.id);
    setEditForm({ fee: String(zone.fee ?? ''), etaText: zone.etaText || '' });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditError(null);
  };

  const saveEdit = async (event, zone) => {
    event.preventDefault();
    setEditError(null);
    const fee = Number(editForm.fee);
    if (!Number.isFinite(fee) || fee < 0) {
      setEditError('Enter a fee of 0 or greater.');
      return;
    }
    setEditBusy(true);
    try {
      await settingsApi.updateZone(zone.id, {
        fee,
        etaText: editForm.etaText.trim() || null,
      });
      setEditingId(null);
      await loadZones();
      flash('Zone updated');
    } catch (err) {
      setEditError(err.message);
    } finally {
      setEditBusy(false);
    }
  };

  const removeZone = async (zone) => {
    if (!window.confirm(`Delete zone "${zone.name}"? Existing deliveries keep their zone name snapshot.`)) {
      return;
    }
    setError(null);
    try {
      await settingsApi.deleteZone(zone.id);
      await loadZones();
      flash('Zone deleted');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      {notice && (
        <Toast variant="success" onClose={() => setNotice(null)} duration={2500}>
          {notice}
        </Toast>
      )}
      {error && (
        <p className="mb-3 rounded-field bg-danger-soft px-3 py-2 text-[12.5px] text-danger" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-[13px] text-muted">Loading zones…</p>
      ) : zones.length === 0 ? (
        <p className="rounded-panel border border-dashed border-line bg-cloth-2/40 px-4 py-4 text-[13px] text-muted">
          No delivery zones yet. Add the barangays you cover below.
        </p>
      ) : (
        <ul className="space-y-2">
          {zones.map((zone) => (
            <li
              key={zone.id}
              className={cn(
                'rounded-panel border border-line px-4 py-3',
                zone.active ? 'bg-cloth' : 'bg-cloth-2/50'
              )}
            >
              {editingId === zone.id ? (
                <form onSubmit={(event) => saveEdit(event, zone)} className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[13.5px] font-semibold text-ink">{zone.name}</p>
                    <span className="text-[11.5px] text-muted">
                      New fee applies to new orders; existing deliveries keep their snapshot.
                    </span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                    <Input
                      label="Fee per leg (₱)"
                      name={`zoneFee-${zone.id}`}
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      value={editForm.fee}
                      onChange={(event) => setEditForm((prev) => ({ ...prev, fee: event.target.value }))}
                      required
                    />
                    <Input
                      label="ETA text (optional)"
                      name={`zoneEta-${zone.id}`}
                      value={editForm.etaText}
                      onChange={(event) => setEditForm((prev) => ({ ...prev, etaText: event.target.value }))}
                      placeholder="2-3 days"
                    />
                    <div className="flex items-center gap-2">
                      <Button type="submit" size="sm" loading={editBusy} disabled={editBusy}>
                        <Save className="h-3.5 w-3.5" aria-hidden="true" />
                        Save
                      </Button>
                      <Button type="button" variant="ghost" size="sm" onClick={cancelEdit} disabled={editBusy}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                  {editError && (
                    <p className="text-[12.5px] text-danger" role="alert">
                      {editError}
                    </p>
                  )}
                </form>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className={cn('text-[13.5px] font-semibold', zone.active ? 'text-ink' : 'text-muted')}>
                      {zone.name}
                      {!zone.active && (
                        <span className="ml-2 rounded-full bg-cloth-2 px-2 py-0.5 text-[10.5px] font-medium text-muted">
                          Hidden
                        </span>
                      )}
                      {!zone.barangayCode && (
                        <span
                          className="ml-2 rounded-full bg-cloth-2 px-2 py-0.5 text-[10.5px] font-medium text-muted"
                          title="Free-text zone saved before barangay selection was added. It keeps working; recreate it by barangay to tie it to a covered area."
                        >
                          Legacy
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-[12px] text-muted">
                      {formatPeso(zone.fee)} per leg
                      {zone.etaText ? ` · ${zone.etaText}` : ''}
                      {zone.sortOrder ? ` · order ${zone.sortOrder}` : ''}
                      {!zone.barangayCode ? ' · not tied to a barangay' : ''}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => startEdit(zone)}
                    aria-label={`Edit zone ${zone.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => patchZone(zone, { active: !zone.active })}
                  >
                    {zone.active ? 'Hide' : 'Show'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => removeZone(zone)}
                    aria-label={`Delete zone ${zone.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Delete
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={createZone} className="mt-4 rounded-panel border border-dashed border-line bg-cloth-2/30 p-4">
        <p className="mb-3 text-[12.5px] font-semibold uppercase tracking-[0.1em] text-muted">Add a barangay</p>
        {!deliveryMunicipalityCode ? (
          <p className="rounded-field border border-dashed border-line bg-cloth px-3 py-2 text-[12.5px] leading-snug text-muted">
            Choose your delivery municipality above and save changes first — zones are named after
            the barangays in that municipality.
          </p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Select
                label="Barangay"
                name="zoneBarangay"
                value={form.barangayCode}
                onChange={(event) => setForm((p) => ({ ...p, barangayCode: event.target.value }))}
                options={barangayOptions}
                placeholder={
                  barangaysQuery.loading
                    ? 'Loading barangays…'
                    : barangayOptions.length
                      ? 'Select barangay'
                      : 'All barangays already have zones'
                }
                disabled={
                  barangaysQuery.loading
                  || Boolean(barangaysQuery.error)
                  || !barangayOptions.length
                }
                required
              />
              <Input
                label="Fee per leg (₱)"
                name="zoneFee"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={form.fee}
                onChange={(event) => setForm((p) => ({ ...p, fee: event.target.value }))}
                placeholder="50"
                required
              />
              <Input
                label="ETA text (optional)"
                name="zoneEta"
                value={form.etaText}
                onChange={(event) => setForm((p) => ({ ...p, etaText: event.target.value }))}
                placeholder="2-3 days"
              />
              <div className="flex items-end">
                <Button
                  type="submit"
                  loading={busy}
                  disabled={
                    busy
                    || !deliveryMunicipalitySaved
                    || !form.barangayCode
                    || barangaysQuery.loading
                  }
                  className="w-full sm:w-auto"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add zone
                </Button>
              </div>
            </div>
            {barangaysQuery.error && (
              <p className="mt-2 flex flex-wrap items-center gap-2 text-[12.5px] text-danger" role="alert">
                <span>{barangaysQuery.error.message || 'Could not load barangays.'}</span>
                <button
                  type="button"
                  onClick={barangaysQuery.retry}
                  className="font-medium underline underline-offset-2"
                >
                  Retry
                </button>
              </p>
            )}
            {!deliveryMunicipalitySaved && (
              <p className="mt-2 text-[12px] text-ticket" role="status">
                Click “Save changes” to apply {deliveryMunicipalityName || 'this delivery municipality'} before adding zones.
              </p>
            )}
            <p className="mt-2 text-[11.5px] text-muted">
              Zones are named after barangays in {deliveryMunicipalityName || 'your delivery municipality'}.
              Each barangay can be added once; existing zones stay when the municipality changes.
            </p>
          </>
        )}
        {formError && (
          <p className="mt-2 text-[12.5px] text-danger" role="alert">
            {formError}
          </p>
        )}
        <p className="mt-2 text-[11.5px] text-muted">
          Fee is flat per delivery leg — pickup + delivery charges the zone fee twice (one per leg).
        </p>
      </form>
    </div>
  );
}

export function Settings() {
  const [business, setBusiness] = useState({
    shopName: '',
    addressState: { ...EMPTY_ADDRESS_STATE },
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
    deliveryEnabled: true,
    deliveryMunicipality: '',
    deliveryMunicipalityCode: null,
    deliverySlots: [],
    deliveryInstructions: '',
  });
  const [slotDraft, setSlotDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);
  const [addressError, setAddressError] = useState(null);
  const [savedDeliveryCode, setSavedDeliveryCode] = useState(null);

  const fetchSettings = useCallback(() => settingsApi.get(), []);
  const { data, loading } = useApi(fetchSettings, { immediate: true });

  // Initialize business state from API data on first load
  const [initialized, setInitialized] = useState(false);
  useEffect(() => {
    if (data && !initialized) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setBusiness({
        shopName: data.shopName || '',
        addressState: addressStateFromRecord(data),
        phone: data.phone || '',
        email: data.email || '',
        hours: data.hours || business.hours,
        timezone: data.timezone || 'Asia/Manila',
        currency: data.currency || 'PHP',
        receiptFooter: data.receiptFooter || '',
        deliveryEnabled: data.deliveryEnabled !== false,
        deliveryMunicipality: data.deliveryMunicipality || '',
        deliveryMunicipalityCode: data.deliveryMunicipalityCode || null,
        deliverySlots: Array.isArray(data.deliverySlots) ? data.deliverySlots : [],
        deliveryInstructions: data.deliveryInstructions || '',
      });
      setSavedDeliveryCode(data.deliveryMunicipalityCode || null);
      setInitialized(true);
    }
  }, [data, initialized, business.hours]);

  // Delivery municipality options follow the shop address: only cities and
  // municipalities inside the selected province (or region, e.g. NCR, when
  // the region has no provinces) are offered.
  const addressState = business.addressState;
  const shopComponents = addressState.mode === 'picker' ? addressState.components : null;
  const shopRegionCode = shopComponents?.regionCode || '';
  const shopProvinceCode = shopComponents?.provinceCode || '';
  const shopCityCode = shopComponents?.cityCode || '';

  const shopProvincesQuery = useGeoList('provinces', shopRegionCode, Boolean(shopRegionCode));
  const shopProvinces = shopProvincesQuery.data || [];
  const shopRegionHasNoProvinces = Boolean(shopRegionCode)
    && !shopProvincesQuery.loading
    && !shopProvincesQuery.error
    && shopProvinces.length === 0;

  const deliveryListKind = shopProvinceCode
    ? 'provinceCities'
    : shopRegionHasNoProvinces
      ? 'regionCities'
      : null;
  const deliveryListCode = shopProvinceCode
    || (shopRegionHasNoProvinces ? shopRegionCode : '');
  const deliveryCitiesQuery = useGeoList(
    deliveryListKind || 'regionCities',
    deliveryListCode,
    Boolean(deliveryListKind)
  );
  const deliveryCities = deliveryCitiesQuery.data || [];
  const deliveryOptions = deliveryCities.map((city) => ({ value: city.code, label: city.name }));

  const matchedDeliveryCity = business.deliveryMunicipalityCode
    ? deliveryCities.find((city) => city.code === business.deliveryMunicipalityCode)
    : business.deliveryMunicipality && business.deliveryMunicipality !== 'Your Municipality'
      ? deliveryCities.find((city) => city.name === business.deliveryMunicipality)
      : null;
  const effectiveDeliveryCode = matchedDeliveryCity?.code || business.deliveryMunicipalityCode || '';
  const effectiveDeliveryName = matchedDeliveryCity?.name || business.deliveryMunicipality || '';
  const deliveryOptionsWithCurrent = effectiveDeliveryCode
    && !deliveryOptions.some((option) => option.value === effectiveDeliveryCode)
    ? [{ value: effectiveDeliveryCode, label: effectiveDeliveryName || effectiveDeliveryCode }, ...deliveryOptions]
    : deliveryOptions;
  const deliveryMunicipalitySaved = Boolean(savedDeliveryCode)
    && savedDeliveryCode === effectiveDeliveryCode;

  // Default the delivery municipality to the shop's own city whenever nothing
  // valid is selected for the current province (or the province changed).
  useEffect(() => {
    if (!shopCityCode || !deliveryListCode || deliveryCitiesQuery.loading || deliveryCitiesQuery.error) {
      return;
    }
    const list = deliveryCitiesQuery.data || [];
    if (!list.length) return;
    const currentCode = business.deliveryMunicipalityCode
      || list.find((city) => city.name === business.deliveryMunicipality)?.code
      || '';
    if (currentCode && list.some((city) => city.code === currentCode)) return;
    const shopCity = list.find((city) => city.code === shopCityCode);
    if (!shopCity) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBusiness((prev) => (
      prev.deliveryMunicipalityCode === shopCity.code
        ? prev
        : { ...prev, deliveryMunicipalityCode: shopCity.code, deliveryMunicipality: shopCity.name }
    ));
  }, [
    shopCityCode,
    deliveryListCode,
    deliveryCitiesQuery.loading,
    deliveryCitiesQuery.error,
    deliveryCitiesQuery.data,
    business.deliveryMunicipalityCode,
    business.deliveryMunicipality,
  ]);

  const saveAll = async () => {
    setError(null);
    setSaved(false);
    const addressIssue = validateAddressState(business.addressState);
    setAddressError(addressIssue);
    if (addressIssue) return;

    setBusy(true);
    try {
      const addressPayload = addressStateToPayload(business.addressState);
      const payload = {
        shopName: business.shopName,
        ...addressPayload,
        phone: business.phone,
        email: business.email,
        hours: business.hours,
        timezone: business.timezone,
        currency: business.currency,
        receiptFooter: business.receiptFooter,
        deliveryEnabled: business.deliveryEnabled,
        deliveryMunicipality: (effectiveDeliveryName || business.deliveryMunicipality || '').trim() || 'Your Municipality',
        deliveryMunicipalityCode: effectiveDeliveryCode || null,
        deliverySlots: business.deliverySlots,
        deliveryInstructions: business.deliveryInstructions,
      };
      const savedSettings = await settingsApi.update(payload);
      if (savedSettings) {
        setBusiness((prev) => ({
          ...prev,
          addressState: addressStateFromRecord(savedSettings),
          deliveryMunicipality: savedSettings.deliveryMunicipality || prev.deliveryMunicipality,
          deliveryMunicipalityCode: savedSettings.deliveryMunicipalityCode || prev.deliveryMunicipalityCode,
        }));
        setSavedDeliveryCode(savedSettings.deliveryMunicipalityCode || null);
      }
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

  const addSlot = () => {
    const slot = slotDraft.trim();
    if (!slot) return;
    setBusiness((prev) =>
      prev.deliverySlots.includes(slot)
        ? prev
        : { ...prev, deliverySlots: [...prev.deliverySlots, slot] }
    );
    setSlotDraft('');
  };

  const removeSlot = (slot) => {
    setBusiness((prev) => ({
      ...prev,
      deliverySlots: prev.deliverySlots.filter((s) => s !== slot),
    }));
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
          <AddressPicker
            label="Address"
            idPrefix="shop-address"
            value={business.addressState}
            onChange={(next) => {
              setBusiness((p) => ({ ...p, addressState: next }));
              if (addressError) setAddressError(null);
            }}
            error={addressError}
            className="sm:col-span-2 lg:col-span-3"
            helperText="Region, province, city/municipality and barangay come from the Philippine Standard Geographic Code directory."
          />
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
          <div className="flex items-start gap-3">
            <div className="shrink-0 rounded-lg p-2 bg-brand/10 text-brand">
              <Truck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-[17px] font-semibold text-ink">Pickup &amp; delivery</h3>
              <p className="mt-1 text-[13px] text-muted">
                Flat-fee, zone-based delivery inside one municipality. Slots become the time windows
                customers see on tracking.
              </p>
            </div>
          </div>
        </header>

        <div className="grid gap-5">
          <Switch
            checked={business.deliveryEnabled}
            onChange={(checked) => setBusiness((p) => ({ ...p, deliveryEnabled: checked }))}
            label="Allow pickup & delivery"
            description="When off, staff can only create drop-off orders, and existing delivery legs stay manageable."
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Select
                label="Delivery municipality"
                name="deliveryMunicipality"
                value={effectiveDeliveryCode}
                onChange={(event) => {
                  const code = event.target.value;
                  const city = deliveryCities.find((item) => item.code === code);
                  setBusiness((p) => ({
                    ...p,
                    deliveryMunicipalityCode: code || null,
                    deliveryMunicipality: city?.name || '',
                  }));
                }}
                options={deliveryOptionsWithCurrent}
                placeholder={
                  deliveryCitiesQuery.loading
                    ? 'Loading cities…'
                    : deliveryListCode
                      ? 'Select city / municipality'
                      : 'Select shop province first'
                }
                disabled={!deliveryListCode || deliveryCitiesQuery.loading || Boolean(deliveryCitiesQuery.error)}
                helperText={
                  deliveryCitiesQuery.error
                    ? 'Could not load cities for your shop province.'
                    : deliveryListCode
                      ? `Only cities & municipalities in your shop ${shopProvinceCode ? 'province' : 'region'} are listed. Customers outside this municipality are not covered.`
                      : 'Pick your shop region and province/city first — delivery options follow the shop address.'
                }
              />
              {deliveryCitiesQuery.error && (
                <button
                  type="button"
                  onClick={deliveryCitiesQuery.retry}
                  className="mt-1 text-[12px] font-medium text-brand underline underline-offset-2"
                >
                  Retry loading cities
                </button>
              )}
            </div>
            <Input
              label="Delivery instructions (optional)"
              name="deliveryInstructions"
              value={business.deliveryInstructions}
              onChange={handleBusinessChange}
              placeholder="Leave the bag with the guard if nobody answers."
              helperText="Shown to customers on tracking."
            />
          </div>

          <div>
            <p className="mb-1.5 text-[13px] font-medium text-ink-2">Delivery time slots</p>
            <div className="flex flex-wrap items-center gap-2">
              {business.deliverySlots.length ? (
                business.deliverySlots.map((slot) => (
                  <span
                    key={slot}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-cloth-2/60 py-1 pl-3 pr-1.5 text-[12.5px] text-ink"
                  >
                    {slot}
                    <button
                      type="button"
                      onClick={() => removeSlot(slot)}
                      aria-label={`Remove slot ${slot}`}
                      className="rounded-full p-0.5 text-muted transition-colors hover:bg-cloth hover:text-danger"
                    >
                      ×
                    </button>
                  </span>
                ))
              ) : (
                <span className="text-[12.5px] text-muted">No slots yet — add at least one.</span>
              )}
            </div>
            <div className="mt-2.5 flex max-w-md items-end gap-2">
              <Input
                label="Add a time window"
                name="slotDraft"
                value={slotDraft}
                onChange={(event) => setSlotDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    addSlot();
                  }
                }}
                placeholder="8:00 AM – 10:00 AM"
              />
              <Button type="button" variant="secondary" onClick={addSlot} disabled={!slotDraft.trim()}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add
              </Button>
            </div>
            <p className="mt-1.5 text-[12px] text-muted">
              Slots are shown as the ETA on tracking and offered when booking a leg.
            </p>
          </div>

          <div className="border-t border-line pt-5">
            <div className="mb-3 flex items-start gap-3">
              <div className="shrink-0 rounded-lg p-2 bg-brand/10 text-brand">
                <MapPin className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h4 className="font-display text-[15px] font-semibold text-ink">Delivery zones</h4>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  Covered barangays and their flat per-leg fee. Changes here apply to new orders only.
                </p>
              </div>
            </div>
            <ZonesEditor
              deliveryMunicipalityCode={effectiveDeliveryCode}
              deliveryMunicipalityName={effectiveDeliveryName}
              deliveryMunicipalitySaved={deliveryMunicipalitySaved}
            />
          </div>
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
