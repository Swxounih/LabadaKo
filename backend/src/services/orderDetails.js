/**
 * Attach history, addons, payments, total paid amount, and delivery legs
 * to an order object (shared by orderService and deliveryService).
 */
const Order = require('../models/Order');
const Delivery = require('../models/Delivery');
const { round2 } = require('../utils/pricing');

async function attachOrderDetails(order) {
  if (!order) return null;
  const [history, addons, payments, deliveries] = await Promise.all([
    Order.getOrderStatusHistory(order.id),
    Order.getOrderAddons(order.id),
    Order.getOrderPayments(order.id),
    Delivery.listByOrder(order.id),
  ]);
  const paidAmount = round2(payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0));
  return { ...order, history, addons, payments, deliveries, paidAmount };
}

module.exports = { attachOrderDetails };
