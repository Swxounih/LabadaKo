import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { useAuth } from './hooks/useAuth';
import { AppShell } from './components/layout';
import { Dashboard, Landing, Login, Orders, Deliveries, Reports, Tracking, Customers, Employees, Services, Settings, Profile, PaymentResult } from './pages';
import './index.css';

/**
 * RequireAuth Wrapper
 * Redirects to /login if not authenticated, preserving intended destination
 */
function RequireAuth({ children }) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cotton">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-brand border-t-transparent" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: window.location.pathname }} replace />;
  }

  return children;
}

/**
 * RequireOwner Wrapper
 * OWNER-only staff pages (employees, settings). Authenticated non-owners
 * are redirected to the dashboard; the API enforces the same rule with 403.
 */
function RequireOwner({ children }) {
  const { user, isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cotton">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-brand border-t-transparent" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: window.location.pathname }} replace />;
  }

  if (user?.roleName !== 'OWNER') {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

/**
 * PublicLayout Wrapper
 * For pages that don't need the AppShell
 */
function PublicLayout() {
  return (
    <div className="min-h-screen bg-cotton">
      <Outlet />
    </div>
  );
}

/**
 * App routes.
 * Public: landing page, order tracking, login.
 * Staff: dashboard, orders, reports inside the persistent shell (require auth).
 */
function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public routes */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<Landing />} />
          <Route path="/track" element={<Tracking />} />
          <Route path="/login" element={<Login />} />
          <Route path="/payment-result" element={<PaymentResult />} />
        </Route>

        {/* Protected staff routes */}
        <Route element={<RequireAuth><AppShell /></RequireAuth>}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/deliveries" element={<Deliveries />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/customers" element={<Customers />} />
          <Route path="/employees" element={<RequireOwner><Employees /></RequireOwner>} />
          <Route path="/services" element={<Services />} />
          <Route path="/settings" element={<RequireOwner><Settings /></RequireOwner>} />
          <Route path="/profile" element={<Profile />} />
        </Route>

        {/* 404 fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;