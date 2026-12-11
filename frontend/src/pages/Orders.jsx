import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ClipboardList, Plus, ScanLine, Search, X } from 'lucide-react';
import { catalogApi, ordersApi } from '../services/api';
import { useApi } from '../hooks';
import { useAuth } from '../hooks/useAuth';
import { Button, EmptyState, PageHeader, Skeleton } from '../components/ui';
import { OrderDetailDrawer, OrderFilters, OrderIntakeDrawer, OrderTile } from '../components/orders';
import { ScanClaimModal } from '../components/orders/ScanClaimModal';
import { cn, getNextStatus } from '../utils';

const FALLBACK_SERVICES = [
  { value: '1', label: 'Wash Only' },
  { value: '2', label: 'Wash & Dry' },
  { value: '3', label: 'Wash, Dry & Fold' },
  { value: '4', label: 'Dry Clean' },
  { value: '5', label: 'Ironing Only' },
];

/**
 * Orders — every bag of laundry in the shop, as tickets you can act on.
 */
export function Orders() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchRef = useRef(null);
  const searchTimer = useRef(null);

  const [services, setServices] = useState(FALLBACK_SERVICES);
  const [selected, setSelected] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);
  const [scanOpen, setScanOpen] = useState(false);

  const q = searchParams.get('q') || '';
  const status = searchParams.get('status') || '';
  const service = searchParams.get('service') || '';
  const paid = searchParams.get('paid') || '';
  const rush = searchParams.get('rush') || '';
  const sort = searchParams.get('sort') || 'newest';
  const page = Number(searchParams.get('page') || 1);

  const intakeOpen = searchParams.get('new') === '1';
  const hasFilters = Boolean(q || status || service || paid || rush || sort !== 'newest');

  const updateParams = useCallback(
    (changes, options = {}) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          Object.entries(changes).forEach(([key, value]) => {
            if (value === '' || value === null || value === undefined) next.delete(key);
            else next.set(key, String(value));
          });
          if (!('page' in changes)) next.delete('page');
          return next;
        },
        { replace: true, ...options }
      );
    },
    [setSearchParams]
  );

  const clearFilters = () => {
    if (searchRef.current) searchRef.current.value = '';
    setSearchParams({}, { replace: true });
  };

  const handleSearchInput = (event) => {
    const value = event.target.value;
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      updateParams({ q: value.trim() || '' }, { replace: true });
    }, 320);
  };

  useEffect(() => {
    if (searchRef.current && searchRef.current.value !== q) {
      searchRef.current.value = q;
    }
  }, [q]);

  useEffect(() => () => clearTimeout(searchTimer.current), []);

  useEffect(() => {
    let active = true;
    catalogApi
      .getServices()
      .then((data) => {
        if (!active) return;
        const list = (data.services || []).map((s) => ({
          value: String(s.id),
          label: s.name,
        }));
        if (list.length) setServices(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const fetchOrders = useCallback(
    () =>
      ordersApi.list({
        q,
        status,
        serviceId: service || undefined,
        paid,
        rush,
        sort,
        page,
        limit: 24,
      }),
    [q, status, service, paid, rush, sort, page]
  );

  const { data, loading, refetch } = useApi(fetchOrders, { immediate: true, deps: [fetchOrders] });

  const orders = data?.orders || [];
  const counts = data?.counts;
  const pagination = data?.pagination;

  const handleChanged = useCallback(() => {
    refetch();
  }, [refetch]);

  const runTileAction = async (order, action) => {
    setBusyId(order.id);
    setError(null);
    try {
      await action(order);
      await refetch();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleAdvance = (order) => {
    const next = getNextStatus(order.status);
    if (!next) return;
    // Hand over requires full payment first: open the drawer so staff
    // collect payment there instead of failing on the claim gate.
    if (next === 'claimed' && !order.paid) {
      setSelected(order);
      return;
    }
    runTileAction(order, () => ordersApi.updateStatus(order.id, next, user?.id));
  };

  // Tile pay opens the drawer, where payment is recorded properly
  // (the legacy flag-only PATCH /pay endpoint is no longer used by the UI)
  const handlePay = (order) => setSelected(order);

  // QR scan landed: open the scanned order directly when found,
  // otherwise fall back to the filtered list for that claim number
  const handleScan = useCallback(
    async (claimNo) => {
      setScanOpen(false);
      try {
        const data = await ordersApi.list({ q: claimNo, limit: 1 });
        const found = data?.orders?.[0];
        if (found) {
          setSelected(found);
        } else {
          updateParams({ q: claimNo });
        }
      } catch {
        updateParams({ q: claimNo });
      }
    },
    [updateParams]
  );

  const handleCreated = (order) => {
    // Refresh the list behind the drawer so the new order appears immediately
    // (back to page 1 when paginated, where newest-first sorting puts it first)
    if (page > 1) {
      updateParams({});
    } else {
      refetch();
    }
    setSelected(order);
  };

  const closeDetail = () => setSelected(null);

  const openIntake = () => updateParams({ new: '1' }, { replace: true });
  const closeIntake = () => updateParams({ new: '' }, { replace: true });

  return (
    <div className="space-y-6 animate-rise">
      <PageHeader
        eyebrow="Shop floor"
        title="Orders"
        description="Every claim stub in the shop, with the next action on the ticket."
      />

      <section className="rounded-panel border border-line bg-cloth p-3 shadow-panel sm:p-4">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1 sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              ref={searchRef}
              type="search"
              defaultValue={q}
              onChange={handleSearchInput}
              placeholder="Search claim #, name or phone"
              aria-label="Search orders"
              className="h-9 w-full rounded-field border border-line bg-cloth pl-9 pr-9 text-[13.5px] text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
            {q && (
              <button
                type="button"
                onClick={() => {
                  if (searchRef.current) searchRef.current.value = '';
                  updateParams({ q: '' });
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted hover:text-ink"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <Button variant="secondary" size="sm" onClick={() => setScanOpen(true)} className="shrink-0">
            <ScanLine className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Scan</span>
          </Button>

          <p className="text-[12.5px] text-muted sm:ml-auto" role="status" aria-live="polite">
            {loading
              ? 'Loading orders…'
              : `${pagination?.totalItems ?? 0} ${pagination?.totalItems === 1 ? 'order' : 'orders'}${
                  hasFilters ? ' match these filters' : ' in total'
                }`}
          </p>
        </div>

        <OrderFilters
          counts={counts}
          status={status}
          service={service}
          paid={paid}
          rush={rush}
          sort={sort}
          services={services}
          onChange={(changes) => updateParams(changes)}
          onClear={clearFilters}
          hasFilters={hasFilters}
        />
      </section>

      {error && (
        <div className="flex items-start justify-between gap-3 rounded-panel border border-danger/30 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          <p role="alert">{error}</p>
          <button
            type="button"
            onClick={() => setError(null)}
            className="shrink-0 rounded p-0.5 hover:bg-white/30"
            aria-label="Dismiss error"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="space-y-3 rounded-panel border border-line bg-cloth p-4">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
              <div className="pt-3">
                <Skeleton className="h-6 w-24" />
              </div>
            </div>
          ))}
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={hasFilters ? 'No orders match those filters' : 'No orders yet'}
          description={
            hasFilters
              ? 'Try a different status, clear the search, or look at all orders.'
              : 'Take the first bag of laundry and the claim stub will appear here.'
          }
          action={
            hasFilters ? (
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : (
              <Button onClick={openIntake}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                New order
              </Button>
            )
          }
        />
      ) : (
        <div
          className={cn(
            'grid gap-3 transition-opacity duration-150 sm:grid-cols-2 xl:grid-cols-3',
            loading && 'opacity-60'
          )}
        >
          {orders.map((order) => (
            <OrderTile
              key={order.id}
              order={order}
              busy={busyId === order.id}
              onOpen={setSelected}
              onAdvance={handleAdvance}
              onPay={handlePay}
            />
          ))}
        </div>
      )}

      {pagination && pagination.totalPages > 1 && (
        <nav
          className="flex flex-col items-center justify-between gap-3 border-t border-line pt-4 sm:flex-row"
          aria-label="Order pages"
        >
          <p className="text-[12.5px] text-muted">
            Showing {(pagination.page - 1) * pagination.limit + 1}–
            {Math.min(pagination.page * pagination.limit, pagination.totalItems)} of {pagination.totalItems}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page <= 1}
              onClick={() => updateParams({ page: pagination.page - 1 })}
            >
              Previous
            </Button>
            <span className="tnum px-2 text-[12.5px] text-muted">
              {pagination.page} / {pagination.totalPages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => updateParams({ page: pagination.page + 1 })}
            >
              Next
            </Button>
          </div>
        </nav>
      )}

      <OrderIntakeDrawer open={intakeOpen} onClose={closeIntake} onCreated={handleCreated} />
      <OrderDetailDrawer
        key={selected?.id ?? 'empty'}
        order={selected}
        open={Boolean(selected)}
        onClose={closeDetail}
        onChanged={handleChanged}
      />

      {scanOpen && (
        <ScanClaimModal open={scanOpen} onClose={() => setScanOpen(false)} onScan={handleScan} />
      )}
    </div>
  );
}

export default Orders;
