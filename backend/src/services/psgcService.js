/**
 * PSGC Service
 * Server-side client for the Philippine Standard Geographic Code API
 * (https://psgc.billyjamesramos.com/api/v1) with an in-memory TTL cache and
 * in-flight request de-duplication.
 *
 * Notes from the API contract:
 * - Codes are 10-digit strings (e.g. "0403404000"); always treated as strings.
 * - Responses are paginated: { data, meta: { total, page, limit, totalPages, hasNextPage } }.
 *   List helpers omit `limit` (each endpoint has its own max/default) and follow pages.
 * - Trailing slashes trigger a 308 redirect; paths are built without one.
 * - No API key. CORS is open, but the app always proxies through the backend.
 */
const { AppError } = require('../middleware/errorHandler');

const BASE_URL = 'https://psgc.billyjamesramos.com/api/v1';
const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_MAX_ENTRIES = 400;
const MAX_PAGES = 50;
const PSGC_CODE_RE = /^\d{10}$/;

function upstreamError(message, statusCode = 502) {
  const err = new AppError(message || 'Address directory is temporarily unavailable.', statusCode);
  err.code = 'PSGC_UNAVAILABLE';
  return err;
}

function isPsgcCode(value) {
  return typeof value === 'string' && PSGC_CODE_RE.test(value.trim());
}

function toEntry(row) {
  return { code: row.code, name: row.name };
}

function toCity(row) {
  return { code: row.code, name: row.name, type: row.type === 'City' ? 'City' : 'Mun' };
}

function normalizeList(rows, mapper) {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((row) => row && typeof row.code === 'string' && typeof row.name === 'string')
    .map(mapper);
}

function normalizeCodeDetails(payload) {
  const data = payload?.data;
  if (!data || typeof data.code !== 'string') return null;
  const ancestry = payload.ancestry || {};
  const pick = (entry) => (
    entry && typeof entry.code === 'string' && entry.code
      ? { code: entry.code, name: String(entry.name || '') }
      : null
  );
  return {
    code: data.code,
    name: String(data.name || ''),
    level: data.level || null,
    regionCode: data.regionCode || null,
    provinceCode: data.provinceCode || null,
    ancestry: {
      region: pick(ancestry.region),
      province: pick(ancestry.province),
      cityMunicipality: pick(ancestry.cityMunicipality),
      subMunicipality: pick(ancestry.subMunicipality),
    },
  };
}

/**
 * Create a PSGC service instance. Options allow tests to inject a mock fetch.
 */
function createPsgcService({
  fetchImpl = (...args) => globalThis.fetch(...args),
  baseUrl = BASE_URL,
  ttlMs = DEFAULT_TTL_MS,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxEntries = DEFAULT_MAX_ENTRIES,
} = {}) {
  const cache = new Map();
  const inflight = new Map();
  const root = baseUrl.replace(/\/+$/, '');

  function readCache(key) {
    const entry = cache.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      cache.delete(key);
      return undefined;
    }
    return entry.value;
  }

  function writeCache(key, value) {
    if (!cache.has(key) && cache.size >= maxEntries) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) cache.delete(oldestKey);
    }
    cache.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  function load(key, loader) {
    const hit = readCache(key);
    if (hit !== undefined) return Promise.resolve(hit);
    if (inflight.has(key)) return inflight.get(key);
    const promise = (async () => {
      const value = await loader();
      writeCache(key, value);
      return value;
    })();
    inflight.set(key, promise);
    promise.finally(() => inflight.delete(key)).catch(() => {});
    return promise;
  }

  async function request(path) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetchImpl(`${root}${path}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
    } catch (err) {
      if (err?.name === 'AbortError' || err?.name === 'TimeoutError') {
        throw upstreamError('Address directory timed out. Please try again.');
      }
      throw upstreamError('Address directory is unreachable. Please try again.');
    } finally {
      clearTimeout(timer);
    }

    if (response.status === 404) {
      const notFound = new Error('Not found');
      notFound.statusCode = 404;
      return null;
    }
    if (!response.ok) {
      throw upstreamError(`Address directory error (HTTP ${response.status}).`);
    }
    try {
      return await response.json();
    } catch {
      throw upstreamError('Address directory returned an invalid response.');
    }
  }

  async function fetchList(basePath) {
    // Do not pass `limit`: each endpoint has its own maximum (100 for
    // regions/provinces, 500 for province cities, 1000 for barangays) and its
    // own default that already fits the whole list in one page. Follow
    // pagination defensively in case that changes.
    const items = [];
    let page = 1;
    do {
      const payload = await request(`${basePath}?page=${page}`);
      if (Array.isArray(payload?.data)) items.push(...payload.data);
      const meta = payload?.meta || {};
      const totalPages = Number(meta.totalPages || 1);
      const hasNext = typeof meta.hasNextPage === 'boolean'
        ? meta.hasNextPage
        : Number.isFinite(totalPages) && page < totalPages;
      if (!hasNext || page >= MAX_PAGES) break;
      page += 1;
    } while (true);
    return items;
  }

  const getRegions = () => load(
    'regions',
    async () => normalizeList(await fetchList('/regions'), toEntry)
  );

  const getProvincesByRegion = (regionCode) => load(
    `regions:${regionCode}:provinces`,
    async () => normalizeList(await fetchList(`/regions/${regionCode}/provinces`), toEntry)
  );

  const getCitiesByRegion = (regionCode) => load(
    `regions:${regionCode}:cities`,
    async () => normalizeList(await fetchList(`/regions/${regionCode}/cities-municipalities`), toCity)
  );

  const getCitiesByProvince = (provinceCode) => load(
    `provinces:${provinceCode}:cities`,
    async () => normalizeList(await fetchList(`/provinces/${provinceCode}/cities-municipalities`), toCity)
  );

  const getBarangaysByCity = (cityCode) => load(
    `cities:${cityCode}:barangays`,
    async () => normalizeList(await fetchList(`/cities-municipalities/${cityCode}/barangays`), toEntry)
  );

  /**
   * Look up one code (region / province / city / municipality / barangay).
   * Returns null when the directory responds 404; throws PSGC_UNAVAILABLE when
   * the directory itself cannot be reached.
   */
  async function getCodeDetails(code) {
    if (!isPsgcCode(code)) return null;
    const normalizedCode = String(code).trim();
    return load(`code:${normalizedCode}`, async () => {
      const payload = await request(`/codes/${normalizedCode}`);
      return payload ? normalizeCodeDetails(payload) : null;
    });
  }

  function clearCache() {
    cache.clear();
  }

  return {
    getRegions,
    getProvincesByRegion,
    getCitiesByRegion,
    getCitiesByProvince,
    getBarangaysByCity,
    getCodeDetails,
    clearCache,
  };
}

const defaultService = createPsgcService();

module.exports = {
  createPsgcService,
  isPsgcCode,
  PSGC_CODE_RE,
  BASE_URL,
  ...defaultService,
};
