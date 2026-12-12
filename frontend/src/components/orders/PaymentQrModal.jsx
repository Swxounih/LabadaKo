import { useEffect, useRef, useState } from 'react';
import QRCode from 'react-qr-code';
import { Check, CircleAlert, QrCode, RefreshCw, X } from 'lucide-react';
import { ordersApi } from '../../services/api';
import { Button, Modal } from '../ui';
import { cn, formatPeso } from '../../utils';

const CHANNELS = [
  { input: 'QRPH', label: 'QRPh · any app' },
  { input: 'GCASH', label: 'GCash' },
  { input: 'MAYA', label: 'Maya' },
];

const FAILURE_COPY = {
  USER_DECLINED_PAYMENT: 'The customer declined the payment in their app.',
  USER_DID_NOT_AUTHORIZE: 'The customer did not authorize the payment.',
  INSUFFICIENT_BALANCE: 'The customer has insufficient balance.',
  PAYMENT_REQUEST_EXPIRED: 'This QR expired before payment was completed.',
  expired: 'This QR expired. Generate a new one.',
  cancelled_by_staff: 'This QR was cancelled.',
  cancelled: 'This QR was cancelled.',
  failed: 'Payment failed. Ask the customer to try again or use another method.',
};

function channelInputOf(attempt) {
  if (attempt?.channel) return attempt.channel;
  return { GCASH: 'GCASH', PAYMAYA: 'MAYA', QRPH: 'QRPH' }[attempt?.channelCode] || 'QRPH';
}

