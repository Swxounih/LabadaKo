import { Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, FileText, Search, Package, ArrowLeft } from 'lucide-react';
import { Button } from '../ui';

/**
 * Header Component
 * Navigation header for staff pages
 */
export function Header({ showBack = false, onBack, title = 'LabadaKo' }) {
  const location = useLocation();
  const isStaff = location.pathname.startsWith('/staff') || location.pathname === '/';
  const isReports = location.pathname === '/reports';
  const isTracking = location.pathname === '/track';

  const navItems = [
    { path: '/', label: 'Orders', icon: LayoutDashboard, exact: true },
    { path: '/reports', label: 'Reports', icon: FileText },
    { path: '/track', label: 'Track Order', icon: Search },
  ];

  const getActiveStyle = (path, exact = false) => {
    if (exact) {
      return location.pathname === path;
    }
    return location.pathname.startsWith(path);
  };

  return (
    <header className="bg-sky-700 text-white shadow-sm sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex items-center h-16 gap-6">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 font-bold text-lg hover:opacity-80 transition-opacity">
            <Package className="w-6 h-6" />
            <span>{title}</span>
          </Link>

          {/* Navigation */}
          {isStaff && (
            <nav className="flex-1 flex items-center gap-1 ml-4" aria-label="Main navigation">
              {navItems.map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`
                    flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors
                    ${getActiveStyle(item.path, item.exact)
                      ? 'bg-sky-600 text-white'
                      : 'text-sky-100 hover:bg-sky-600/80 hover:text-white'
                    }
                  `}
                  aria-current={getActiveStyle(item.path, item.exact) ? 'page' : undefined}
                >
                  <item.icon className="w-4 h-4" aria-hidden="true" />
                  {item.label}
                </Link>
              ))}
            </nav>
          )}

          {/* Back button for public pages */}
          {(showBack || isTracking) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onBack || (() => window.history.back())}
              className="text-white hover:bg-white/10"
            >
              <ArrowLeft className="w-4 h-4 mr-1" />
              Back
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}

export default Header;