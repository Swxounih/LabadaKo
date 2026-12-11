/**
 * useAuth Hook
 * Manages authentication state on the frontend
 */
import { useState, useEffect, useCallback } from 'react';
import { authApi } from '../services/api';

export function useAuth() {
  const [user, setUser] = useState(null);
  const [permissions, setPermissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchMe = useCallback(async () => {
    try {
      setLoading(true);
      const data = await authApi.me();
      setUser(data.user);
      setPermissions(data.permissions || []);
      setError(null);
    } catch (err) {
      if (err.status === 401) {
        setUser(null);
        setPermissions([]);
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const login = useCallback(async (username, password) => {
    setError(null);
    setLoading(true);
    try {
      const data = await authApi.login({ username, password });
      setUser(data.user);
      setPermissions(data.permissions || []);
      return { success: true };
    } catch (err) {
      setError(err.message || 'Login failed');
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setUser(null);
      setPermissions([]);
    }
  }, []);

  const hasPermission = useCallback((permission) => {
    return permissions.includes(permission);
  }, [permissions]);

  const hasRole = useCallback((...roles) => {
    return user && roles.includes(user.roleName);
  }, [user]);

  // Initial auth check
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await fetchMe();
      if (cancelled) return;
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchMe]);

  return {
    user,
    permissions,
    loading,
    error,
    login,
    logout,
    fetchMe,
    hasPermission,
    hasRole,
    isAuthenticated: !!user,
  };
}