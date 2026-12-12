/**
 * Login Page
 * Staff authentication page
 */
import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { Button, LogoMark } from '../components/ui';
import heroBg from '../assets/landing/hero-bg.jpg';

export function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { login, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  console.log('Login component rendering, authLoading:', authLoading);

  // Get redirect target from query or state
  const from = location.state?.from?.pathname || '/dashboard';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const result = await login(username, password);
    if (result.success) {
      navigate(from, { replace: true });
    } else {
      setError(result.error || 'Login failed');
    }
    setLoading(false);
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-cotton px-4">
      {/* TEMP background: darken the hero photo so it blends behind the white card. */}
      <div
        className="pointer-events-none absolute inset-0 bg-cover bg-center"
        aria-hidden="true"
        style={{ backgroundImage: `url(${heroBg})` }}
      />
      <div className="pointer-events-none absolute inset-0 bg-black/45" aria-hidden="true" />
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/35"
        aria-hidden="true"
      />
      <div className="relative w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <LogoMark className="mx-auto h-16 w-16" />
          <h1 className="mt-4 text-2xl font-bold text-white">
            LabadaKo Staff Portal
          </h1>
          <p className="mt-2 text-white/80">
            Sign in to access the dashboard
          </p>
        </div>

        {/* Login Form */}
        <div className="bg-cloth rounded-xl shadow-float border border-line p-8">
          {error && (
            <div className="mb-6 p-4 bg-danger-soft border border-danger/25 rounded-lg text-danger text-sm" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label htmlFor="username" className="block text-sm font-medium text-ink-2 mb-1">
                Username
              </label>
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-4 py-3 border border-line rounded-lg bg-cloth text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-ink transition"
                placeholder="Enter your username"
                disabled={loading}
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-ink-2 mb-1">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 border border-line rounded-lg bg-cloth text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-ink transition"
                placeholder="Enter your password"
                disabled={loading}
              />
            </div>

            <Button
              type="submit"
              className="w-full py-3"
              disabled={loading}
              loading={loading}
            >
              Sign In
            </Button>
          </form>

          {/* Demo credentials hint */}
          <div className="mt-6 p-4 bg-cloth-2 rounded-lg text-xs text-ink-2">
            <p className="font-medium mb-1">Demo Credentials:</p>
            <p><code>owner</code> / <code>changeme123</code> (Owner)</p>
            <p><code>staff</code> / <code>changeme123</code> (Employee)</p>
          </div>
        </div>

        <p className="mt-6 text-center text-sm text-white/70">
          LabadaKo Laundry POS &copy; 2025
        </p>
      </div>
    </div>
  );
}

export default Login;