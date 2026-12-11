/**
 * Xendit payment unit tests (no DB, no network — fakes injected).
 * Run: npm test  (node --test)
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  buildPaymentRequestBody,
  extractQrAction,
  mapPaymentRequestStatus,
  mapWebhookEvent,
  verifyWebhookToken,
  detectTestMode,
  normalizeChannel,
} = require('../src/services/xenditClient');
const { createXenditPaymentService } = require('../src/services/xenditPaymentService');

describe('xenditClient helpers', () => {
  it('maps client channel names to Xendit channel codes', () => {
    assert.equal(normalizeChannel('gcash'), 'GCASH');
    assert.equal(normalizeChannel('MAYA'), 'PAYMAYA');
    assert.equal(normalizeChannel('paymaya'), 'PAYMAYA');
    assert.equal(normalizeChannel('QRPH'), 'QRPH');
    assert.throws(() => normalizeChannel('MARIBANK'), /channel must be one of/);
    assert.throws(() => normalizeChannel(''), /channel must be one of/);
  });

  it('builds a GCash PAY request with return URLs', () => {
    const body = buildPaymentRequestBody({
      referenceId: 'labadako_1_abc',
      amount: 470,
      channelCode: 'GCASH',
      claimNo: 'LS-20261212-0001',
      orderId: 1,
      successReturnUrl: 'http://localhost:5173/payment-result?status=success',
      failureReturnUrl: 'http://localhost:5173/payment-result?status=failed',
    });
    assert.equal(body.type, 'PAY');
    assert.equal(body.country, 'PH');
    assert.equal(body.currency, 'PHP');
    assert.equal(body.request_amount, 470);
    assert.equal(body.channel_code, 'GCASH');
    assert.equal(body.channel_properties.success_return_url, 'http://localhost:5173/payment-result?status=success');
    assert.equal(body.metadata.order_id, '1');
  });

  it('includes cancel_return_url for PAYMAYA (required by Xendit)', () => {
    const body = buildPaymentRequestBody({
      referenceId: 'r2',
      amount: 120,
      channelCode: 'PAYMAYA',
      successReturnUrl: 'https://example.com/ok',
      failureReturnUrl: 'https://example.com/fail',
    });
    assert.equal(body.channel_code, 'PAYMAYA');
    assert.equal(body.channel_properties.cancel_return_url, 'https://example.com/fail');
  });

  it('omits return URLs for QRPh (in-app present-to-customer flow)', () => {
    const body = buildPaymentRequestBody({
      referenceId: 'r1',
      amount: 100,
      channelCode: 'QRPH',
      successReturnUrl: 'https://example.com/ok',
    });
    assert.equal(body.channel_code, 'QRPH');
    assert.equal(body.channel_properties.success_return_url, undefined);
  });

  it('extracts redirect and present-to-customer actions', () => {
    assert.deepEqual(
      extractQrAction({ actions: [{ type: 'REDIRECT_CUSTOMER', descriptor: 'WEB_URL', value: 'https://xendit.co/ph/gcash/abc' }] }),
      { type: 'REDIRECT_CUSTOMER', descriptor: 'WEB_URL', value: 'https://xendit.co/ph/gcash/abc' }
    );
    assert.deepEqual(
      extractQrAction({ actions: [{ type: 'PRESENT_TO_CUSTOMER', descriptor: 'QR_STRING', value: '0002010102…' }] }),
      { type: 'PRESENT_TO_CUSTOMER', descriptor: 'QR_STRING', value: '0002010102…' }
    );
    assert.throws(() => extractQrAction({ actions: [] }), /did not return/);
    assert.throws(() => extractQrAction({}), /did not return/);
  });

  it('maps payment-request statuses', () => {
    assert.equal(mapPaymentRequestStatus({ status: 'REQUIRES_ACTION' }).status, 'pending');
    assert.deepEqual(
      mapPaymentRequestStatus({ status: 'SUCCEEDED', latest_payment_id: 'py-1' }),
      { status: 'succeeded', paymentId: 'py-1', failureCode: null }
    );
    assert.equal(
      mapPaymentRequestStatus({ status: 'REQUIRES_ACTION', latest_payment: { status: 'SUCCEEDED', payment_id: 'py-2' } }).status,
      'succeeded'
    );
    assert.equal(mapPaymentRequestStatus({ status: 'FAILED', failure_code: 'INSUFFICIENT_BALANCE' }).failureCode, 'INSUFFICIENT_BALANCE');
    assert.equal(mapPaymentRequestStatus({ status: 'EXPIRED' }).status, 'expired');
  });

  it('maps webhook events', () => {
    const capture = mapWebhookEvent({
      event: 'payment.capture',
      data: { payment_id: 'py-9', reference_id: 'r9', payment_request_id: 'pr-9', request_amount: 470, currency: 'PHP', channel_code: 'GCASH', status: 'SUCCEEDED' },
    });
    assert.equal(capture.kind, 'succeeded');
    assert.equal(capture.paymentId, 'py-9');

    const failure = mapWebhookEvent({
      event: 'payment.failure',
      data: { reference_id: 'r9', status: 'FAILED', failure_code: 'USER_DECLINED_PAYMENT' },
    });
    assert.equal(failure.kind, 'failed');
    assert.equal(failure.failureCode, 'USER_DECLINED_PAYMENT');

    const auth = mapWebhookEvent({ event: 'payment.authorization', data: { reference_id: 'r9', status: 'AUTHORIZED' } });
    assert.equal(auth.kind, 'pending');
  });

  it('verifies webhook tokens in constant time fashion', () => {
    assert.equal(verifyWebhookToken('tok123', 'tok123'), true);
    assert.equal(verifyWebhookToken('tok124', 'tok123'), false);
    assert.equal(verifyWebhookToken('short', 'tok123'), false);
    assert.equal(verifyWebhookToken('', 'tok123'), false);
    assert.equal(verifyWebhookToken('tok123', ''), false);
    assert.equal(verifyWebhookToken(null, 'tok123'), false);
  });

  it('detects test mode from env override then key shape', () => {
    assert.equal(detectTestMode('xnd_live_whatever', 'test'), true);
    assert.equal(detectTestMode('xnd_development_abc', 'live'), false);
    assert.equal(detectTestMode('xnd_development_abc', ''), true);
    assert.equal(detectTestMode('xnd_public_live_abc', ''), false);
    assert.equal(detectTestMode('', ''), false);
  });
});

// ---- Service behavior with fakes -------------------------------------------

function makeService(overrides = {}) {
  const state = {
    order: { id: 42, claimNo: 'LS-20261212-0042', total: 470, paid: false },
    payments: [],
    attempts: [],
    nextAttemptId: 1,
    settleCalls: [],
    publishCalls: [],
    clientCreateCalls: [],
    clientGetCalls: 0,
    ...overrides.state,
  };

  const orderModel = {
    async findById(id) {
      return Number(id) === state.order.id ? state.order : null;
    },
    async getOrderPayments() {
      return state.payments;
    },
  };

  const attemptModel = {
    async createAttempt(data) {
      const attempt = {
        id: state.nextAttemptId++,
        orderId: data.orderId,
        channelCode: data.channelCode,
        referenceId: data.referenceId,
        providerPaymentRequestId: null,
        providerPaymentId: null,
        amount: data.amount,
        currency: 'PHP',
        status: 'pending',
        qrPayload: null,
        qrActionType: null,
        failureCode: null,
        initiatedBy: data.initiatedBy,
        paymentId: null,
        expiresAt: data.expiresAt,
        settledAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      state.attempts.push(attempt);
      return attempt;
    },
    async findById(id) {
      return state.attempts.find((a) => a.id === Number(id)) || null;
    },
    async findByReferenceId(ref) {
      return state.attempts.find((a) => a.referenceId === ref) || null;
    },
    async findByPaymentRequestId(prId) {
      return state.attempts.find((a) => a.providerPaymentRequestId === prId) || null;
    },
    async findLatestByOrderId(orderId) {
      const mine = state.attempts.filter((a) => a.orderId === Number(orderId));
      return mine[mine.length - 1] || null;
    },
    async findPendingByOrderId(orderId) {
      const mine = state.attempts.filter((a) => a.orderId === Number(orderId) && a.status === 'pending');
      return mine[mine.length - 1] || null;
    },
    async updateProviderInfo(id, info) {
      const attempt = state.attempts.find((a) => a.id === id);
      attempt.providerPaymentRequestId = info.providerPaymentRequestId;
      attempt.qrPayload = info.qrPayload;
      attempt.qrActionType = info.qrActionType;
      return attempt;
    },
    async markTerminal(id, { status, failureCode }) {
      const attempt = state.attempts.find((a) => a.id === id);
      if (!attempt || attempt.status !== 'pending') return false;
      attempt.status = status;
      attempt.failureCode = failureCode || null;
      return true;
    },
    async settleAttempt(id, { providerPaymentId }) {
      state.settleCalls.push({ id, providerPaymentId });
      const attempt = state.attempts.find((a) => a.id === id);
      if (attempt.status === 'succeeded') {
        return { attempt, paymentId: attempt.paymentId, alreadySettled: true, alreadyTerminal: false };
      }
      attempt.status = 'succeeded';
      attempt.providerPaymentId = providerPaymentId;
      attempt.paymentId = 99;
      return { attempt, paymentId: 99, alreadySettled: false, alreadyTerminal: false };
    },
  };

  const xendit = {
    isConfigured: () => true,
    isTestMode: () => true,
    async createPaymentRequest(params) {
      state.clientCreateCalls.push(params);
      return {
        paymentRequestId: 'pr-test-1',
        status: 'REQUIRES_ACTION',
        action: {
          type: params.channelCode === 'QRPH' ? 'PRESENT_TO_CUSTOMER' : 'REDIRECT_CUSTOMER',
          descriptor: params.channelCode === 'QRPH' ? 'QR_STRING' : 'WEB_URL',
          value: params.channelCode === 'QRPH' ? 'QR_STRING_VALUE' : 'https://xendit.co/redirect/abc',
        },
      };
    },
    async getPaymentRequest() {
      state.clientGetCalls += 1;
      return {
        status: 'SUCCEEDED',
        latest_payment_id: 'py-polled-1',
        request_amount: state.order.total,
      };
    },
    async simulatePaymentRequest() {
      return { status: 'PENDING' };
    },
    async cancelPaymentRequest() {
      return {};
    },
    ...overrides.xendit,
  };

  const service = createXenditPaymentService({
    orderModel,
    attemptModel,
    xendit,
    getDetailedOrder: async (id) => ({ id }),
    publish: (order) => state.publishCalls.push(order),
  });

  return { service, state };
}

describe('xenditPaymentService', () => {
  it('creates a QRPH attempt with the server-derived remaining balance (client amount ignored)', async () => {
    const { service, state } = makeService();
    const attempt = await service.createPaymentRequest({
      orderId: 42,
      channel: 'QRPH',
      initiatedBy: 7,
      amount: 1, // must be ignored
    });
    assert.equal(attempt.amount, 470);
    assert.equal(attempt.channelCode, 'QRPH');
    assert.equal(attempt.channel, 'QRPH');
    assert.equal(attempt.qrPayload, 'QR_STRING_VALUE');
    assert.equal(state.clientCreateCalls[0].amount, 470);
    assert.equal(state.clientCreateCalls[0].channelCode, 'QRPH');
  });

  it('reuses a pending attempt instead of creating a duplicate Xendit request', async () => {
    const { service, state } = makeService();
    const first = await service.createPaymentRequest({ orderId: 42, channel: 'GCASH', initiatedBy: 7 });
    const second = await service.createPaymentRequest({ orderId: 42, channel: 'GCASH', initiatedBy: 7 });
    assert.equal(second.id, first.id);
    assert.equal(second.reused, true);
    assert.equal(state.clientCreateCalls.length, 1);
  });

  it('rejects attempts for fully-paid orders and unknown channels', async () => {
    const { service, state } = makeService();
    state.order.paid = true;
    await assert.rejects(
      () => service.createPaymentRequest({ orderId: 42, channel: 'GCASH', initiatedBy: 7 }),
      /already fully paid/
    );
    state.order.paid = false;
    await assert.rejects(
      () => service.createPaymentRequest({ orderId: 42, channel: 'MARIBANK', initiatedBy: 7 }),
      /channel must be one of/
    );
  });

  it('webhook capture settles once; duplicate webhook is a no-op settle', async () => {
    const { service, state } = makeService();
    const attempt = await service.createPaymentRequest({ orderId: 42, channel: 'GCASH', initiatedBy: 7 });
    const payload = {
      event: 'payment.capture',
      data: {
        payment_id: 'py-1',
        reference_id: attempt.referenceId,
        payment_request_id: 'pr-test-1',
        request_amount: 470,
        currency: 'PHP',
        channel_code: 'GCASH',
        status: 'SUCCEEDED',
      },
    };
    const r1 = await service.handleWebhook(payload);
    assert.equal(r1.settled, true);
    assert.equal(r1.alreadySettled, false);
    const r2 = await service.handleWebhook(payload);
    assert.equal(r2.alreadySettled, true);
    assert.equal(state.publishCalls.length, 1); // published only on first settle
  });

  it('webhook with amount mismatch does not settle', async () => {
    const { service, state } = makeService();
    const attempt = await service.createPaymentRequest({ orderId: 42, channel: 'GCASH', initiatedBy: 7 });
    const result = await service.handleWebhook({
      event: 'payment.capture',
      data: {
        payment_id: 'py-1',
        reference_id: attempt.referenceId,
        request_amount: 1,
        currency: 'PHP',
        status: 'SUCCEEDED',
      },
    });
    assert.equal(result.mismatch, true);
    assert.equal(state.settleCalls.length, 0);
    assert.equal(state.attempts[0].status, 'pending');
  });

  it('status polling reconciles a succeeded remote payment (localhost/no-webhook path)', async () => {
    const { service, state } = makeService();
    const attempt = await service.createPaymentRequest({ orderId: 42, channel: 'MAYA', initiatedBy: 7 });
    assert.equal(attempt.channelCode, 'PAYMAYA');

    const status = await service.getPaymentStatus({ orderId: 42, attemptId: attempt.id });
    assert.equal(status.status, 'succeeded');
    assert.equal(status.providerPaymentId, 'py-polled-1');
    assert.equal(state.clientGetCalls >= 1, true);
    assert.equal(state.publishCalls.length, 1);
  });

  it('simulate is rejected for redirect channels (GCash/Maya use the redirect simulator)', async () => {
    const { service } = makeService();
    const attempt = await service.createPaymentRequest({ orderId: 42, channel: 'GCASH', initiatedBy: 7 });
    await assert.rejects(
      () => service.simulatePayment({ orderId: 42, attemptId: attempt.id }),
      /only supported for QRPh/
    );
  });

  it('simulate is rejected when not in test mode', async () => {
    const { service } = makeService({
      xendit: {
        isTestMode: () => false,
      },
    });
    await assert.rejects(
      () => service.simulatePayment({ orderId: 42, attemptId: 1 }),
      /test keys/
    );
  });
});
