import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Menu, Plus, Search } from 'lucide-react';
import { Logo } from '../ui';

/**
 * Topbar — global search and the one action that matters: a new order.
 */
export function Topbar({ onOpenNav }) {
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const [term, setTerm] = useState('');

  useEffect(() => {
    const onKeyDown = (event) => {
      const target = event.target;
      const typing =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);

      if (event.key === '/' && !typing) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSubmit = (event) => {
    event.preventDefault();
    const query = term.trim();
    navigate(query ? `/orders?q=${encodeURIComponent(query)}` : '/orders');
    setTerm('');
    inputRef.current?.blur();
  };

  return (
    <header className="app-topbar sticky top-0 z-30 border-b border-line bg-cotton/90 backdrop-blur-md">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-7">
        <button
          type="button"
          onClick={onOpenNav}
          className="rounded-field p-2 text-ink-2 transition-colors hover:bg-cloth-2 hover:text-ink lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>

        <Link to="/dashboard" className="lg:hidden" aria-label="LabadaKo dashboard">
          <Logo showWordmark={false} />
        </Link>

        <form onSubmit={handleSubmit} className="relative hidden min-w-0 flex-1 sm:block sm:max-w-md" role="search">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            ref={inputRef}
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Search claim #, name or phone"
            aria-label="Search orders"
            className="h-9 w-full rounded-field border border-line bg-cloth pl-9 pr-10 text-[13.5px] text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
          <kbd
            className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-line px-1.5 py-0.5 text-[10px] text-muted md:block"
            aria-hidden="true"
          >
            /
          </kbd>
        </form>

        <div className="ml-auto flex items-center gap-2">
          <Link
            to="/orders"
            className="rounded-field p-2 text-ink-2 transition-colors hover:bg-cloth-2 hover:text-ink sm:hidden"
            aria-label="Search orders"
          >
            <Search className="h-5 w-5" />
          </Link>

          <Link
            to="/orders?new=1"
            className="inline-flex h-9 items-center gap-1.5 rounded-field bg-brand px-3 text-[13.5px] font-medium text-white transition-colors hover:bg-brand-hover"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span className="hidden xs:inline sm:inline">New order</span>
            <span className="sr-only xs:hidden sm:hidden">New order</span>
          </Link>
        </div>
      </div>
    </header>
  );
}

export default Topbar;