function formatCountdown(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * PaymentQrModal — staff shows this QR at the counter; the customer scans
 * it with their own phone/app. Status arrives via webhook (SSE on the
 * parent drawer) and via this modal's polling, which reconciles against
 * Xendit server-side — the modal never marks anything paid by itself.
 *
 * Remounted per attempt by the parent via `key={attempt.id}`.
 */
export function PaymentQrModal({ attempt, claimNo, onClose, onPaid, onSwitchChannel }) {
  const [current, setCurrent] = useState(attempt);
  const [busyAction, setBusyAction] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [pollFailed, setPollFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const paidNotifiedRef = useRef(false);

  const orderId = current?.orderId;
  const attemptId = current?.id;
  const status = current?.status || 'pending';
  const channelInput = channelInputOf(current);
  const expiresAtMs = current?.expiresAt ? new Date(current.expiresAt).getTime() : null;
  const msLeft = expiresAtMs ? expiresAtMs - now : null;
  const locallyExpired = status === 'pending' && msLeft !== null && msLeft <= 0;

  // Countdown ticker
  useEffect(() => {
    if (status !== 'pending') return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [status]);

  // Poll attempt status (server reconciles against Xendit on each call)
  useEffect(() => {
    if (!orderId || !attemptId || status !== 'pending') return undefined;
    let cancelled = false;
    const poll = () => {
      ordersApi
        .getXenditPayment(orderId, attemptId)
        .then((fresh) => {
          if (cancelled) return;
          setPollFailed(false);
          setCurrent(fresh);
        })
        .catch(() => {
          if (!cancelled) setPollFailed(true);
        });
    };
    const timer = setInterval(poll, 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [orderId, attemptId, status]);

  // Notify parent (drawer refresh) exactly once when payment lands
  useEffect(() => {
    if (status === 'succeeded' && !paidNotifiedRef.current) {
      paidNotifiedRef.current = true;
      onPaid?.(current);
    }
  }, [status, current, onPaid]);

  const runAction = async (name, action) => {
    setBusyAction(name);
    setActionError(null);
    try {
      const result = await action();
      if (result) setCurrent(result);
      return result;
    } catch (err) {
      setActionError(err.message);
      return null;
    } finally {
      setBusyAction(null);
    }
  };

  const handleSimulate = () =>
    runAction('simulate', () => ordersApi.simulateXenditPayment(orderId, attemptId));

  const handleRefresh = () =>
    runAction('refresh', () => ordersApi.refreshXenditPayment(orderId, attemptId));

  const handleCancel = () =>
    runAction('cancel', () => ordersApi.cancelXenditPayment(orderId, attemptId));

  const handleSwitchChannel = (input) => {
    if (input === channelInput || busyAction) return;
    setBusyAction('switch');
    setActionError(null);
    Promise.resolve(onSwitchChannel?.(input))
      .catch((err) => setActionError(err.message))
      .finally(() => setBusyAction(null));
  };

  const isTerminalFailure = status === 'failed' || status === 'expired' || status === 'cancelled' || locallyExpired;
  const failureMessage = locallyExpired
    ? FAILURE_COPY.expired
    : FAILURE_COPY[current?.failureCode] || FAILURE_COPY.failed;

  const instruction =
    channelInput === 'QRPH'
      ? 'Ask the customer to open GCash, Maya, or MariBank, scan this QR, and confirm the payment in their app.'
      : `Ask the customer to scan this QR with their phone camera, then approve the payment in their ${channelInput === 'GCASH' ? 'GCash' : 'Maya'} app.`;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Scan to pay"
      description={claimNo ? `Order ${claimNo}` : undefined}
      size="sm"
    >
      <div className="space-y-4">
        {actionError && (
          <p className="text-[12.5px] text-danger" role="alert">
            {actionError}
          </p>
        )}

        {current?.testMode && status !== 'succeeded' && (
          <p className="rounded-panel border border-warning/30 bg-warning-soft px-3 py-2 text-center text-[12px] font-medium text-warning" role="status">
            Xendit test mode — simulator only, no real payment moves.
          </p>
        )}

        <div className="text-center">
          <p className="text-[12px] font-medium text-muted">Amount to pay</p>
          <p className="tnum font-display text-[30px] leading-tight text-ink">
            {formatPeso(current?.amount || 0)}
          </p>
        </div>

        <div className="flex justify-center gap-1.5" role="group" aria-label="Payment channel">
          {CHANNELS.map((c) => (
            <button
              key={c.input}
              type="button"
              aria-pressed={channelInput === c.input}
              onClick={() => handleSwitchChannel(c.input)}
              disabled={busyAction === 'switch' || status === 'succeeded'}
              className={cn(
                'rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors',
                channelInput === c.input
                  ? 'border-brand bg-brand text-white'
                  : 'border-line bg-cloth text-ink-2 hover:border-line-strong',
                'disabled:cursor-not-allowed disabled:opacity-60'
              )}
            >
              {c.label}
            </button>
          ))}
        </div>

        {status === 'succeeded' ? (
          <div className="space-y-3 py-2 text-center" role="status">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ready text-white">
              <Check className="h-7 w-7" aria-hidden="true" />
            </span>
            <p className="text-[15px] font-semibold text-ink">Payment received</p>
            <p className="text-[12.5px] text-muted">
              {formatPeso(current.amount)} via {current.channelLabel || 'Xendit'}
              {current.providerPaymentId ? ` · ref ${current.providerPaymentId}` : ''}
            </p>
          </div>
        ) : isTerminalFailure ? (
          <div className="space-y-3 py-2 text-center" role="status">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-cloth-2 text-danger">
              <CircleAlert className="h-7 w-7" aria-hidden="true" />
            </span>
            <p className="text-[15px] font-semibold text-ink">QR no longer active</p>
            <p className="text-[12.5px] text-muted">{failureMessage}</p>
          </div>
        ) : (
          <>
            <div className="flex justify-center">
              <div className="rounded-panel border border-line bg-white p-3">
                {current?.qrPayload ? (
                  <QRCode
                    value={current.qrPayload}
                    size={224}
                    bgColor="#FFFFFF"
                    fgColor="#0B1220"
                    aria-label="Payment QR code"
                  />
                ) : (
                  <span className="flex h-[224px] w-[224px] items-center justify-center text-[13px] text-muted">
                    Preparing QR…
                  </span>
                )}
              </div>
            </div>
            <p className="text-center text-[12.5px] leading-relaxed text-muted">{instruction}</p>
            <p aria-live="polite" className="flex items-center justify-center gap-1.5 text-center text-[13px] font-medium text-ink-2">
              <QrCode className="h-4 w-4 text-brand" aria-hidden="true" />
              Waiting for payment…
              {msLeft !== null && (
                <span className="tnum text-muted">({formatCountdown(msLeft)} left)</span>
              )}
              {pollFailed && <span className="text-danger">· still trying to reach the server</span>}
            </p>
          </>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {status === 'succeeded' && (
            <Button onClick={onClose}>
              <Check className="h-4 w-4" aria-hidden="true" />
              Done
            </Button>
          )}

          {isTerminalFailure && (
            <Button onClick={() => handleSwitchChannel(channelInput)} loading={busyAction === 'switch'}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Generate new QR
            </Button>
          )}

          {status === 'pending' && !isTerminalFailure && (
            <>
              <Button variant="secondary" onClick={handleRefresh} loading={busyAction === 'refresh'}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Check status
              </Button>
              {current?.testMode && channelInput === 'QRPH' && (
                <Button variant="quiet" onClick={handleSimulate} loading={busyAction === 'simulate'}>
                  Simulate payment (test)
                </Button>
              )}
              <Button variant="outline" onClick={handleCancel} loading={busyAction === 'cancel'}>
                <X className="h-4 w-4" aria-hidden="true" />
                Cancel QR
              </Button>
            </>
          )}

          {status !== 'succeeded' && (
            <Button variant="ghost" onClick={onClose}>
              Close
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

export default PaymentQrModal;
