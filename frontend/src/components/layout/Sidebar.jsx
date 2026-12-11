import { useEffect, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  BarChart3,
  ClipboardList,
  LayoutDashboard,
  Pin,
  PinOff,
  Search,
  Store,
  Users,
  Settings,
  Package,
  UserCog,
  X,
} from 'lucide-react';
import { cn } from '../../utils';
import { Logo } from '../ui';
import { useAuth } from '../../hooks/useAuth';

const primaryNav = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/orders', label: 'Orders', icon: ClipboardList },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/customers', label: 'Customers', icon: Users },
  { to: '/services', label: 'Services', icon: Package },
];

const ownerNav = [
  { to: '/employees', label: 'Employees', icon: UserCog },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const secondaryNav = [
  { href: '/track', label: 'Track an order', icon: Search, external: true },
  { to: '/', label: 'Public site', icon: Store },
];

function NavItem({ item, expanded, onNavigate }) {
  return (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      title={expanded ? undefined : item.label}
      className={({ isActive }) =>
        cn(
          'relative flex h-10 items-center rounded-field text-[13.5px] font-medium transition-colors duration-150',
          expanded ? 'gap-3 px-3' : 'justify-center px-0',
          isActive
            ? 'bg-white/10 text-nav-ink'
            : 'text-nav-muted hover:bg-white/[0.06] hover:text-nav-ink'
        )
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={cn(
              'absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full transition-colors',
              isActive ? 'bg-nav-edge' : 'bg-transparent'
            )}
            aria-hidden="true"
          />
          <item.icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
          <span
            className={cn(
              'truncate whitespace-nowrap transition-opacity duration-150',
              expanded ? 'opacity-100' : 'pointer-events-none w-0 opacity-0'
            )}
          >
            {item.label}
          </span>
        </>
      )}
    </NavLink>
  );
}

function SecondaryLink({ item, expanded, onNavigate }) {
  const content = (
    <>
      <item.icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
      <span
        className={cn(
          'truncate whitespace-nowrap transition-opacity duration-150',
          expanded ? 'opacity-100' : 'pointer-events-none w-0 opacity-0'
        )}
      >
        {item.label}
      </span>
    </>
  );

  const classes = cn(
    'flex h-10 items-center rounded-field text-[13.5px] font-medium text-nav-muted transition-colors duration-150 hover:bg-white/[0.06] hover:text-nav-ink',
    expanded ? 'gap-3 px-3' : 'justify-center px-0'
  );

  if (item.external) {
    return (
      <a href={item.href} target="_blank" rel="noreferrer" title={expanded ? undefined : item.label} className={classes}>
        {content}
      </a>
    );
  }

  return (
    <Link to={item.to} onClick={onNavigate} title={expanded ? undefined : item.label} className={classes}>
      {content}
    </Link>
  );
}

function SidebarContents({ expanded, pinned, onTogglePin, onNavigate, mobile = false }) {
  const { user } = useAuth();
  const isOwner = user?.roleName === 'OWNER';

  return (
    <>
      <div className={cn('flex h-16 shrink-0 items-center border-b border-white/[0.08] px-4', expanded ? 'justify-between' : 'justify-center')}>
        <Link to="/dashboard" onClick={onNavigate} className="rounded-md" aria-label="LabadaKo dashboard">
          <Logo tone="nav" showWordmark={expanded} />
        </Link>
        {mobile && (
          <button
            type="button"
            onClick={onNavigate}
            className="rounded-field p-2 text-nav-muted hover:bg-white/10 hover:text-nav-ink"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto overflow-x-hidden px-3 py-4" aria-label="Main">
        {primaryNav.map((item) => (
          <NavItem key={item.to} item={item} expanded={expanded} onNavigate={onNavigate} />
        ))}
        {isOwner && ownerNav.map((item) => (
          <NavItem key={item.to} item={item} expanded={expanded} onNavigate={onNavigate} />
        ))}
      </nav>

      <div className="space-y-1 border-t border-white/[0.08] px-3 py-3">
        {secondaryNav.map((item) => (
          <SecondaryLink key={item.label} item={item} expanded={expanded} onNavigate={onNavigate} />
        ))}

        {!mobile && (
          <button
            type="button"
            onClick={onTogglePin}
            aria-pressed={pinned}
            title={expanded ? undefined : pinned ? 'Unpin sidebar' : 'Pin sidebar'}
            className={cn(
              'flex h-10 w-full items-center rounded-field text-[13.5px] font-medium text-nav-muted transition-colors duration-150 hover:bg-white/[0.06] hover:text-nav-ink',
              expanded ? 'gap-3 px-3' : 'justify-center px-0'
            )}
          >
            {pinned ? (
              <PinOff className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <Pin className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
            )}
            <span className={cn('whitespace-nowrap transition-opacity', expanded ? 'opacity-100' : 'pointer-events-none w-0 opacity-0')}>
              {pinned ? 'Unpin sidebar' : 'Keep sidebar open'}
            </span>
          </button>
        )}
      </div>
    </>
  );
}

export function Sidebar({ pinned, onTogglePin, mobileOpen, onMobileClose }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const closeRef = useRef(null);

  const expanded = pinned || hovered || focused;

  useEffect(() => {
    if (!mobileOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = setTimeout(() => closeRef.current?.focus(), 0);

    const onKeyDown = (event) => {
      if (event.key === 'Escape') onMobileClose();
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      clearTimeout(timer);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen, onMobileClose]);

  return (
    <>
      <aside
        className={cn(
          'app-sidebar fixed inset-y-0 left-0 z-40 hidden flex-col overflow-hidden bg-nav text-nav-ink transition-[width,box-shadow] duration-200 ease-out lg:flex',
          expanded ? 'w-[248px] shadow-float' : 'w-[76px]'
        )}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
        }}
        aria-label="LabadaKo navigation"
      >
        <SidebarContents
          expanded={expanded}
          pinned={pinned}
          onTogglePin={onTogglePin}
          onNavigate={() => setHovered(false)}
        />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 animate-fade bg-ink/50 backdrop-blur-[2px]"
            onClick={onMobileClose}
            aria-hidden="true"
          />
          <aside
            className="absolute inset-y-0 left-0 flex w-[272px] animate-drawer flex-col bg-nav text-nav-ink"
            aria-label="LabadaKo navigation"
            ref={closeRef}
            tabIndex={-1}
          >
            <SidebarContents
              expanded
              pinned
              onTogglePin={onTogglePin}
              onNavigate={onMobileClose}
              mobile
            />
          </aside>
        </div>
      )}
    </>
  );
}

export default Sidebar;
