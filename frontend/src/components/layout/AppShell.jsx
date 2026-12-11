import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useLocalStorage } from '../../hooks';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import { cn } from '../../utils';

/**
 * AppShell — persistent navigation for staff pages.
 * Unpinned, the rail expands on hover/focus and settles back when left alone.
 */
export function AppShell() {
  const { user, logout, loading } = useAuth();
  const [pinned, setPinned] = useLocalStorage('labadako.sidebar.pinned', window.innerWidth >= 1280);
  const [mobileOpen, setMobileOpen] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cotton">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cotton">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-field focus:bg-brand focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>

      <Sidebar
        pinned={pinned}
        onTogglePin={() => setPinned((current) => !current)}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
      />

      <div
        className={cn(
          'flex min-h-screen flex-col transition-[padding-left] duration-200 ease-out',
          pinned ? 'lg:pl-[248px]' : 'lg:pl-[76px]'
        )}
      >
        <Topbar
          onOpenNav={() => setMobileOpen(true)}
          user={user}
          onLogout={logout}
        />
        <main
          id="main"
          className="app-main mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 sm:py-7 lg:px-7"
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default AppShell;