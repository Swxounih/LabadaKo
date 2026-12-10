import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { MainLayout, PublicLayout } from './components/layout';
import { Dashboard, Reports, Tracking, Landing } from './pages';
import './index.css';

/**
 * Main App Component with Routing
 */
function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<Landing />} />
        <Route path="/track" element={
          <PublicLayout>
            <Tracking />
          </PublicLayout>
        } />

        {/* Staff routes (protected in future) */}
        <Route element={<MainLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="reports" element={<Reports />} />
        </Route>

        {/* Redirect unknown routes to landing */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;