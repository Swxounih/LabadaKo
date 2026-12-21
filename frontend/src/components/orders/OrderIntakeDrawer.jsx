import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Check, CircleAlert, MapPin, Plus, Truck } from 'lucide-react';
import { catalogApi, customersApi, ordersApi } from '../../services/api';
import { useMutation } from '../../hooks';
import { useAuth } from '../../hooks/useAuth';
import { AddressPicker, Button, Drawer, Input, Select } from '../ui';
import { PaymentQrModal } from './PaymentQrModal';
import {
  EMPTY_ADDRESS_STATE,
  addressStateFromRecord,
  addressStateToPayload,
  emptyAddressComponents,
  isAddressStateEmpty,
  validateAddressState,
} from '../../utils/address';
import {
  FULFILLMENTS,
  FULFILLMENT_ORDER,
  cn,
  formatPeso,
  getFulfillmentLegs,
  includesPickup,
  shopDate,
} from '../../utils';

/** Philippine mobile: 11 digits starting 09, displayed as 0900 000 000 (4-3-4). */
function phoneDigits(value) {
  let d = String(value || '').replace(/\D/g, '');
  if (d.startsWith('63') && d.length > 11) d = `0${d.slice(2)}`;
  return d.slice(0, 11);
}

function formatPhPhone(value) {
  const d = phoneDigits(value);
  if (d.length <= 4) return d;
  if (d.length <= 7) return `${d.slice(0, 4)} ${d.slice(4)}`;
  return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
}

function isValidPhMobile(value) {
  return /^09\d{9}$/.test(phoneDigits(value));
}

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
  paid: null, // null = payment type not chosen yet (required explicit choice)
  notes: '',
  // Fulfillment / delivery (one address/zone per order; one date+slot per leg)
  fulfillmentType: 'dropoff',
  deliveryAddressState: { ...EMPTY_ADDRESS_STATE },
  deliveryZoneId: null,
  pickupDate: '',
  pickupSlot: '',
  returnDate: '',
  returnSlot: '',
};

