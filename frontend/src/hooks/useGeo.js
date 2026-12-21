import { useCallback, useEffect, useState } from 'react';
import { geoApi } from '../services/api';

/**
 * PSGC geo lists (regions / provinces / cities-municipalities / barangays)
 * fetched through the backend proxy with a module-level cache so the shop
 * address, delivery municipality and zone barangay pickers share responses.
 */
const geoCache = new Map();

async function fetchGeoList(kind, code) {
  switch (kind) {
    case 'regions': {
      const data = await geoApi.regions();
      return data?.regions || [];
    }
    case 'provinces': {
      const data = await geoApi.provincesByRegion(code);
      return data?.provinces || [];
    }
    case 'regionCities': {
      const data = await geoApi.citiesByRegion(code);
      return data?.citiesMunicipalities || [];
    }
    case 'provinceCities': {
      const data = await geoApi.citiesByProvince(code);
      return data?.citiesMunicipalities || [];
    }
    case 'barangays': {
      const data = await geoApi.barangaysByCity(code);
      return data?.barangays || [];
    }
    default:
      return [];
  }
}

export function loadGeoList(kind, code = '') {
  const key = `${kind}:${code || ''}`;
  if (!geoCache.has(key)) {
    const promise = fetchGeoList(kind, code || '').catch((err) => {
      geoCache.delete(key);
      throw err;
    });
    geoCache.set(key, promise);
  }
  return geoCache.get(key);
}

export function clearGeoCache() {
  geoCache.clear();
}

/**
 * Load one geo list. `kind`: 'regions' | 'provinces' | 'regionCities' |
 * 'provinceCities' | 'barangays'. Returns { data, loading, error, retry }.
 */
export function useGeoList(kind, code = '', enabled = true) {
  const active = Boolean(enabled) && (kind === 'regions' || Boolean(code));
  const normalizedCode = code || '';
  const key = active ? `${kind}:${normalizedCode}` : '';
  const [result, setResult] = useState({ key: '', data: null, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    loadGeoList(kind, normalizedCode).then(
      (data) => {
        if (!cancelled) setResult({ key, data, error: null });
      },
      (error) => {
        if (!cancelled) setResult({ key, data: null, error });
      }
    );
    return () => {
      cancelled = true;
    };
  }, [key, kind, normalizedCode, attempt]);

  const fresh = Boolean(key) && result.key === key;
  const loading = Boolean(key) && !fresh;
  const data = fresh ? result.data : null;
  const error = fresh ? result.error : null;

  const retry = useCallback(() => {
    if (!key) return;
    geoCache.delete(key);
    setResult({ key: '', data: null, error: null });
    setAttempt((n) => n + 1);
  }, [key]);

  return { data, loading, error, retry };
}
