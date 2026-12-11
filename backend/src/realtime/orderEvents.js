/**
 * Order realtime events (Server-Sent Events pub/sub).
 *
 * In-memory, single-process by design — the app already assumes one
 * process (in-memory sessions), so an EventEmitter hub is sufficient.
 * Multi-instance deployments would need a shared adapter (e.g. Redis).
 */
const { EventEmitter } = require('events');

const emitter = new EventEmitter();
// Many clients may watch the same order; the default 10-listener warning
// does not apply to this fan-out pattern.
emitter.setMaxListeners(0);

function channelFor(orderId) {
  return `order:${orderId}`;
}

/** Subscribe to updates for one order. Returns an unsubscribe function. */
function subscribe(orderId, listener) {
  const channel = channelFor(orderId);
  emitter.on(channel, listener);
  return () => emitter.off(channel, listener);
}

/** Publish a (staff-shaped) order payload to that order's subscribers. */
function publishOrder(order) {
  if (!order?.id) return;
  emitter.emit(channelFor(order.id), order);
}

/**
 * Attach an SSE stream for one order: sends the initial snapshot, then
 * forwards every published update (mapped through `mapPayload`), with a
 * heartbeat comment so proxies keep idle connections alive.
 */
function streamOrderEvents(req, res, orderId, initialPayload, mapPayload = (payload) => payload) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  const send = (data) => {
    res.write(`event: order-status\ndata: ${JSON.stringify(data)}\n\n`);
  };

  send(mapPayload(initialPayload));

  const heartbeat = setInterval(() => {
    res.write(': ping\n\n');
  }, 25000);

  const unsubscribe = subscribe(orderId, (payload) => {
    try {
      send(mapPayload(payload));
    } catch {
      // Client disconnected mid-send; close handler cleans up
    }
  });

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
}

module.exports = { subscribe, publishOrder, streamOrderEvents };
