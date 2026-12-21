/**
 * Unit tests for the pickup & delivery domain rules + public tracking whitelist
 * (node:test, no DB needed).
 * Run: npm test   (from backend/)
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  FULFILLMENT_TYPES,
  DELIVERY_STATUSES,
  legsForFulfillment,
  includesPickup,
  includesReturn,
  isValidFulfillmentType,
  isValidDeliveryTransition,
  isActiveDeliveryStatus,
  computeLegFee,
  computeDeliveryFee,
  isValidSlot,
} = require('../src/utils/delivery');
const { toPublicStatus, toPublicDelivery } = require('../src/controllers/trackController');

test('fulfillment types map to the right legs', () => {
  assert.deepEqual(legsForFulfillment('dropoff'), []);
  assert.deepEqual(legsForFulfillment('pickup'), ['pickup']);
  assert.deepEqual(legsForFulfillment('delivery'), ['return']);
  assert.deepEqual(legsForFulfillment('pickup_and_delivery'), ['pickup', 'return']);
  assert.deepEqual(legsForFulfillment('unknown'), []);
});

test('pickup flow helpers mirror the leg list', () => {
  assert.equal(includesPickup('pickup'), true);
  assert.equal(includesPickup('pickup_and_delivery'), true);
  assert.equal(includesPickup('delivery'), false);
  assert.equal(includesPickup('dropoff'), false);
  assert.equal(includesReturn('delivery'), true);
  assert.equal(includesReturn('pickup_and_delivery'), true);
  assert.equal(includesReturn('pickup'), false);
});

test('fulfillment type validation accepts only the four known types', () => {
  for (const type of FULFILLMENT_TYPES) {
    assert.equal(isValidFulfillmentType(type), true, `${type} should be valid`);
  }
  assert.equal(isValidFulfillmentType('courier'), false);
  assert.equal(isValidFulfillmentType(''), false);
  assert.equal(isValidFulfillmentType(undefined), false);
});

test('delivery fee is charged per leg (flat zone fee)', () => {
  assert.deepEqual(computeDeliveryFee({ zoneFee: 50, fulfillmentType: 'dropoff' }), {
    legs: [],
    perLegFee: 0,
    totalFee: 0,
  });
  assert.equal(computeDeliveryFee({ zoneFee: 50, fulfillmentType: 'pickup' }).totalFee, 50);
  assert.equal(computeDeliveryFee({ zoneFee: 50, fulfillmentType: 'delivery' }).totalFee, 50);
  assert.deepEqual(computeDeliveryFee({ zoneFee: 50, fulfillmentType: 'pickup_and_delivery' }), {
    legs: ['pickup', 'return'],
    perLegFee: 50,
    totalFee: 100,
  });
  // Decimal fees round to centavos
  assert.equal(computeDeliveryFee({ zoneFee: 49.995, fulfillmentType: 'pickup_and_delivery' }).totalFee, 100);
});

test('computeLegFee rejects negative and non-numeric fees', () => {
  assert.equal(computeLegFee('50'), 50);
  assert.equal(computeLegFee(0), 0);
  assert.throws(() => computeLegFee(-1));
  assert.throws(() => computeLegFee('free'));
  assert.throws(() => computeLegFee(Infinity));
});

test('delivery status machine allows only the documented transitions', () => {
  const allowed = [
    ['scheduled', 'assigned'],
    ['scheduled', 'cancelled'],
    ['assigned', 'out_for_delivery'],
    ['assigned', 'scheduled'],
    ['assigned', 'cancelled'],
    ['out_for_delivery', 'delivered'],
    ['out_for_delivery', 'failed'],
    ['failed', 'assigned'],
    ['failed', 'cancelled'],
  ];
  for (const [from, to] of allowed) {
    assert.equal(isValidDeliveryTransition(from, to), true, `${from} -> ${to} should be allowed`);
  }

  const denied = [
    ['scheduled', 'out_for_delivery'],
    ['scheduled', 'delivered'],
    ['assigned', 'delivered'],
    ['assigned', 'failed'],
    ['out_for_delivery', 'cancelled'],
    ['out_for_delivery', 'assigned'],
    ['delivered', 'cancelled'],
    ['delivered', 'failed'],
    ['cancelled', 'scheduled'],
    ['cancelled', 'assigned'],
    ['unknown', 'assigned'],
  ];
  for (const [from, to] of denied) {
    assert.equal(isValidDeliveryTransition(from, to), false, `${from} -> ${to} should be denied`);
  }

  // Terminal statuses never transition anywhere
  for (const terminal of ['delivered', 'cancelled']) {
    for (const to of DELIVERY_STATUSES) {
      assert.equal(isValidDeliveryTransition(terminal, to), false);
    }
  }
});

test('active delivery statuses are scheduled, assigned, and out_for_delivery', () => {
  assert.equal(isActiveDeliveryStatus('scheduled'), true);
  assert.equal(isActiveDeliveryStatus('assigned'), true);
  assert.equal(isActiveDeliveryStatus('out_for_delivery'), true);
  assert.equal(isActiveDeliveryStatus('delivered'), false);
  assert.equal(isActiveDeliveryStatus('failed'), false);
  assert.equal(isActiveDeliveryStatus('cancelled'), false);
});

test('delivery slots must come from the configured list', () => {
  const slots = ['8:00 AM - 12:00 PM', '1:00 PM - 5:00 PM'];
  assert.equal(isValidSlot('8:00 AM - 12:00 PM', slots), true);
  assert.equal(isValidSlot('9:00 PM - 10:00 PM', slots), false);
  assert.equal(isValidSlot('', slots), false);
  assert.equal(isValidSlot('8:00 AM - 12:00 PM', null), false);
  assert.equal(isValidSlot(null, slots), false);
});

test('public tracking payload is strictly whitelisted (no staff/customer leaks)', () => {
  const publicOrder = toPublicStatus({
    id: 42,
    claimNo: 'LS-20261218-0001',
    status: 'ready',
    fulfillmentType: 'pickup_and_delivery',
    weightKg: 4.5,
    base: 270,
    addonTotal: 0,
    rushFee: 0,
    deliveryFee: 100,
    total: 370,
    paid: false,
    createdAt: '2026-12-18T01:00:00.000Z',
    readyAt: '2026-12-18T05:00:00.000Z',
    claimedAt: null,
    notes: 'Gate code 1234',
    createdBy: 7,
    customer: { id: 3, fullName: 'Maria Santos', phone: '09171234567', email: 'maria@example.com' },
    service: { id: 1, code: 'wash_dry_fold', name: 'Wash, Dry & Fold', pricePerKg: 70, minKg: 3 },
    history: [{ status: 'received', changedAt: '2026-12-18T01:00:00.000Z', changedBy: 7, note: 'staff note' }],
    deliveries: [
      {
        id: 9,
        orderId: 42,
        kind: 'pickup',
        status: 'delivered',
        address: '123 Mabini St, Brgy. San Roque',
        zoneId: 2,
        zoneName: 'Zone 1',
        zoneEta: '2-3 days',
        fee: 50,
        scheduledDate: '2026-12-18T00:00:00.000Z',
        slotLabel: '8:00 AM - 12:00 PM',
        assignedTo: 5,
        createdBy: 7,
        failureReason: null,
        dispatchedAt: '2026-12-18T02:00:00.000Z',
        deliveredAt: '2026-12-18T03:00:00.000Z',
        rider: { id: 5, username: 'rider1', fullName: 'Juan Rider', phone: '09170000000', active: true },
        events: [
          { id: 1, status: 'delivered', changedAt: '2026-12-18T03:00:00.000Z', changedBy: 5, note: 'Weight 4.5 kg' },
        ],
      },
    ],
  });

  assert.deepEqual(
    Object.keys(publicOrder).sort(),
    [
      'addonTotal',
      'base',
      'claimNo',
      'claimedAt',
      'createdAt',
      'customerName',
      'deliveries',
      'deliveryFee',
      'fulfillmentType',
      'paid',
      'pricePending',
      'readyAt',
      'rushFee',
      'serviceType',
      'status',
      'total',
      'weightKg',
    ]
  );
  // Customer first name only — no surname/phone/email
  assert.equal(publicOrder.customerName, 'Maria');
  // Service name only — no internal rate/minimum
  assert.equal(publicOrder.serviceType, 'Wash, Dry & Fold');
  assert.equal(publicOrder.pricePending, false);

  const leg = publicOrder.deliveries[0];
  assert.deepEqual(
    Object.keys(leg).sort(),
    [
      'deliveredAt',
      'dispatchedAt',
      'events',
      'fee',
      'kind',
      'riderName',
      'riderPhone',
      'scheduledDate',
      'slotLabel',
      'status',
      'zoneEta',
      'zoneName',
    ]
  );
  // Address is never exposed on public tracking; rider username/ids are not either
  assert.equal(leg.address, undefined);
  assert.equal(leg.riderName, 'Juan Rider');
  assert.equal(leg.riderPhone, '09170000000');
  assert.deepEqual(Object.keys(leg.events[0]).sort(), ['changedAt', 'status']);
});

test('public tracking marks unweighed pickup orders as price pending', () => {
  const publicOrder = toPublicStatus({
    claimNo: 'LS-20261218-0002',
    status: 'received',
    fulfillmentType: 'pickup',
    weightKg: null,
    base: 0,
    addonTotal: 0,
    rushFee: 0,
    deliveryFee: 50,
    total: 0,
    paid: false,
    createdAt: '2026-12-18T01:00:00.000Z',
    customer: null,
    service: null,
    deliveries: [],
  });
  assert.equal(publicOrder.pricePending, true);
  assert.equal(publicOrder.customerName, 'Customer');
  assert.equal(publicOrder.serviceType, 'Service');
  assert.deepEqual(publicOrder.deliveries, []);
});

test('toPublicDelivery tolerates missing rider and events', () => {
  const leg = toPublicDelivery({
    kind: 'return',
    status: 'scheduled',
    scheduledDate: '2026-12-19T00:00:00.000Z',
    slotLabel: '1:00 PM - 5:00 PM',
    fee: 50,
  });
  assert.equal(leg.riderName, null);
  assert.equal(leg.riderPhone, null);
  assert.equal(leg.zoneName, null);
  assert.equal(leg.zoneEta, null);
  assert.deepEqual(leg.events, []);
});
