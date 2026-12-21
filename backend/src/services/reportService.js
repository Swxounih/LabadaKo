/**
 * Report Service
 * Read-only reporting built on top of the order repository
 */
const Order = require('../models/Order');
const { daysBetween, toLocalDate, addDays, daysApart, DEFAULT_TZ_OFFSET_HOURS } = require('../utils/dates');

function round2(n) {
  return Math.round(n * 100) / 100;
}

/**
 * Summarise a set of orders into report totals.
 * @param {Array} rows - Orders
 * @returns {Object} Totals
 */
function isPriced(order) {
  return order.weightKg !== null && order.weightKg !== undefined;
}

function summarizeRows(rows) {
  let sales = 0;
  let collected = 0;
  let kg = 0;
  let deliveryFees = 0;
  let priced = 0;

  for (const order of rows) {
    // Pending (unweighed) pickup requests have no price yet: excluded from
    // sales totals and average ticket, but still visible in order lists.
    if (!isPriced(order)) continue;
    priced += 1;
    sales += order.total;
    kg += order.weightKg;
    deliveryFees += order.deliveryFee || 0;
    if (order.paid) collected += order.total;
  }

  return {
    orders: rows.length,
    pricedOrders: priced,
    pendingCount: rows.length - priced,
    kg: round2(kg),
    sales: round2(sales),
    collected: round2(collected),
    receivable: round2(sales - collected),
    deliveryFees: round2(deliveryFees),
    avgTicket: priced ? round2(sales / priced) : 0,
  };
}

/**
 * Create report service
 * @param {Object} deps - Dependencies
 * @returns {Object} Report service methods
 */
function createReportService({ orderRepo = Order } = {}) {
  return {
    /**
     * Get unclaimed items report
     * Orders that are ready but not picked up for at least minDays
     * @param {number} minDays - Minimum days waiting (default: 0)
     * @returns {Promise<Array>} Unclaimed orders with days waiting
     */
    async unclaimed(minDays = 0) {
      const readyOrders = await orderRepo.findReady();
      const now = new Date();

      return readyOrders
        .map((o) => ({ ...o, daysWaiting: daysBetween(o.readyAt || o.ready_at, now) }))
        .filter((o) => o.daysWaiting >= minDays);
    },

    /**
     * Get daily sales report
     * @param {string} date - Local date (YYYY-MM-DD)
     * @param {number} offsetHours - Timezone offset (default: 8 for Manila)
     * @returns {Promise<Object>} Daily sales report
     */
    async dailySales(date, offsetHours = DEFAULT_TZ_OFFSET_HOURS) {
      const rows = await orderRepo.findByDate(date, offsetHours);

      const byService = {};
      let totalSales = 0;
      let collected = 0;
      let totalKg = 0;
      let deliveryFees = 0;
      let pricedCount = 0;

      for (const o of rows) {
        if (!isPriced(o)) continue;
        pricedCount += 1;
        totalSales += o.total;
        totalKg += o.weightKg;
        deliveryFees += o.deliveryFee || 0;
        if (o.paid) collected += o.total;

        const svcCode = o.service?.code || o.serviceType || 'unknown';
        byService[svcCode] = byService[svcCode] || { count: 0, sales: 0 };
        byService[svcCode].count += 1;
        byService[svcCode].sales += o.total;
      }

      Object.values(byService).forEach((s) => { s.sales = round2(s.sales); });

      return {
        date,
        orderCount: rows.length,
        pricedOrders: pricedCount,
        pendingCount: rows.length - pricedCount,
        totalKg: round2(totalKg),
        totalSales: round2(totalSales),
        deliveryFees: round2(deliveryFees),
        collected: round2(collected),
        receivable: round2(totalSales - collected),
        averageOrder: pricedCount ? round2(totalSales / pricedCount) : 0,
        byService,
        orders: rows,
      };
    },

    /**
     * Sales report for a date range, with optional previous-period comparison.
     * @param {string} from - Start date (YYYY-MM-DD)
     * @param {string} to - End date (YYYY-MM-DD)
     * @param {Object} [options]
     * @param {boolean} [options.compare=false] - Include the previous period
     * @returns {Promise<Object>} Range report
     */
    async range(from, to, { compare = false } = {}) {
      const rows = await orderRepo.findBetween(from, to);

      const byService = {};
      const byDay = {};
      const dayCount = daysApart(from, to) + 1;

      for (let i = 0; i < dayCount; i += 1) {
        byDay[addDays(from, i)] = {
          date: addDays(from, i), orders: 0, kg: 0, sales: 0, collected: 0, deliveryFees: 0,
        };
      }

      for (const order of rows) {
        const day = toLocalDate(order.createdAt, DEFAULT_TZ_OFFSET_HOURS);
        if (byDay[day]) byDay[day].orders += 1;
        if (!isPriced(order)) continue;

        const svcCode = order.service?.code || order.serviceType || 'unknown';
        const service = byService[svcCode] ||= { count: 0, kg: 0, sales: 0 };
        service.count += 1;
        service.kg = round2(service.kg + order.weightKg);
        service.sales = round2(service.sales + order.total);

        if (byDay[day]) {
          byDay[day].kg = round2(byDay[day].kg + order.weightKg);
          byDay[day].sales = round2(byDay[day].sales + order.total);
          byDay[day].deliveryFees = round2(byDay[day].deliveryFees + (order.deliveryFee || 0));
          if (order.paid) byDay[day].collected = round2(byDay[day].collected + order.total);
        }
      }

      const summary = summarizeRows(rows);
      let previous = null;

      if (compare) {
        const span = daysApart(from, to) + 1;
        const previousTo = addDays(from, -1);
        const previousFrom = addDays(previousTo, -(span - 1));
        const previousRows = await orderRepo.findBetween(previousFrom, previousTo);
        previous = { ...summarizeRows(previousRows), from: previousFrom, to: previousTo };
      }

      return {
        from,
        to,
        generatedAt: new Date().toISOString(),
        summary,
        previous,
        paidSplit: {
          collected: summary.collected,
          receivable: summary.receivable,
        },
        byService,
        byDay: Object.values(byDay).sort((a, b) => a.date.localeCompare(b.date)),
      };
    },
  };
}

module.exports = { createReportService };