/**
 * Xendit Payments API v3 client (raw fetch — no SDK dependency).
 *
 * Channels used by LabadaKo POS:
 *  - GCASH   (redirect flow: actions[REDIRECT_CUSTOMER] URL is QR-encoded by staff UI)
 *  - PAYMAYA (redirect flow, same)
 *  - QRPH    (present-to-customer: actions[PRESENT_TO_CUSTOMER] QR string,
 *             scannable from GCash / Maya / MariBank apps)
 *
 * The secret key and webhook token are server-only env vars; this module is
 * the only place they are read.
 */
const crypto = require('crypto');
const { AppError, badRequest } = require('../middleware/errorHandler');

const CHANNEL_CODES = {
  GCASH: 'GCASH',
  MAYA: 'PAYMAYA',
  PAYMAYA: 'PAYMAYA',
  QRPH: 'QRPH',
};

/** Client-facing channel input -> Xendit channel_code. Throws on unknown. */
function normalizeChannel(input) {
  const key = String(input || '').trim().toUpperCase();
  const code = CHANNEL_CODES[key];
  if (!code) {
    throw badRequest('channel must be one of: QRPH, GCASH, MAYA');
  }
  return code;
}

function channelLabel(channelCode) {
  return {
    GCASH: 'GCash',
    PAYMAYA: 'Maya',
    QRPH: 'QRPh (any app)',
  }[channelCode] || channelCode;
}

/** Reverse map: Xendit channel_code -> client-facing channel input. */
function channelInputForCode(channelCode) {
  return {
    GCASH: 'GCASH',
    PAYMAYA: 'MAYA',
    QRPH: 'QRPH',
  }[channelCode] || channelCode;
}

function buildPaymentRequestBody({
  referenceId,
  amount,
  channelCode,
  claimNo = null,
  orderId = null,
  successReturnUrl = null,
  failureReturnUrl = null,
}) {
  const channelProperties = {};
  // Redirect channels return the customer to us after approval; QRPh is
  // presented in-app and has no browser return step.
  if (channelCode === 'GCASH' || channelCode === 'PAYMAYA') {
    if (successReturnUrl) channelProperties.success_return_url = successReturnUrl;
    if (failureReturnUrl) channelProperties.failure_return_url = failureReturnUrl;
    // PAYMAYA requires cancel_return_url (verified against the live test API);
    // GCash does not, but sending the failure URL as cancel is harmless there
    // only if provided explicitly by the caller.
    if (channelCode === 'PAYMAYA' && failureReturnUrl) {
      channelProperties.cancel_return_url = failureReturnUrl;
    }
  }

  const body = {
    reference_id: referenceId,
    type: 'PAY',
    country: 'PH',
    currency: 'PHP',
    request_amount: Number(amount),
    capture_method: 'AUTOMATIC',
    channel_code: channelCode,
    channel_properties: channelProperties,
    description: claimNo ? `LabadaKo order ${claimNo}` : 'LabadaKo payment',
    metadata: {
      order_id: orderId === null || orderId === undefined ? '' : String(orderId),
      ...(claimNo ? { claim_no: String(claimNo) } : {}),
    },
  };
  return body;
}

/**
 * Extract the customer-facing payload (redirect URL or QR string) from a
 * payment-request response. Shape is verified against live/test responses:
 * actions: [{ type: 'REDIRECT_CUSTOMER'|'PRESENT_TO_CUSTOMER', descriptor, value }]
 */
function extractQrAction(response) {
  const actions = Array.isArray(response?.actions) ? response.actions : [];
  const action =
    actions.find((a) => a && a.value && (a.type === 'REDIRECT_CUSTOMER' || a.type === 'PRESENT_TO_CUSTOMER')) ||
    actions.find((a) => a && a.value);
  if (!action) {
    throw new AppError(
      'Xendit did not return a payment QR/redirect for this channel. Check the channel is activated in the Xendit dashboard.',
      502
    );
  }
  return { type: action.type || null, descriptor: action.descriptor || null, value: action.value };
}

/**
 * Map a payment-request object (create/get responses) to our attempt status:
 * 'succeeded' | 'failed' | 'expired' | 'cancelled' | 'pending'
 */
function mapPaymentRequestStatus(response) {
  const latest = response?.latest_payment || null;
  const paymentId = response?.latest_payment_id || latest?.payment_id || null;
  const status = String(response?.status || latest?.status || '').toUpperCase();
  const failureCode = response?.failure_code || latest?.failure_code || null;

  const succeeded =
    status === 'SUCCEEDED' ||
    String(latest?.status || '').toUpperCase() === 'SUCCEEDED' ||
    String(latest?.status || '').toUpperCase() === 'CAPTURED';
  if (succeeded) return { status: 'succeeded', paymentId, failureCode: null };
  if (status === 'FAILED') return { status: 'failed', paymentId, failureCode };
  if (status === 'EXPIRED') return { status: 'expired', paymentId, failureCode };
  if (status === 'CANCELED' || status === 'CANCELLED') return { status: 'cancelled', paymentId, failureCode };
  return { status: 'pending', paymentId, failureCode };
}

/**
 * Map a Payments API webhook payload to a normalized kind + fields.
 * Events: payment.capture (SUCCEEDED), payment.failure (FAILED),
 * payment.authorization (AUTHORIZED — informational for LabadaKo).
 */
