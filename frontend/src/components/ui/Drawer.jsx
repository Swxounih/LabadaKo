import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn, lockScroll, unlockScroll } from '../../utils';

/**
 * Drawer — right-hand work surface for an order or a new intake.
 * Keeps the list visible behind it, locks scroll, traps focus.
 */
export function Drawer({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  widthClass = 'max-w-[480px]',
}) {
  const panelRef = useRef(null);
  const previousActive = useRef(null);
  // Latest onClose in a ref so the effect below doesn't re-run (and churn
  // the scroll lock / focus restore) whenever a parent passes a new inline
  // callback identity on re-render.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;

    previousActive.current = document.activeElement;
    lockScroll();

    const focusTimer = setTimeout(() => panelRef.current?.focus(), 0);

    const onKeyDown = (event) => {
      if (event.key === 'Escape') onCloseRef.current?.();
      if (event.key !== 'Tab') return;

      const focusable = panelRef.current?.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable?.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);

    return () => {
      clearTimeout(focusTimer);
      unlockScroll();
      document.removeEventListener('keydown', onKeyDown);
      previousActive.current?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className="no-print fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={title || 'Panel'}>
      <div
        className="absolute inset-0 animate-fade bg-ink/40 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        className={cn(
          'absolute inset-y-0 right-0 flex w-full animate-drawer flex-col border-l border-line bg-cloth shadow-float',
          widthClass
        )}
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-[17px] font-semibold text-ink">{title}</h2>
            {description && <p className="mt-1 text-[13px] text-muted">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-field p-1.5 text-muted transition-colors hover:bg-cloth-2 hover:text-ink"
            aria-label="Close panel"
          >
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <footer className="border-t border-line bg-cloth px-5 py-4">{footer}</footer>}
      </div>
    </div>,
    document.body
  );
}

export default Drawer;
