import { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Package, Search, CheckCircle, Circle, AlertCircle, Clock, ArrowLeft, CreditCard, Weight, Tag } from 'lucide-react';
import { trackApi } from '../services/api';
import { useApi, useMutation } from '../hooks';
import Card from '../components/ui/Card';
import { Button, Badge } from '../components/ui';
import { PublicLayout } from '../components/layout';
import { formatPeso, formatDate, getServiceLabel, formatRelativeTime } from '../utils';

const steps = ['received', 'washing', 'ready', 'claimed'];
const stepLabels = {
  received: 'Received',
  washing: 'Washing',
  ready: 'Ready for Pickup',
  claimed: 'Claimed',
};
const stepMessages = {
  received: 'We have your laundry and it is waiting in line.',
  washing: 'Your laundry is being washed right now.',
  ready: 'Your laundry is ready! You can pick it up anytime during shop hours.',
  claimed: 'This order has already been picked up. Thank you!',
};
const stepIcons = {
  received: Package,
  washing: AlertCircle,
  ready: CheckCircle,
  claimed: CheckCircle,
};

/**
 * Tracking Page - Public Order Lookup
 */
export function Tracking() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [claimNo, setClaimNo] = useState(searchParams.get('c') || '');
  const [submitted, setSubmitted] = useState(false);

  // Fetch order when claimNo changes
  const { data: order, loading, error, refetch } = useApi(
    () => trackApi.lookup(claimNo),
    { immediate: false }
  );

  const handleSubmit = useCallback((e) => {
    e.preventDefault();
    const trimmed = claimNo.trim().toUpperCase();
    if (!trimmed) return;

    setSubmitted(true);
    setSearchParams({ c: trimmed }, { replace: true });
    refetch();
  }, [claimNo, refetch, setSearchParams]);

  const handleClear = useCallback(() => {
    setClaimNo('');
    setSubmitted(false);
    setSearchParams({}, { replace: true });
  }, [setSearchParams]);

  // Auto-search if claimNo in URL on mount
  useEffect(() => {
    const initialClaim = searchParams.get('c');
    if (initialClaim) {
      setClaimNo(initialClaim);
      setSubmitted(true);
      refetch();
    }
  }, [searchParams, refetch]);

  return (
    <PublicLayout title="LabadaKo">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold mb-2 flex items-center justify-center gap-2">
          <Package className="w-8 h-8 text-sky-600" />
          Is my laundry ready?
        </h1>
        <p className="text-slate-600 dark:text-slate-400">
          Enter the claim stub number printed on your receipt.
        </p>
      </div>

      {/* Search Form */}
      <Card className="mb-6">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              id="claimNo"
              type="text"
              placeholder="LS-20261208-0001"
              value={claimNo}
              onChange={(e) => setClaimNo(e.target.value.toUpperCase())}
              required
              className="w-full pl-10 pr-4 py-3 font-mono uppercase border border-slate-300 dark:border-slate-600 rounded-lg text-lg focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent bg-white dark:bg-slate-800"
              autoFocus
              disabled={loading}
            />
          </div>
          <Button
            type="submit"
            loading={loading}
            className="whitespace-nowrap px-6"
          >
            Check
          </Button>
        </form>

        {submitted && !loading && !order && !error && (
          <p className="mt-3 text-center text-slate-500">Enter a claim number to check status</p>
        )}
      </Card>

      {/* Results */}
      <div id="result">
        {loading && (
          <Card className="text-center py-8">
            <div className="flex justify-center items-center gap-2 text-sky-600">
              <div className="animate-spin rounded-full h-6 w-6 border-2 border-sky-600 border-t-transparent" />
              <span>Checking…</span>
            </div>
          </Card>
        )}

        {error && !loading && (
          <Card className="bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800">
            <div className="flex items-center gap-3 p-4 text-red-700 dark:text-red-400">
              <AlertCircle className="w-6 h-6 flex-shrink-0" />
              <div>
                <p className="font-medium">Unable to find order</p>
                <p className="text-sm">No order found for that claim stub number. Please check and try again.</p>
              </div>
            </div>
            <Button variant="outline" onClick={handleClear} className="mx-4 mb-4">
              <ArrowLeft className="w-4 h-4 mr-1" />
              Try Another
            </Button>
          </Card>
        )}

        {order && !loading && (
          <Card>
            <div className="flex justify-between items-start mb-4">
              <div>
                <div className="text-sm text-slate-500 dark:text-slate-400">
                  Hi {order.customerName}!
                </div>
                <div className="font-mono font-bold text-lg">{order.claimNo}</div>
              </div>
              <Badge
                variant={order.status === 'ready' ? 'success' : 'primary'}
                className="text-sm"
              >
                {stepLabels[order.status]}
              </Badge>
            </div>

            <p className="mb-6 text-slate-600 dark:text-slate-400">
              {stepMessages[order.status]}
            </p>

            {/* Progress Timeline */}
            <ol className="space-y-4 mb-6" role="list" aria-label="Order progress">
              {steps.map((step, index) => {
                const stepIndex = steps.indexOf(order.status);
                const isCompleted = index < stepIndex || order.status === 'claimed';
                const isCurrent = index === stepIndex;
                const Icon = stepIcons[step];
                const historyEntry = order.history?.find(h => h.status === step);

                return (
                  <li key={step} className="flex items-center gap-3">
                    <span className={cn(
                      'w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0',
                      isCompleted || isCurrent
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                    )}>
                      {isCompleted ? (
                        <CheckCircle className="w-5 h-5" />
                      ) : isCurrent && order.status !== 'claimed' ? (
                        <span>{index + 1}</span>
                      ) : (
                        <Icon className="w-5 h-5" />
                      )}
                    </span>
                    <span className={cn(
                      'flex-1',
                      isCompleted || isCurrent ? 'font-semibold' : 'text-slate-400 dark:text-slate-500'
                    )}>
                      {stepLabels[step]}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {historyEntry?.changedAt ? formatRelativeTime(historyEntry.changedAt) : ''}
                    </span>
                  </li>
                );
              })}
            </ol>

            {/* Order Details */}
            <div className="border-t border-slate-200 dark:border-slate-700 pt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <Tag className="w-4 h-4" /> Service
                </span>
                <span className="font-medium">{getServiceLabel(order.serviceType)}</span>
              </div>
              <div className="flex justify-between">
                <span className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <Weight className="w-4 h-4" /> Weight
                </span>
                <span className="font-medium">{order.weightKg} kg</span>
              </div>
              <div className="flex justify-between font-semibold">
                <span className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <CreditCard className="w-4 h-4" /> Amount
                </span>
                <span>
                  {formatPeso(order.total)} {order.paid ? <Badge variant="success" className="ml-2">Paid</Badge> : <Badge variant="warning" className="ml-2">Pay on Pickup</Badge>}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <Clock className="w-4 h-4" /> Date
                </span>
                <span className="font-medium">{formatDate(order.createdAt)}</span>
              </div>
            </div>

            <Button variant="outline" onClick={handleClear} className="mt-4 w-full">
              <ArrowLeft className="w-4 h-4 mr-1" />
              Check Another Order
            </Button>
          </Card>
        )}
      </div>
    </PublicLayout>
  );
}

export default Tracking;