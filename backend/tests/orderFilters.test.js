/**
 * Unit tests for validateOrderFilters (node:test, no DB needed).
 * Regression coverage for the Orders redesign: the 'active'/'all' status
 * scopes, the 'priority' sort, and the from/to date range must pass
 * validation, while genuinely invalid values are still rejected.
 * Run: npm test   (from backend/)
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateOrderFilters } = require('../src/middleware/validate');

function run(query) {
  let errorArg = null;
  let nextCalled = false;
  validateOrderFilters({ query }, {}, (err) => {
    nextCalled = true;
    errorArg = err || null;
  });
  return { passed: nextCalled && !errorArg, error: errorArg };
}

test('accepts the redesigned defaults: status=active, sort=priority', () => {
  const { passed, error } = run({ status: 'active', sort: 'priority', page: '1', limit: '24' });
  assert.equal(error, null);
  assert.equal(passed, true);
});

test('accepts status=all and the explicit shop-floor sorts', () => {
  for (const status of ['all', 'received', 'washing', 'ready', 'claimed']) {
    assert.equal(run({ status }).passed, true, `status=${status} should pass`);
  }
  for (const sort of ['priority', 'newest', 'oldest', 'waiting']) {
    assert.equal(run({ sort }).passed, true, `sort=${sort} should pass`);
  }
});

test('accepts an inclusive YYYY-MM-DD from/to range', () => {
  assert.equal(run({ from: '2026-12-01', to: '2026-12-12' }).passed, true);
  assert.equal(run({ from: '2026-12-01' }).passed, true);
});

test('rejects invalid status, sort, and date values', () => {
  assert.equal(run({ status: 'bogus' }).passed, false);
  assert.equal(run({ sort: 'bogus' }).passed, false);
  assert.equal(run({ from: '12/01/2026' }).passed, false);
  assert.equal(run({ to: 'not-a-date' }).passed, false);
  assert.equal(run({ paid: 'maybe' }).passed, false);
});

test('passes with no query params at all', () => {
  assert.equal(run({}).passed, true);
});
