/**
 * Unit tests for the DB-driven pricing utility (node:test, no DB needed).
 * Run: npm test   (from backend/)
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { computePrice, computeChange, billableWeight, round2 } = require('../src/utils/pricing');

test('bills the per-service minimum kg', () => {
  const p = computePrice({ weightKg: 2, ratePerKg: 70, minKg: 3 });
  assert.equal(p.billableKg, 3);
  assert.equal(p.base, 210);
  assert.equal(p.total, 210);
});

test('uses actual weight above the minimum', () => {
  const p = computePrice({ weightKg: 6.5, ratePerKg: 90, minKg: 3 });
  assert.equal(p.billableKg, 6.5);
  assert.equal(p.base, 585);
});

test('honours a lower per-service minimum (e.g. dry_clean minKg=1)', () => {
  const p = computePrice({ weightKg: 2, ratePerKg: 150, minKg: 1 });
  assert.equal(p.billableKg, 2);
  assert.equal(p.base, 300);
});

test('flat add-ons add their price', () => {
  const p = computePrice({
    weightKg: 4,
    ratePerKg: 70,
    minKg: 3,
    addons: [{ code: 'fabric_conditioner', price: 20, type: 'flat' }],
  });
  assert.equal(p.addonTotal, 20);
  assert.equal(p.total, 300);
});

test('percent add-ons are a percentage of the base price', () => {
  const p = computePrice({
    weightKg: 6,
    ratePerKg: 50,
    minKg: 3,
    addons: [{ code: 'rush', price: 25, type: 'percent' }],
  });
  assert.equal(p.base, 300);
  assert.equal(p.addonTotal, 75);
});

test('rush surcharge applies to the base price only', () => {
  const p = computePrice({
    weightKg: 4,
    ratePerKg: 70,
    minKg: 3,
    rush: true,
    addons: [{ code: 'fabric_conditioner', price: 20, type: 'flat' }],
  });
  assert.equal(p.base, 280);
  assert.equal(p.rushFee, 70);
  assert.equal(p.total, 370);
});

test('rejects invalid rates, weights, and add-on prices', () => {
  assert.throws(() => computePrice({ weightKg: 4, ratePerKg: 0 }), /Invalid service rate/);
  assert.throws(() => computePrice({ weightKg: 4 }), /Invalid service rate/);
  assert.throws(() => computePrice({ weightKg: 0, ratePerKg: 50 }), /positive number/);
  assert.throws(() => computePrice({ weightKg: -1, ratePerKg: 50 }), /positive number/);
  assert.throws(
    () => computePrice({ weightKg: 4, ratePerKg: 50, addons: [{ code: 'mystery' }] }),
    /Invalid add-on price/
  );
});

test('rounds money to two decimals', () => {
  const p = computePrice({ weightKg: 3.333, ratePerKg: 33.33, minKg: 3, rush: true });
  assert.equal(p.base, round2(3.333 * 33.33));
  assert.equal(p.total, round2(p.base + p.rushFee));
});

test('billableWeight applies custom floors', () => {
  assert.equal(billableWeight(1), 3);
  assert.equal(billableWeight(1, 1), 1);
  assert.equal(billableWeight(5, 1), 5);
});

test('computeChange returns change and rejects insufficient cash', () => {
  assert.equal(computeChange(375, 500), 125);
  assert.equal(computeChange(375, 375), 0);
  assert.throws(() => computeChange(375, 300), /Insufficient cash/);
});
