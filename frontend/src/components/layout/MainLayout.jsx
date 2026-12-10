import { Outlet } from 'react-router-dom';
import { Header } from './Header';

/**
 * Main Layout Component
 * Wrapper for staff pages with header and main content area
 */
export function MainLayout({ title = 'LabadaKo' }) {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex flex-col">
      <Header title={title} />
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}

/**
 * Public Layout Component
 * Simplified layout for public pages (tracking)
 */
export function PublicLayout({ title = 'LabadaKo', children }) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-100 to-white dark:from-sky-900 dark:to-slate-900 flex flex-col">
      <Header title={title} showBack />
      <main className="flex-1 max-w-md mx-auto w-full px-4 py-12">
        {children}
      </main>
    </div>
  );
}

export default MainLayout;