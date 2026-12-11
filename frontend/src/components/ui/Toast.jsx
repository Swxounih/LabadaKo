import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, CheckCircle, AlertCircle, Info } from 'lucide-react';
import { cn } from '../../utils';

const ICONS = {
  success: CheckCircle,
  error: AlertCircle,
  info: Info,
};

const COLORS = {
  success: 'border-ready/30 bg-ready/5 text-ready',
  error: 'border-ticket/30 bg-ticket/5 text-ticket',
  info: 'border-brand/30 bg-brand/5 text-brand',
};

export function Toast({ variant = 'info', children, onClose, duration = 5000 }) {
  const [visible, setVisible] = useState(true);
  const timer = useRef(null);

  useEffect(() => {
    if (duration > 0) {
      timer.current = setTimeout(() => setVisible(false), duration);
    }
    return () => clearTimeout(timer.current);
  }, [duration]);

  if (!visible) return null;

  const Icon = ICONS[variant] || Info;

  return createPortal(
    <div
      className={cn(
        'fixed bottom-4 right-4 z-50 animate-toast flex items-start gap-3 rounded-panel border px-4 py-3 shadow-float min-w-[280px] max-w-[420px]',
        COLORS[variant]
      )}
      role="alert"
      aria-live="polite"
    >
      <Icon className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="flex-1 text-[13.5px]">{children}</div>
      <button
        type="button"
        onClick={() => { setVisible(false); onClose?.(); }}
        className="shrink-0 rounded p-0.5 text-current/60 hover:text-current"
        aria-label="Dismiss"
      >
        <X className="h-4 w-4" />
      </button>
    </div>,
    document.body
  );
}

Toast.displayName = 'Toast';

export default Toast;