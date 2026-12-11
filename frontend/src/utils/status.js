/**
 * Order status — one source of truth for labels, tones and next actions.
 */

export const STATUS_ORDER = ['received', 'washing', 'ready', 'claimed'];

export const STATUS = {
  received: {
    label: 'Received',
    short: 'Received',
    action: 'Start washing',
    tone: 'received',
    blurb: 'Dropped off and waiting in the intake basket.',
  },
  washing: {
    label: 'Washing',
    short: 'Washing',
    action: 'Mark ready',
    tone: 'washing',
    blurb: 'In the machines right now.',
  },
  ready: {
    label: 'Ready for pickup',
    short: 'Ready',
    action: 'Hand over',
    tone: 'ready',
    blurb: 'Folded and waiting on the shelf.',
  },
  claimed: {
    label: 'Claimed',
    short: 'Claimed',
    action: null,
    tone: 'claimed',
    blurb: 'Picked up — this order is closed.',
  },
};

/** Class strings live here so Tailwind can see every variant. */
export const STATUS_TONE = {
  received: 'bg-received-soft text-received',
  washing: 'bg-washing-soft text-washing',
  ready: 'bg-ready-soft text-ready',
  claimed: 'bg-claimed-soft text-claimed',
};

export const STATUS_DOT = {
  received: 'bg-received',
  washing: 'bg-washing',
  ready: 'bg-ready',
  claimed: 'bg-claimed',
};

export const STATUS_BAR = {
  received: 'bg-received',
  washing: 'bg-washing',
  ready: 'bg-ready',
  claimed: 'bg-claimed',
};

export function getNextStatus(status) {
  const index = STATUS_ORDER.indexOf(status);
  return index >= 0 && index < STATUS_ORDER.length - 1 ? STATUS_ORDER[index + 1] : null;
}

export function getStatusLabel(status, short = false) {
  const meta = STATUS[status];
  if (!meta) return status;
  return short ? meta.short : meta.label;
}

export function getStatusMeta(status) {
  return STATUS[status] || { label: status, short: status, action: null, tone: 'received', blurb: '' };
}