export function OrderIntakeDrawer({ open, onClose, onCreated }) {
  const { user } = useAuth();
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [catalog, setCatalog] = useState(null);
  const [deliveryConfig, setDeliveryConfig] = useState(null);
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState(null);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerResults, setCustomerResults] = useState([]);
  const [duplicateCustomer, setDuplicateCustomer] = useState(null);
  const [showCustomerSearch, setShowCustomerSearch] = useState(false);
  const [upfrontTendered, setUpfrontTendered] = useState('');
  const [upfrontMethod, setUpfrontMethod] = useState('cash');
  const [upfrontReference, setUpfrontReference] = useState('');
  // Xendit QR upfront: set at submit, consumed in onSuccess after the
  // unpaid order exists (the QR amount must be server-derived from it).
  const pendingXenditRef = useRef(null);
  const [qrAttempt, setQrAttempt] = useState(null);
  const [qrStarting, setQrStarting] = useState(false);
  const [xenditCreateError, setXenditCreateError] = useState(null);

  const { mutate: createOrder, loading: creating, error: createError } = useMutation(ordersApi.create, {
    onSuccess: (order) => {
      const xenditChannel = pendingXenditRef.current;
      pendingXenditRef.current = null;
      // Keep date/slot defaults ready for the next delivery order
      const today = shopDate();
      const firstSlot = deliveryConfig?.deliverySlots?.[0] || '';
      setForm({
        ...EMPTY_FORM,
        pickupDate: today,
        pickupSlot: firstSlot,
        returnDate: today,
        returnSlot: firstSlot,
      });
      setErrors({});
      setQuote(null);
      setCustomerSearch('');
      setCustomerResults([]);
      setDuplicateCustomer(null);
      setShowCustomerSearch(false);
      setUpfrontTendered('');
      setUpfrontMethod('cash');
      setUpfrontReference('');
      setXenditCreateError(null);
      if (!xenditChannel) {
        onCreated?.(order);
        onClose?.();
        return;
      }
      // Upfront QR: the order now exists unpaid. Generate its QR first,
      // then hand off — onCreated opens the detail drawer and the QR modal
      // overlays it. On failure the (reset) intake stays open with a clear
      // warning so staff don't re-submit a duplicate order; the unpaid
      // order is already in the list / detail drawer behind this one.
      setQrStarting(true);
      ordersApi
        .createXenditPayment(order.id, { channel: xenditChannel })
        .then((attempt) => {
          onCreated?.(order);
          onClose?.();
          setQrAttempt(attempt);
        })
        .catch((err) => {
          onCreated?.(order);
          setXenditCreateError(
            `Order ${order.claimNo} was created as unpaid, but its payment QR could not be generated: ${err.message} ` +
              'Close this drawer and use "Show payment QR" in the order details, or collect cash/manual payment instead.'
          );
        })
        .finally(() => setQrStarting(false));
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

  // Public delivery config (zones, slots, municipality) for the delivery form
  useEffect(() => {
    if (!open || deliveryConfig) return undefined;
    let cancelled = false;
    catalogApi
      .getPublicInfo()
      .then((info) => {
        if (cancelled) return;
        setDeliveryConfig(info);
        const today = shopDate();
        const firstSlot = info.deliverySlots?.[0] || '';
        setForm((prev) => ({
          ...prev,
          fulfillmentType:
            info.deliveryEnabled === false && prev.fulfillmentType !== 'dropoff'
              ? 'dropoff'
              : prev.fulfillmentType,
          pickupDate: prev.pickupDate || today,
          pickupSlot: prev.pickupSlot || firstSlot,
          returnDate: prev.returnDate || today,
          returnSlot: prev.returnSlot || firstSlot,
        }));
      })
      .catch(() => {
        if (!cancelled) {
          setDeliveryConfig({ deliveryEnabled: false, deliverySlots: [], zones: [] });
          setForm((prev) => ({ ...prev, fulfillmentType: 'dropoff' }));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, deliveryConfig]);

  const legs = getFulfillmentLegs(form.fulfillmentType);
  const pickupFlow = includesPickup(form.fulfillmentType);
  const needsWeight = !pickupFlow;
  const isDeliveryFlow = legs.length > 0;
  const hasPickupLeg = legs.includes('pickup');
  const hasReturnLeg = legs.includes('return');
  const deliveryEnabled = deliveryConfig?.deliveryEnabled !== false;
  const deliverySlots = deliveryConfig?.deliverySlots || [];
  const zones = deliveryConfig?.zones || [];
  const selectedZone = zones.find((z) => z.id === form.deliveryZoneId) || null;
  const deliveryFee = selectedZone ? Number(selectedZone.fee) * legs.length : 0;
  // When the shop has a PSGC delivery municipality, the covered barangay (zone)
  // drives the address's barangay/city/province; staff only adds street/house.
  const municipalityConfigured = Boolean(deliveryConfig?.deliveryMunicipalityCode);
  const coveredZones = zones.filter((z) => z.barangayCode);
  const legacyZones = zones.filter((z) => !z.barangayCode);
  const coveredZoneSelected = municipalityConfigured && Boolean(selectedZone?.barangayCode);
  const addressComponents = form.deliveryAddressState.mode === 'picker'
    ? (form.deliveryAddressState.components || null)
    : null;
  const addressBarangayCode = addressComponents?.barangayCode || '';
  const addressBarangayName = addressComponents?.barangayName || addressBarangayCode;
  const deliveryStreet = addressComponents?.street || '';
  // Standalone street input is shown for the covered/embedded flow at all times
  // (even before picking a barangay), except with a legacy zone — its full
  // AddressPicker already includes the street field.
  const showStandaloneStreet = municipalityConfigured && !(selectedZone && !selectedZone.barangayCode);
  const coveredStreetIssue = showStandaloneStreet && !String(deliveryStreet || '').trim()
    ? 'Enter the street / house / unit no.'
    : null;
  const outsideCoverage = municipalityConfigured
    && !selectedZone
    && Boolean(addressBarangayCode)
    && !coveredZones.some((z) => z.barangayCode === addressBarangayCode);
  const zoneOptions = [...coveredZones, ...legacyZones].map((z) => ({
    value: z.id,
    label: `${z.name} · ${formatPeso(z.fee)}${z.etaText ? ` · ${z.etaText}` : ''}${z.barangayCode ? '' : ' · legacy zone'}`,
  }));

  const weight = Number(form.weightKg);
  const hasWeight = Number.isFinite(weight) && weight > 0;

  // Live completeness for the submit button's greyed (aria-disabled) state
  const customerComplete =
    !!form.customerId || (!!form.walkinGivenName.trim() && !!form.walkinSurname.trim());
  const phoneComplete = !form.walkinPhone.trim() || isValidPhMobile(form.walkinPhone);
  const upfrontTenderedNum = Number(upfrontTendered);
  const paymentTypeComplete = pickupFlow || form.paid !== null;
  const isXenditUpfront = needsWeight && form.paid === true && upfrontMethod === 'xendit';
  const quoteTotal = quote ? Number(quote.total) : null;
  const grandTotal = quoteTotal !== null ? quoteTotal + deliveryFee : null;
  const upfrontComplete =
    pickupFlow ||
    form.paid !== true ||
    upfrontMethod === 'xendit' ||
    (Number.isFinite(upfrontTenderedNum) &&
      upfrontTenderedNum > 0 &&
      (grandTotal === null || upfrontTenderedNum >= grandTotal) &&
      (upfrontMethod === 'cash' || !!upfrontReference.trim()));
  const upfrontChange =
    !pickupFlow && form.paid && grandTotal !== null && upfrontTendered.trim() !== '' && Number.isFinite(upfrontTenderedNum)
      ? upfrontTenderedNum - grandTotal
      : null;
  const deliveryAddressPayload = addressStateToPayload(form.deliveryAddressState);
  const deliveryAddressText = deliveryAddressPayload.address.trim();
  const deliveryAddressIssue = showStandaloneStreet
    ? null
    : validateAddressState(form.deliveryAddressState, { required: true, requireStreet: true });
  const deliveryComplete =
    !isDeliveryFlow ||
    (!deliveryAddressIssue &&
      !coveredStreetIssue &&
      !!deliveryAddressText &&
      !!selectedZone &&
      (!hasPickupLeg || (!!form.pickupDate && !!form.pickupSlot)) &&
      (!hasReturnLeg || (!!form.returnDate && !!form.returnSlot)));
  const formComplete =
    customerComplete &&
    !!form.serviceId &&
    (!needsWeight || hasWeight) &&
    phoneComplete &&
    paymentTypeComplete &&
    upfrontComplete &&
    deliveryComplete;
  const canSubmit = formComplete && !creating && (pickupFlow || !!quote);

  useEffect(() => {
    if (!open || !needsWeight || !hasWeight || !form.serviceId) {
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
  }, [open, needsWeight, weight, hasWeight, form.serviceId, form.rush, form.addonIds, catalog]);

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

  const selectFulfillment = (type) => {
    const typePickupFlow = includesPickup(type);
    setForm((prev) => ({
      ...prev,
      fulfillmentType: type,
      // Pending (pickup) orders are priced after the rider weighs them
      paid: typePickupFlow ? null : prev.paid,
    }));
    setErrors((prev) => ({
      ...prev,
      deliveryAddress: null,
      deliveryStreet: null,
      deliveryZoneId: null,
      pickupDate: null,
      pickupSlot: null,
      returnDate: null,
      returnSlot: null,
      weightKg: null,
      paymentType: null,
      upfrontTendered: null,
      upfrontReference: null,
    }));
  };

  const selectPaymentType = (value) => {
    setField('paid', value);
    if (errors.paymentType) setErrors((prev) => ({ ...prev, paymentType: null }));
  };

  // Upfront fields live in their own state (not `form`), so edits must call
  // their real setters — setField would write into `form` and typing would
  // appear frozen. First edit also selects Paid upfront.
  const handleUpfrontChange = (setter, name, value) => {
    if (form.paid !== true) selectPaymentType(true);
    setter(value);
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

  const buildCoveredComponents = (zone, street = '') => ({
    ...emptyAddressComponents(),
    street,
    regionCode: deliveryConfig?.deliveryRegionCode || '',
    regionName: deliveryConfig?.deliveryRegionName || '',
    provinceCode: deliveryConfig?.deliveryProvinceCode || '',
    provinceName: deliveryConfig?.deliveryProvinceName || '',
    cityCode: deliveryConfig?.deliveryMunicipalityCode || '',
    cityName: deliveryConfig?.deliveryMunicipality || '',
    barangayCode: zone.barangayCode,
    barangayName: zone.name,
  });

  const selectDeliveryZone = (zoneId) => {
    const zone = zones.find((z) => z.id === zoneId) || null;
    setForm((prev) => {
      const prevComponents = prev.deliveryAddressState.mode === 'picker'
        ? (prev.deliveryAddressState.components || null)
        : null;
      const street = prevComponents?.street || '';
      let nextAddress = prev.deliveryAddressState;
      if (zone?.barangayCode) {
        // Covered barangay: its PSGC parts fill region/province/city/barangay.
        nextAddress = { mode: 'picker', components: buildCoveredComponents(zone, street), manualText: '' };
      } else if (zone) {
        // Legacy free-text zone: keep the street, clear directory parts so the
        // full address is entered for this zone.
        nextAddress = prev.deliveryAddressState.mode === 'manual'
          ? prev.deliveryAddressState
          : { mode: 'picker', components: { ...emptyAddressComponents(), street }, manualText: '' };
      }
      return { ...prev, deliveryZoneId: zone ? zone.id : null, deliveryAddressState: nextAddress };
    });
    if (errors.deliveryZoneId || errors.deliveryAddress) {
      setErrors((prev) => ({ ...prev, deliveryZoneId: null, deliveryAddress: null }));
    }
  };

  const setDeliveryStreet = (street) => {
    setForm((prev) => {
      const components = prev.deliveryAddressState.mode === 'picker'
        ? (prev.deliveryAddressState.components || emptyAddressComponents())
        : emptyAddressComponents();
      return {
        ...prev,
        deliveryAddressState: {
          mode: 'picker',
          components: { ...components, street },
          manualText: '',
        },
      };
    });
    if (errors.deliveryAddress || errors.deliveryStreet) {
      setErrors((prev) => ({ ...prev, deliveryAddress: null, deliveryStreet: null }));
    }
  };

  const applyCustomer = (customer) => {
    const prefilled = addressStateFromRecord(customer);
    const matchedZone = municipalityConfigured
      && prefilled.mode === 'picker'
      && prefilled.components?.barangayCode
      ? coveredZones.find((z) => z.barangayCode === prefilled.components.barangayCode) || null
      : null;
    setForm((prev) => {
      const canPrefill = isAddressStateEmpty(prev.deliveryAddressState)
        && (customer.addressComponents || customer.address);
      let nextAddressState = prev.deliveryAddressState;
      if (canPrefill) {
        nextAddressState = matchedZone
          ? {
              mode: 'picker',
              components: buildCoveredComponents(matchedZone, prefilled.components?.street || ''),
              manualText: '',
            }
          : prefilled;
      }
      const nextZoneId = canPrefill && matchedZone ? matchedZone.id : prev.deliveryZoneId;
      return {
        ...prev,
        customerId: customer.id,
        walkinGivenName: customer.givenName || '',
        walkinMiddleName: customer.middleName || '',
        walkinSurname: customer.surname || '',
        walkinPhone: customer.phone ? formatPhPhone(customer.phone) : prev.walkinPhone,
        deliveryAddressState: nextAddressState,
        deliveryZoneId: nextZoneId,
      };
    });
    setDuplicateCustomer(null);
    setCustomerResults([]);
    setShowCustomerSearch(false);
    setErrors((prev) => ({
      ...prev,
      walkinGivenName: null,
      walkinSurname: null,
      walkinPhone: null,
      deliveryAddress: null,
      deliveryZoneId: null,
    }));
  };

  const clearCustomer = () => {
    setForm((prev) => ({
      ...prev,
      customerId: null,
      walkinGivenName: '',
      walkinMiddleName: '',
      walkinSurname: '',
      walkinPhone: '',
    }));
    setDuplicateCustomer(null);
    setShowCustomerSearch(false);
  };

  const searchCustomers = async () => {
    try {
      const data = await customersApi.list({ q: customerSearch.trim(), limit: 10 });
      setCustomerResults(data.customers || (Array.isArray(data) ? data : []));
    } catch {
      setCustomerResults([]);
    }
  };

  const checkPhoneDuplicate = async () => {
    const phone = phoneDigits(form.walkinPhone);
    if (phone.length !== 11 || form.customerId) return;
    try {
      const existing = await customersApi.findByPhone(phone);
      setDuplicateCustomer(existing?.id ? existing : null);
    } catch {
      setDuplicateCustomer(null);
    }
  };

  // Editing any name part detaches a linked existing customer
  const setNameField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value, customerId: null }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: null }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    // Validation
    const nextErrors = {};

    // Customer validation: given + surname required for walk-ins; middle name optional
    if (!form.customerId) {
      if (!form.walkinGivenName.trim()) {
        nextErrors.walkinGivenName = 'Enter the given name.';
      }
      if (!form.walkinSurname.trim()) {
        nextErrors.walkinSurname = 'Enter the surname.';
      }
    }

    // Phone is optional, but when provided it must be an 11-digit PH mobile (09…)
    if (!form.customerId && form.walkinPhone.trim() && !isValidPhMobile(form.walkinPhone)) {
      nextErrors.walkinPhone = 'Enter an 11-digit mobile number (e.g. 0917 000 0000).';
    }

    if (needsWeight && !hasWeight) {
      nextErrors.weightKg = 'Enter a weight greater than 0.';
    }
    if (!form.serviceId) {
      nextErrors.serviceId = 'Select a service.';
    }

    // Fulfillment legs need one address/zone and a date+slot per leg
    if (isDeliveryFlow) {
      if (!deliveryEnabled) {
        nextErrors.fulfillmentType = 'Pickup & delivery is turned off in Settings.';
      }
      if (!selectedZone) {
        nextErrors.deliveryZoneId = municipalityConfigured
          ? 'Select a covered barangay / delivery zone.'
          : 'Select a delivery zone.';
      }
      if (coveredStreetIssue) {
        nextErrors.deliveryStreet = coveredStreetIssue;
      }
      if (deliveryAddressIssue) {
        nextErrors.deliveryAddress = deliveryAddressIssue;
      }
      if (hasPickupLeg) {
        if (!form.pickupDate) nextErrors.pickupDate = 'Choose a pickup date.';
        if (!form.pickupSlot) nextErrors.pickupSlot = 'Choose a pickup time slot.';
      }
      if (hasReturnLeg) {
        if (!form.returnDate) nextErrors.returnDate = 'Choose a delivery date.';
        if (!form.returnSlot) nextErrors.returnSlot = 'Choose a delivery time slot.';
      }
    }

    // Payment type is an explicit required choice for known-price orders
    // (pending pickup orders are priced after the rider records the weight).
    if (!pickupFlow && form.paid === null) {
      nextErrors.paymentType = 'Choose how the customer will pay: upfront or on pickup.';
    }

    // Upfront payment: tendered must cover the total (excess becomes change).
    // Xendit QR upfront needs no tendered/reference — amount comes from the
    // server-created order and payment is verified by webhook.
    if (!pickupFlow && form.paid && upfrontMethod !== 'xendit') {
      if (!upfrontTendered.trim() || !Number.isFinite(upfrontTenderedNum) || upfrontTenderedNum <= 0) {
        nextErrors.upfrontTendered = 'Enter the amount received from the customer.';
      } else if (grandTotal !== null && upfrontTenderedNum < grandTotal) {
        nextErrors.upfrontTendered = `Amount received is short by ${formatPeso(grandTotal - upfrontTenderedNum)} — it must cover the total.`;
      }
      if (upfrontMethod !== 'cash' && !upfrontReference.trim()) {
        nextErrors.upfrontReference = 'Reference is required for non-cash payments.';
      }
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      // Scroll the drawer to the first invalid field (visual order) and focus it
      const fieldOrder = [
        'walkinGivenName', 'walkinSurname', 'walkinPhone',
        'fulfillmentType', 'deliveryStreet', 'deliveryZoneId', 'deliveryAddress',
        'pickupDate', 'pickupSlot', 'returnDate', 'returnSlot',
        'serviceId', 'weightKg', 'paymentType', 'upfrontTendered', 'upfrontReference',
      ];
      const firstInvalid = fieldOrder.find((field) => nextErrors[field]);
      const fieldDomIds = {
        walkinPhone: 'phone',
        paymentType: 'payment-type-upfront',
        deliveryStreet: 'order-address-street',
        deliveryAddress: 'order-address-street',
      };
      const fieldDomId = fieldDomIds[firstInvalid] || firstInvalid;
      const el = fieldDomId && document.getElementById(fieldDomId);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.focus({ preventScroll: true });
      return;
    }

    if (needsWeight && !quote) {
      // Fields are valid but no price preview yet (quote in flight/failed);
      // preserve preview-before-create by guiding back to the pricing inputs
      const el = document.getElementById(form.serviceId ? 'weightKg' : 'serviceId');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.focus({ preventScroll: true });
      return;
    }

    // Prepare order data for v2 API
    const orderData = {
      customerId: form.customerId,
      walkinGivenName: form.walkinGivenName.trim() || null,
      walkinMiddleName: form.walkinMiddleName.trim() || null,
      walkinSurname: form.walkinSurname.trim() || null,
      // Store digits only (no display spaces) so lookups match customer records
      walkinPhone: phoneDigits(form.walkinPhone) || null,
      serviceId: form.serviceId,
      userId: user?.id,
      fulfillmentType: form.fulfillmentType,
      // Pickup orders awaiting the rider's actual weight: no estimate stored
      weightKg: needsWeight ? weight : undefined,
      rush: form.rush,
      addonIds: form.addonIds,
      // Upfront cash is recorded server-side as a real payment row (atomic with
      // the order); the paid flag derives from it, so don't send paid:true here.
      paid: false,
      initialPayment:
        needsWeight && form.paid && upfrontMethod !== 'xendit'
          ? {
              tenderedAmount: upfrontTenderedNum,
              method: upfrontMethod,
              reference: upfrontReference.trim() || null,
            }
          : undefined,
      notes: form.notes.trim(),
    };

    if (isDeliveryFlow) {
      orderData.deliveryAddress = deliveryAddressText;
      orderData.deliveryZoneId = selectedZone.id;
      orderData.deliveryStreet = form.deliveryAddressState.mode === 'manual'
        ? String(form.deliveryAddressState.manualText || '').trim()
        : deliveryStreet.trim();
      orderData.deliveryBarangayCode = form.deliveryAddressState.mode === 'picker'
        ? form.deliveryAddressState.components?.barangayCode || null
        : null;
      if (hasPickupLeg) {
        orderData.pickupDate = form.pickupDate;
        orderData.pickupSlot = form.pickupSlot;
      }
      if (hasReturnLeg) {
        orderData.returnDate = form.returnDate;
        orderData.returnSlot = form.returnSlot;
      }
    }

    pendingXenditRef.current =
      needsWeight && form.paid && upfrontMethod === 'xendit' ? 'QRPH' : null;
    createOrder(orderData);
  };

  return (
    <>
    <Drawer
      open={open}
      onClose={onClose}
      title="New order"
      description={
        pickupFlow
          ? 'Book a pickup, choose the wash, hand back a claim stub.'
          : 'Weigh the bag, pick the service, hand back a stub.'
      }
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
          {xenditCreateError && (
            <p className="rounded-panel border border-warning/30 bg-warning-soft px-3 py-2 text-[12.5px] text-warning" role="alert">
              {xenditCreateError}
            </p>
          )}
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-[11.5px] text-muted">
                {pickupFlow ? 'Delivery fee' : 'Total to collect'}
              </p>
              <p className="tnum font-display text-[22px] leading-tight text-ink">
                {pickupFlow
                  ? isDeliveryFlow
                    ? formatPeso(deliveryFee)
                    : '—'
                  : grandTotal !== null
                    ? formatPeso(grandTotal)
                    : '—'}
              </p>
              {pickupFlow && (
                <p className="text-[11px] text-muted">Laundry price confirmed at pickup</p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" onClick={onClose} disabled={creating || qrStarting}>
                Cancel
              </Button>
              <Button
                type="submit"
                form="intake-form"
                loading={creating || qrStarting}
                disabled={creating || qrStarting}
                aria-disabled={!canSubmit}
                className={canSubmit ? undefined : 'cursor-not-allowed opacity-50'}
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                {isXenditUpfront ? 'Create & show QR' : 'Create & print stub'}
              </Button>
            </div>
          </div>
        </div>
      }
    >
      <form id="intake-form" onSubmit={handleSubmit} className="space-y-6">
        {/* Customer Section */}
        <section aria-labelledby="intake-customer-heading">
          <div className="mb-3 flex items-baseline gap-2">
            <span className="flex h-5 w-5 shrink-0 translate-y-0.5 items-center justify-center rounded-full bg-brand-soft text-[11px] font-bold text-brand">
              1
            </span>
            <h3 id="intake-customer-heading" className="text-[13.5px] font-semibold text-ink">
              Customer
            </h3>
            <span className="text-[12px] text-muted">Who is dropping off?</span>
          </div>
          <div className="space-y-3">
            {form.customerId && (
              <div className="flex items-center justify-between gap-3 rounded-panel border border-brand-line bg-brand-soft px-3.5 py-2.5 text-[13px]">
                <span className="font-medium text-ink">
                  Existing customer:{' '}
                  {[form.walkinGivenName, form.walkinMiddleName, form.walkinSurname].filter(Boolean).join(' ')}
                  {form.walkinPhone ? <span className="text-muted"> · {form.walkinPhone}</span> : null}
                </span>
                <Button type="button" variant="ghost" size="sm" onClick={clearCustomer}>
                  Clear
                </Button>
              </div>
            )}

            {/* Name + phone: required fields first row, optional fields second */}
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Given name"
                name="walkinGivenName"
                value={form.walkinGivenName}
                onChange={(event) => setNameField('walkinGivenName', event.target.value)}
                error={errors.walkinGivenName}
                placeholder="Juan"
                autoFocus
                required
              />
              <Input
                label="Surname"
                name="walkinSurname"
                value={form.walkinSurname}
                onChange={(event) => setNameField('walkinSurname', event.target.value)}
                error={errors.walkinSurname}
                placeholder="Dela Cruz"
                required
              />
              <Input
                label="Middle name (optional)"
                name="walkinMiddleName"
                value={form.walkinMiddleName}
                onChange={(event) => setNameField('walkinMiddleName', event.target.value)}
                placeholder="Santos"
              />
              <Input
                label="Phone (optional)"
                name="phone"
                type="tel"
                inputMode="numeric"
                value={form.walkinPhone}
                onChange={(event) => {
                  setField('walkinPhone', formatPhPhone(event.target.value));
                  if (duplicateCustomer) setDuplicateCustomer(null);
                }}
                onBlur={checkPhoneDuplicate}
                error={errors.walkinPhone}
                placeholder="0917 000 0000"
                helperText="11-digit mobile, e.g. 0917 000 0000."
              />
            </div>
            {duplicateCustomer && !form.customerId && (
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-panel border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-[12.5px] text-warning" role="status">
                <CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  A customer with this phone already exists:{' '}
                  <strong>{duplicateCustomer.fullName}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => applyCustomer(duplicateCustomer)}
                  className="font-medium text-brand hover:underline"
                >
                  Use existing customer
                </button>
              </p>
            )}

            {!form.customerId &&
              (showCustomerSearch ? (
                <div className="space-y-2 rounded-panel border border-dashed border-line px-3.5 py-3">
                  <div className="flex items-end gap-2">
                    <Input
                      label="Existing customer"
                      name="customerSearch"
                      value={customerSearch}
                      onChange={(event) => setCustomerSearch(event.target.value)}
                      placeholder="Search name or phone"
                      className="flex-1"
                    />
                    <Button type="button" variant="secondary" onClick={searchCustomers}>
                      Search
                    </Button>
                  </div>
                  {customerResults.length > 0 && (
                    <ul className="divide-y divide-line rounded-panel border border-line bg-cloth px-3.5 text-[13px]">
                      {customerResults.map((c) => (
                        <li key={c.id}>
                          <button
                            type="button"
                            onClick={() => applyCustomer(c)}
                            className="flex w-full items-center justify-between gap-3 py-2.5 text-left hover:text-brand"
                          >
                            <span className="font-medium text-ink">{c.fullName}</span>
                            <span className="text-muted">{c.phone || ''}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowCustomerSearch(true)}
                  className="w-full rounded-panel border border-dashed border-line px-3.5 py-2.5 text-left text-[12.5px] font-medium text-ink-2 transition-colors hover:border-line-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                >
                  Use an existing customer
                </button>
              ))}
          </div>
        </section>

        {/* Fulfillment & delivery */}
        <section aria-labelledby="intake-fulfillment-heading" className="border-t border-line pt-5">
          <div className="mb-3 flex items-baseline gap-2">
            <span className="flex h-5 w-5 shrink-0 translate-y-0.5 items-center justify-center rounded-full bg-brand-soft text-[11px] font-bold text-brand">
              2
            </span>
            <h3 id="intake-fulfillment-heading" className="text-[13.5px] font-semibold text-ink">
              Fulfillment
            </h3>
            <span className="text-[12px] text-muted">How the laundry comes and goes</span>
          </div>

          <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Fulfillment type">
            {FULFILLMENT_ORDER.map((type) => {
              const meta = FULFILLMENTS[type];
              const disabled = type !== 'dropoff' && !deliveryEnabled;
              const active = form.fulfillmentType === type;
              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={active}
                  disabled={disabled}
                  onClick={() => selectFulfillment(type)}
                  className={cn(
                    'flex w-full items-start justify-between gap-3 rounded-panel border px-3.5 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40',
                    active
                      ? 'border-brand bg-brand-soft'
                      : 'border-line bg-cloth-2/50 hover:border-line-strong',
                    disabled && 'cursor-not-allowed opacity-50'
                  )}
                >
                  <span className="min-w-0">
                    <span
                      className={cn(
                        'flex items-center gap-1.5 text-[13.5px] font-medium',
                        active ? 'text-ink' : 'text-ink-2'
                      )}
                    >
                      {type === 'dropoff' ? (
                        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <Truck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      {meta.label}
                    </span>
                    <span className="mt-1 block text-[12px] leading-snug text-muted">
                      {disabled ? 'Turned off in Settings → Delivery.' : meta.description}
                    </span>
                  </span>
                  {active && <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
          {errors.fulfillmentType && (
            <p className="mt-2 text-[12.5px] text-danger" role="alert">
              {errors.fulfillmentType}
            </p>
          )}

          {isDeliveryFlow && (
            <div className="mt-3 space-y-3 rounded-panel border border-line bg-cloth-2/40 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {municipalityConfigured ? (
                  <>
                    {showStandaloneStreet && (
                      <Input
                        label="Street / house / unit no."
                        id="order-address-street"
                        name="order-addressStreet"
                        value={deliveryStreet}
                        onChange={(event) => setDeliveryStreet(event.target.value)}
                        placeholder="123 Mabini St, Unit 4B"
                        error={errors.deliveryStreet}
                        className="sm:col-span-2"
                        maxLength={200}
                        helperText="Building, house/unit no. and street for the rider — required for delivery orders."
                        required
                      />
                    )}
                    <Select
                      label="Covered barangay / delivery zone"
                      name="deliveryZoneId"
                      value={form.deliveryZoneId ?? ''}
                      onChange={(event) =>
                        selectDeliveryZone(event.target.value ? Number(event.target.value) : null)
                      }
                      options={zoneOptions}
                      placeholder={zones.length ? 'Select covered barangay' : 'No zones configured'}
                      error={errors.deliveryZoneId}
                      helperText={`Covered areas within ${deliveryConfig?.deliveryMunicipality || 'the delivery municipality'} only. Picking a barangay applies its zone fee.`}
                      className="sm:col-span-2"
                      required
                    />
                    {coveredZoneSelected && deliveryAddressText && (
                      <p className="flex items-start gap-1.5 rounded-field border border-dashed border-line bg-cloth-2/40 px-3 py-2 text-[12.5px] leading-snug text-muted sm:col-span-2">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          <span className="font-medium text-ink-2">Delivery address: </span>
                          {deliveryAddressText}
                        </span>
                      </p>
                    )}
                    {selectedZone && !coveredZoneSelected && (
                      <AddressPicker
                        label="Delivery address"
                        idPrefix="order-address"
                        value={form.deliveryAddressState}
                        onChange={(next) => {
                          setForm((prev) => ({ ...prev, deliveryAddressState: next }));
                          if (errors.deliveryAddress) {
                            setErrors((prev) => ({ ...prev, deliveryAddress: null }));
                          }
                        }}
                        error={errors.deliveryAddress}
                        className="sm:col-span-2"
                        helperText="Legacy zone — enter the full address for this zone."
                        required
                      />
                    )}
                    {outsideCoverage && (
                      <p className="flex items-start gap-1.5 rounded-field border border-danger/30 bg-danger-soft px-3 py-2 text-[12.5px] text-danger sm:col-span-2" role="alert">
                        <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          This address is in {addressBarangayName || 'a barangay'} outside{' '}
                          {deliveryConfig?.deliveryMunicipality || 'the delivery municipality'} coverage. Pick a
                          covered barangay or switch to drop-off.
                        </span>
                      </p>
                    )}
                    {selectedZone && (
                      <div className="flex items-end sm:col-span-2">
                        <p className="w-full rounded-field border border-dashed border-line bg-cloth px-3 py-2 text-[12.5px] leading-snug text-muted">
                          {selectedZone.name}
                          {coveredZoneSelected ? ' · auto-selected from barangay' : ' · legacy zone'} ·{' '}
                          {formatPeso(selectedZone.fee)} per leg
                          {legs.length > 1 ? ` · ${legs.length} legs = ${formatPeso(deliveryFee)}` : ''}
                        </p>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <AddressPicker
                      label="Delivery address"
                      idPrefix="order-address"
                      value={form.deliveryAddressState}
                      onChange={(next) => {
                        setForm((prev) => ({ ...prev, deliveryAddressState: next }));
                        if (errors.deliveryAddress) {
                          setErrors((prev) => ({ ...prev, deliveryAddress: null }));
                        }
                      }}
                      error={errors.deliveryAddress}
                      className="sm:col-span-2"
                      required
                    />
                    <Select
                      label="Delivery zone"
                      name="deliveryZoneId"
                      value={form.deliveryZoneId ?? ''}
                      onChange={(event) =>
                        setField('deliveryZoneId', event.target.value ? Number(event.target.value) : null)
                      }
                      options={zones.map((z) => ({
                        value: z.id,
                        label: `${z.name} · ${formatPeso(z.fee)}${z.etaText ? ` · ${z.etaText}` : ''}`,
                      }))}
                      placeholder={zones.length ? 'Select zone' : 'No zones configured'}
                      error={errors.deliveryZoneId}
                      helperText={`Covered areas within ${deliveryConfig?.deliveryMunicipality || 'the municipality'} only.`}
                      required
                    />
                    <div className="flex items-end">
                      <p className="w-full rounded-field border border-dashed border-line bg-cloth px-3 py-2 text-[12.5px] leading-snug text-muted">
                        {selectedZone
                          ? `${formatPeso(selectedZone.fee)} per leg${
                              legs.length > 1 ? ` · ${legs.length} legs = ${formatPeso(deliveryFee)}` : ''
                            }`
                          : 'Fee is the flat zone rate, charged per leg.'}
                      </p>
                    </div>
                  </>
                )}

                {hasPickupLeg && (
                  <>
                    <Input
                      label="Pickup date"
                      name="pickupDate"
                      type="date"
                      min={shopDate()}
                      value={form.pickupDate}
                      onChange={(event) => setField('pickupDate', event.target.value)}
                      error={errors.pickupDate}
                      icon={<CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />}
                      required
                    />
                    <Select
                      label="Pickup time slot"
                      name="pickupSlot"
                      value={form.pickupSlot}
                      onChange={(event) => setField('pickupSlot', event.target.value)}
                      options={deliverySlots.map((slot) => ({ value: slot, label: slot }))}
                      placeholder="Select time slot"
                      error={errors.pickupSlot}
                      required
                    />
                  </>
                )}
                {hasReturnLeg && (
                  <>
                    <Input
                      label={hasPickupLeg ? 'Delivery date (return)' : 'Delivery date'}
                      name="returnDate"
                      type="date"
                      min={shopDate()}
                      value={form.returnDate}
                      onChange={(event) => setField('returnDate', event.target.value)}
                      error={errors.returnDate}
                      icon={<CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />}
                      required
                    />
                    <Select
                      label={hasPickupLeg ? 'Delivery time slot (return)' : 'Delivery time slot'}
                      name="returnSlot"
                      value={form.returnSlot}
                      onChange={(event) => setField('returnSlot', event.target.value)}
                      options={deliverySlots.map((slot) => ({ value: slot, label: slot }))}
                      placeholder="Select time slot"
                      error={errors.returnSlot}
                      required
                    />
                  </>
                )}
              </div>
              {!zones.length && (
                <p className="flex items-start gap-1.5 text-[12px] text-ticket" role="status">
                  <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  No delivery zones yet. Add zones in Settings → Delivery before booking delivery orders.
                </p>
              )}
            </div>
          )}
        </section>

        {/* Service & Weight */}
        <section aria-labelledby="intake-service-heading" className="border-t border-line pt-5">
          <div className="mb-3 flex items-baseline gap-2">
            <span className="flex h-5 w-5 shrink-0 translate-y-0.5 items-center justify-center rounded-full bg-brand-soft text-[11px] font-bold text-brand">
              3
            </span>
            <h3 id="intake-service-heading" className="text-[13.5px] font-semibold text-ink">
              Service &amp; {needsWeight ? 'weight' : 'pickup'}
            </h3>
            <span className="text-[12px] text-muted">The bag and the wash</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Service"
            name="serviceId"
            value={form.serviceId ?? ''}
            onChange={(event) => setField('serviceId', event.target.value ? Number(event.target.value) : null)}
            options={serviceOptions}
            className="sm:col-span-2"
            placeholder="Select service"
            error={errors.serviceId}
            required
          />
          {needsWeight ? (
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
          ) : (
            <div className="rounded-panel border border-dashed border-brand-line bg-brand-soft/40 px-3.5 py-3 sm:col-span-2">
              <p className="text-[12.5px] font-medium text-ink">Weight is recorded at pickup</p>
              <p className="mt-0.5 text-[12px] leading-snug text-muted">
                No estimate at intake. The rider enters the actual weight (kg) at the doorstep; the
                price is then computed from the catalog and the order moves into the wash queue.
              </p>
            </div>
          )}
          </div>
        </section>

        {/* Extras: add-ons + rush/payment options */}
        <section aria-labelledby="intake-extras-heading" className="border-t border-line pt-5">
          <div className="mb-3 flex items-baseline gap-2">
            <span className="flex h-5 w-5 shrink-0 translate-y-0.5 items-center justify-center rounded-full bg-brand-soft text-[11px] font-bold text-brand">
              4
            </span>
            <h3 id="intake-extras-heading" className="text-[13.5px] font-semibold text-ink">
              Extras
            </h3>
            <span className="text-[12px] text-muted">Optional add-ons and payment timing</span>
          </div>
          <fieldset>
            <legend className="mb-2 text-[12px] font-medium text-ink-2">Add-ons</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {addonOptions.map((a) => {
              const checked = form.addonIds.includes(a.id);
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={checked}
                  onClick={() => toggleAddon(a.id)}
                  className={cn(
                    'flex w-full cursor-pointer items-center gap-2.5 rounded-field border px-3 py-2.5 text-left text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40',
                    checked
                      ? 'border-brand bg-brand-soft text-ink'
                      : 'border-line bg-cloth text-ink-2 hover:border-line-strong'
                  )}
                >
                  <span className="flex-1">{a.name}</span>
                  {checked && <Check className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />}
                  <span className={cn('tnum text-[12px]', checked ? 'text-ink-2' : 'text-muted')}>
                    +{formatPeso(a.price)}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

          {/* Options: whole-card toggles, highlighted when selected */}
          <p className="mb-2 mt-4 text-[12px] font-medium text-ink-2">Rush &amp; payment</p>
          <div className="space-y-2" role="group" aria-label="Rush options">
          <button
            type="button"
            aria-pressed={form.rush}
            onClick={() => setField('rush', !form.rush)}
            className={cn(
              'flex w-full items-center justify-between gap-3 rounded-panel border px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40',
              form.rush
                ? 'border-brand bg-brand-soft'
                : 'border-line bg-cloth-2/50 hover:border-line-strong'
            )}
          >
            <span>
              <span
                className={cn(
                  'block text-[13.5px] font-medium',
                  form.rush ? 'text-ink' : 'text-ink-2'
                )}
              >
                Rush / same-day
              </span>
              <span className="mt-0.5 block text-[12px] text-muted">
                {`Adds ${catalog ? Math.round((catalog.rushSurcharge || 0.25) * 100) : 25}% to the base price.`}
              </span>
            </span>
            {form.rush && <Check className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />}
          </button>
          </div>

        {pickupFlow ? (
          <div className="mt-4 rounded-panel border border-line bg-cloth-2/50 px-4 py-3.5">
            <p className="text-[13px] font-medium text-ink">Payment is collected later</p>
            <p className="mt-0.5 text-[12px] leading-snug text-muted">
              No upfront payment for pickup orders. Once the rider records the actual weight at
              pickup, the order is priced and payment can be collected{pickupFlow && legs.includes('return')
                ? ' when the laundry is delivered back'
                : ' when the customer claims the order'}.
            </p>
          </div>
        ) : (
          <>
            <p className="mb-2 mt-4 text-[12px] font-medium text-ink-2">Payment type</p>
            <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Payment type">
              <button
                id="payment-type-upfront"
                type="button"
                aria-pressed={form.paid === true}
                onClick={() => selectPaymentType(true)}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-panel border px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40',
                  form.paid === true
                    ? 'border-brand bg-brand-soft'
                    : 'border-line bg-cloth-2/50 hover:border-line-strong'
                )}
              >
                <span>
                  <span
                    className={cn(
                      'block text-[13.5px] font-medium',
                      form.paid === true ? 'text-ink' : 'text-ink-2'
                    )}
                  >
                    Paid upfront
                  </span>
                  <span className="mt-0.5 block text-[12px] text-muted">
                    Collect payment now at the counter.
                  </span>
                </span>
                {form.paid === true && <Check className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />}
              </button>
              <button
                type="button"
                aria-pressed={form.paid === false}
                onClick={() => selectPaymentType(false)}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-panel border px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40',
                  form.paid === false
                    ? 'border-brand bg-brand-soft'
                    : 'border-line bg-cloth-2/50 hover:border-line-strong'
                )}
              >
                <span>
                  <span
                    className={cn(
                      'block text-[13.5px] font-medium',
                      form.paid === false ? 'text-ink' : 'text-ink-2'
                    )}
                  >
                    {form.fulfillmentType === 'delivery' ? 'Pay on delivery' : 'Pay on pickup'}
                  </span>
                  <span className="mt-0.5 block text-[12px] text-muted">
                    {form.fulfillmentType === 'delivery'
                      ? 'Collect when the laundry is delivered back.'
                      : 'Collect when the customer claims the order.'}
                  </span>
                </span>
                {form.paid === false && <Check className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />}
              </button>
            </div>
            {errors.paymentType && (
              <p className="mt-2 text-[12.5px] text-danger" role="alert">
                {errors.paymentType}
              </p>
            )}

            {form.paid && (
              <div className="mt-2 grid gap-3 rounded-panel border border-brand-line bg-brand-soft/50 px-4 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-medium text-muted">Payment amount</span>
                  <span className="tnum text-[15px] font-semibold text-ink">
                    {grandTotal !== null ? formatPeso(grandTotal) : '—'}
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {upfrontMethod !== 'xendit' && (
                    <Input
                      label={upfrontMethod === 'cash' ? 'Cash received from customer' : 'Amount received'}
                      name="upfrontTendered"
                      type="number"
                      inputMode="decimal"
                      value={upfrontTendered}
                      onChange={(event) =>
                        handleUpfrontChange(setUpfrontTendered, 'upfrontTendered', event.target.value)
                      }
                      error={errors.upfrontTendered}
                      placeholder={grandTotal !== null ? formatPeso(grandTotal) : '0.00'}
                      helperText="Cash handed over — change is calculated from this."
                      required
                    />
                  )}
                  <Select
                    label="Payment method"
                    name="upfrontMethod"
                    value={upfrontMethod}
                    onChange={(event) =>
                      handleUpfrontChange(setUpfrontMethod, 'upfrontMethod', event.target.value)
                    }
                    className={upfrontMethod === 'xendit' ? 'sm:col-span-2' : undefined}
                    options={[
                      { value: 'cash', label: 'Cash' },
                      { value: 'ewallet', label: 'E-wallet (manual)' },
                      { value: 'xendit', label: 'GCash / Maya / QRPh — show QR' },
                      { value: 'bank_transfer', label: 'Bank transfer' },
                      { value: 'card', label: 'Card' },
                      { value: 'other', label: 'Other' },
                    ]}
                  />
                </div>
                {upfrontMethod === 'xendit' ? (
                  <p className="text-[12.5px] leading-relaxed text-ink-2" role="status">
                    After creating the order, a payment QR will be shown for the customer to scan
                    (GCash, Maya, or any QRPh app incl. MariBank). If they don&apos;t pay now, the
                    balance is simply due on pickup.
                  </p>
                ) : (
                  <Input
                    label={upfrontMethod === 'cash' ? 'Reference number (optional)' : 'Reference number'}
                    name="upfrontReference"
                    value={upfrontReference}
                    onChange={(event) =>
                      handleUpfrontChange(setUpfrontReference, 'upfrontReference', event.target.value)
                    }
                    error={errors.upfrontReference}
                    placeholder="Transaction / auth code"
                    required={upfrontMethod !== 'cash'}
                  />
                )}
                {upfrontChange !== null && upfrontTenderedNum > 0 && (
                  <p
                    className={cn(
                      'text-[12.5px] font-medium',
                      upfrontChange >= 0 ? 'text-ready' : 'text-danger'
                    )}
                    role="status"
                  >
                    {upfrontChange >= 0
                      ? `Change to customer: ${formatPeso(upfrontChange)}`
                      : `Short ${formatPeso(-upfrontChange)} — amount received must cover the total.`}
                  </p>
                )}
              </div>
            )}
          </>
        )}
        </section>

        {/* Price Breakdown: directly after the pricing inputs */}
        <div className="rounded-panel border border-line bg-cloth">
          <div className="border-b border-line px-4 py-2.5">
            <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">Price breakdown</p>
          </div>
          {pickupFlow ? (
            <dl className="space-y-1.5 px-4 py-3 text-[13px]">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Laundry service</dt>
                <dd className="text-ink-2">Priced after pickup weigh-in</dd>
              </div>
              {isDeliveryFlow && (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">
                    Delivery fee{legs.length > 1 ? ` (${legs.length} legs)` : ''}
                    {selectedZone ? ` · ${selectedZone.name}` : ''}
                  </dt>
                  <dd className="tnum text-ink">{formatPeso(deliveryFee)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-4 border-t border-line pt-2 text-[14px] font-semibold">
                <dt className="text-ink">Total</dt>
                <dd className="text-ink">Confirmed at pickup</dd>
              </div>
            </dl>
          ) : quote ? (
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
              {isDeliveryFlow && (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">
                    Delivery fee{legs.length > 1 ? ` (${legs.length} legs)` : ''}
                    {selectedZone ? ` · ${selectedZone.name}` : ''}
                  </dt>
                  <dd className="tnum text-ink">{formatPeso(deliveryFee)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-4 border-t border-line pt-2 text-[14px] font-semibold">
                <dt className="text-ink">Total</dt>
                <dd className="tnum text-ink">{formatPeso(grandTotal)}</dd>
              </div>
            </dl>
          ) : (
            <div className="flex items-center gap-2 px-4 py-4 text-[12.5px] text-muted">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Enter a weight and select a service to see the price.
            </div>
          )}
        </div>

        <Input
          label="Notes (optional)"
          name="notes"
          as="textarea"
          rows={2}
          value={form.notes}
          onChange={(event) => setField('notes', event.target.value)}
          placeholder="Delicate items, stains to treat, instructions…"
        />
      </form>
    </Drawer>

    {qrAttempt && (
      <PaymentQrModal
        key={qrAttempt.id}
        attempt={qrAttempt}
        claimNo={qrAttempt.claimNo}
        onClose={() => setQrAttempt(null)}
        onPaid={() => {
          ordersApi
            .get(qrAttempt.orderId)
            .then((fresh) => onCreated?.(fresh))
            .catch(() => {});
        }}
        onSwitchChannel={(channel) =>
          ordersApi
            .createXenditPayment(qrAttempt.orderId, { channel, replacePending: true })
            .then((attempt) => setQrAttempt(attempt))
        }
      />
    )}
    </>
  );
}

export default OrderIntakeDrawer;