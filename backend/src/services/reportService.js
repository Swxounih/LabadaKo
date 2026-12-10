/**
 * Report Service
 * Read-only reporting built on top of the order repository
 */
const Order = require('../models/Order');
const { daysBetween, toLocalDate, DEFAULT_TZ_OFFSET_HOURS } = require('../utils/dates');

function round2(n) {
  return Math.round(n * 100) / 100;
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
        .map((o) => ({ ...o, daysWaiting: daysBetween(o.readyAt, now) }))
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

      for (const o of rows) {
        totalSales += o.total;
        totalKg += o.weightKg;
        if (o.paid) collected += o.total;

        byService[o.serviceType] = byService[o.serviceType] || { count: 0, sales: 0 };
        byService[o.serviceType].count += 1;
        byService[o.serviceType].sales += o.total;
      }

      Object.values(byService).forEach((s) => { s.sales = round2(s.sales); });

      return {
        date,
        orderCount: rows.length,
        totalKg: round2(totalKg),
        totalSales: round2(totalSales),
        collected: round2(collected),
        receivable: round2(totalSales - collected),
        averageOrder: rows.length ? round2(totalSales / rows.length) : 0,
        byService,
        orders: rows,
      };
    },
  };
}

module.exports = { createReportService };