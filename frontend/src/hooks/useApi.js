import { useState, useCallback, useEffect, useRef } from 'react';

/**
 * useApi Hook
 * Generic hook for API calls with loading, error, and data states
 *
 * @param {Function} apiFn - API function to call
 * @param {Object} options - Options
 * @param {boolean} options.immediate - Call immediately on mount
 * @param {Array} options.deps - Dependencies to trigger refetch
 * @returns {Object} { data, loading, error, execute, refetch }
 */
export function useApi(apiFn, options = {}) {
  const { immediate = true, deps = [] } = options;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(immediate);
  const [error, setError] = useState(null);

  const mountedRef = useRef(true);
  const abortControllerRef = useRef(null);

  const execute = useCallback(async (...args) => {
    // Cancel previous request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    abortControllerRef.current = new AbortController();

    setLoading(true);
    setError(null);

    try {
      // Pass signal as last arg only if apiFn supports it (for fetch-based APIs)
      const result = await apiFn(...args);
      if (mountedRef.current) {
        setData(result);
        setError(null);
      }
      return result;
    } catch (err) {
      if (mountedRef.current && err.name !== 'AbortError') {
        setError(err);
        setData(null);
      }
      throw err;
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [apiFn]);

  const refetch = useCallback(() => {
    return execute();
  }, [execute]);

  // Cleanup on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  // Execute on mount and when deps change
  useEffect(() => {
    if (immediate) {
      // Defer to avoid synchronous setState in effect (lint: react-hooks/set-state-in-effect)
      const timeoutId = setTimeout(() => {
        execute();
      }, 0);
      return () => clearTimeout(timeoutId);
    }
  }, [immediate, execute, ...deps]);

  return { data, loading, error, execute, refetch };
}

/**
 * useMutation Hook
 * Hook for mutations (POST, PATCH, DELETE) with optimistic updates support
 *
 * @param {Function} mutationFn - Mutation function
 * @param {Object} options - Options
 * @param {Function} options.onSuccess - Success callback
 * @param {Function} options.onError - Error callback
 * @returns {Object} { mutate, loading, error, reset }
 */
export function useMutation(mutationFn, options = {}) {
  const { onSuccess, onError } = options;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const mutate = useCallback(async (...args) => {
    setLoading(true);
    setError(null);

    try {
      const result = await mutationFn(...args);
      onSuccess?.(result);
      return result;
    } catch (err) {
      setError(err);
      onError?.(err);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [mutationFn, onSuccess, onError]);

  const reset = useCallback(() => {
    setError(null);
    setLoading(false);
  }, []);

  return { mutate, loading, error, reset };
}

/**
 * useDebounce Hook
 * Debounce a value
 *
 * @param {any} value - Value to debounce
 * @param {number} delay - Delay in ms
 * @returns {any} Debounced value
 */
export function useDebounce(value, delay = 300) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
}

/**
 * useLocalStorage Hook
 * Persist state in localStorage
 *
 * @param {string} key - Storage key
 * @param {any} initialValue - Initial value
 * @returns [value, setValue] - State and setter
 */
export function useLocalStorage(key, initialValue) {
  const [storedValue, setStoredValue] = useState(() => {
    try {
      const item = window.localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch (error) {
      console.warn(`Error reading localStorage key "${key}":`, error);
      return initialValue;
    }
  });

  const setValue = useCallback((value) => {
    try {
      const valueToStore = value instanceof Function ? value(storedValue) : value;
      setStoredValue(valueToStore);
      window.localStorage.setItem(key, JSON.stringify(valueToStore));
    } catch (error) {
      console.warn(`Error setting localStorage key "${key}":`, error);
    }
  }, [key, storedValue]);

  return [storedValue, setValue];
}

export default useApi;