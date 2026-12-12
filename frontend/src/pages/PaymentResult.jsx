import { Link, useSearchParams } from 'react-router-dom';
import { Check, CircleAlert } from 'lucide-react';

/**
 * PaymentResult — public landing page for Xendit GCash/Maya redirect returns.
 * Deliberately informational only: it does NOT claim a verified payment
 * (the staff POS settles from the Xendit webhook / server reconciliation).
 */
export function PaymentResult() {
  const [params] = useSearchParams();
  const status = params.get('status') || '';
  const orderId = params.get('orderId') || '';
  const success = status === 'success';

  return (
    <main className="flex min-h-screen items-center justify-center bg-cloth px-4">
      <div className="w-full max-w-sm rounded-panel border border-line bg-white p-6 text-center shadow-float">
        <span
          className={
            'mx-auto flex h-14 w-14 items-center justify-center rounded-full text-white ' +
            (success ? 'bg-ready' : 'bg-danger')
          }
        >
          {success ? (
            <Check className="h-7 w-7" aria-hidden="true" />
          ) : (
            <CircleAlert className="h-7 w-7" aria-hidden="true" />
          )}
        </span>
        <h1 className="mt-4 font-display text-[20px] font-semibold text-ink">
          {success ? 'Payment submitted' : 'Payment not completed'}
        </h1>
        <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
          {success
            ? 'Thank you! Please return to the LabadaKo counter — the staff screen will confirm your payment.'
            : 'No payment was completed. Please return to the LabadaKo counter and staff will help you pay.'}
        </p>
        {orderId && <p className="mt-2 text-[12px] text-muted">Order #{orderId}</p>}
        <Link
          to="/track"
          className="mt-5 inline-block rounded-field bg-brand px-4 py-2 text-[13.5px] font-medium text-white hover:bg-brand-hover"
        >
          Track your order
        </Link>
      </div>
    </main>
  );
}

export default PaymentResult;