function mapWebhookEvent(payload) {
  const data = payload?.data || {};
  const event = String(payload?.event || '');
  const dataStatus = String(data.status || '').toUpperCase();

  let kind = 'pending';
  if (event === 'payment.capture' || dataStatus === 'SUCCEEDED' || dataStatus === 'CAPTURED') {
    kind = 'succeeded';
  } else if (event === 'payment.failure' || dataStatus === 'FAILED') {
    kind = 'failed';
  } else if (dataStatus === 'EXPIRED') {
    kind = 'expired';
  } else if (dataStatus === 'CANCELED' || dataStatus === 'CANCELLED') {
    kind = 'cancelled';
  }

  return {
    kind,
    event: event || null,
    referenceId: data.reference_id || null,
    paymentRequestId: data.payment_request_id || null,
    paymentId: data.payment_id || null,
    amount: data.request_amount === undefined || data.request_amount === null ? null : Number(data.request_amount),
    currency: data.currency || null,
    channelCode: data.channel_code || null,
    failureCode: data.failure_code || null,
    status: data.status || null,
  };
}

/** Constant-time compare of the x-callback-token webhook header. */
function verifyWebhookToken(received, expected) {
  if (!received || !expected) return false;
  const a = Buffer.from(String(received));
  const b = Buffer.from(String(expected));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Test-mode detection. Explicit XENDIT_MODE=test|live wins; otherwise fall
 * back to key shape (Xendit development keys contain "development"/"test").
 * The simulate endpoint is additionally gated on this — it must never be
 * reachable with a live key.
 */
function detectTestMode(apiKey, modeEnv) {
  const mode = String(modeEnv || '').trim().toLowerCase();
  if (mode === 'test') return true;
  if (mode === 'live') return false;
  const key = String(apiKey || '');
  return /development|_test_|test_/i.test(key);
}

function createXenditClient(options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const baseUrl = String(options.baseUrl || process.env.XENDIT_API_BASE || 'https://api.xendit.co').replace(/\/+$/, '');
  const apiVersion = options.apiVersion || process.env.XENDIT_API_VERSION || '2024-11-11';

  const apiKey = () => options.apiKey ?? process.env.XENDIT_SECRET_KEY ?? '';
  const webhookToken = () => options.webhookToken ?? process.env.XENDIT_WEBHOOK_TOKEN ?? '';

  function isConfigured() {
    return Boolean(String(apiKey()).trim());
  }

  function isTestMode() {
    return detectTestMode(apiKey(), options.mode ?? process.env.XENDIT_MODE);
  }

  function isWebhookConfigured() {
    return Boolean(String(webhookToken()).trim());
  }

  function verifyWebhook(received) {
    return verifyWebhookToken(received, webhookToken());
  }

  async function request(path, { method = 'GET', body } = {}) {
    const key = String(apiKey()).trim();
    if (!key) {
      throw new AppError('Xendit is not configured on the server. Set XENDIT_SECRET_KEY in backend/.env (see docs/XENDIT-SETUP.md).', 503);
    }
    if (typeof fetchImpl !== 'function') {
      throw new AppError('No fetch implementation available (Node 18+ required).', 500);
    }

    let response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Basic ${Buffer.from(`${key}:`).toString('base64')}`,
          'Content-Type': 'application/json',
          'api-version': apiVersion,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      });
    } catch (err) {
      throw new AppError(`Could not reach Xendit (${err.message}). Check the server internet connection.`, 502);
    }

    const text = await response.text().catch(() => '');
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }

    if (!response.ok) {
      const message =
        data?.message || data?.error_message || data?.error || `Xendit request failed with HTTP ${response.status}`;
      const hint =
        response.status === 401 || response.status === 403
          ? ' Check XENDIT_SECRET_KEY and that the channel is activated in the Xendit dashboard.'
          : '';
      throw new AppError(`${message}.${hint}`, 502);
    }
    return data;
  }

  async function createPaymentRequest(params) {
    const body = buildPaymentRequestBody(params);
    const data = await request('/v3/payment_requests', { method: 'POST', body });
    const action = extractQrAction(data);
    return {
      paymentRequestId: data?.payment_request_id || null,
      status: data?.status || null,
      action,
      raw: data,
    };
  }

  async function getPaymentRequest(paymentRequestId) {
    return request(`/v3/payment_requests/${encodeURIComponent(paymentRequestId)}`, { method: 'GET' });
  }

  async function simulatePaymentRequest(paymentRequestId, amount) {
    return request(`/v3/payment_requests/${encodeURIComponent(paymentRequestId)}/simulate`, {
      method: 'POST',
      body: { amount: Number(amount) },
    });
  }

  async function cancelPaymentRequest(paymentRequestId) {
    return request(`/v3/payment_requests/${encodeURIComponent(paymentRequestId)}/cancel`, { method: 'POST' });
  }

  return {
    isConfigured,
    isTestMode,
    isWebhookConfigured,
    verifyWebhook,
    createPaymentRequest,
    getPaymentRequest,
    simulatePaymentRequest,
    cancelPaymentRequest,
  };
}

module.exports = {
  CHANNEL_CODES,
  normalizeChannel,
  channelLabel,
  channelInputForCode,
  buildPaymentRequestBody,
  extractQrAction,
  mapPaymentRequestStatus,
  mapWebhookEvent,
  verifyWebhookToken,
  detectTestMode,
  createXenditClient,
};
