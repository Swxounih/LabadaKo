/**
 * API Service v2
 * Centralized API client for backend communication
 * Includes credentials for session cookies
 */

// API base URL - defaults to local development
const API_BASE = import.meta.env.VITE_API_BASE || '/api';

/**
 * Generic fetch wrapper with error handling
 * @param {string} endpoint - API endpoint
 * @param {RequestInit} options - Fetch options
 * @returns {Promise<any>} Response data
 */
async function request(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;

  const config = {
    credentials: 'include', // Include cookies for session auth
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  };

  // Handle body serialization
  if (config.body && typeof config.body === 'object' && !(config.body instanceof FormData)) {
    config.body = JSON.stringify(config.body);
  }

  try {
    const response = await fetch(url, config);

    // Parse JSON response
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      // Create error with status and message
      const error = new Error(data.error || `HTTP ${response.status}`);
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return data;
  } catch (error) {
    // Network or parsing errors
    if (!error.status) {
      error.message = error.message || 'Network error. Please check your connection.';
      error.status = 0;
    }
    throw error;
  }
}

/**
 * HTTP Methods
 */
export const api = {
  get: (endpoint, params) => {
    const query = new URLSearchParams();
    Object.entries(params || {}).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query.set(key, value);
      }
    });
    const queryString = query.toString() ? `?${query}` : '';
    return request(`${endpoint}${queryString}`);
  },

  post: (endpoint, body) => request(endpoint, { method: 'POST', body }),

  patch: (endpoint, body) => request(endpoint, { method: 'PATCH', body }),

  put: (endpoint, body) => request(endpoint, { method: 'PUT', body }),

  delete: (endpoint) => request(endpoint, { method: 'DELETE' }),
};

/**
 * Auth API
 */
export const authApi = {
  // POST /api/auth/login
  login: (data) => api.post('/auth/login', data),

  // POST /api/auth/logout
  logout: () => api.post('/auth/logout'),

  // GET /api/auth/me
  me: () => api.get('/auth/me'),
};

/**
 * Catalog API
 */
export const catalogApi = {
  // GET /api/services
  getServices: () => api.get('/services'),

  // POST /api/quote
  getQuote: (data) => api.post('/quote', data),

  // POST /api/change
  getChange: (data) => api.post('/change', data),
};

/**
 * Orders API
 */
export const ordersApi = {
  // GET /api/orders
  list: (params = {}) => api.get('/orders', params),

  // POST /api/orders
  create: (data) => api.post('/orders', data),

  // GET /api/orders/:id
  get: (id) => api.get(`/orders/${id}`),

  // PATCH /api/orders/:id/status
  updateStatus: (id, status, changedBy) => api.patch(`/orders/${id}/status`, { status, changedBy }),

  // POST /api/orders/:id/payments (new payment endpoint)
  recordPayment: (id, data) => api.post(`/orders/${id}/payments`, data),

  // GET /api/orders/:id/payments
  getPayments: (id) => api.get(`/orders/${id}/payments`),

  // PATCH /api/orders/:id/pay (legacy)
  markPaid: (id) => api.patch(`/orders/${id}/pay`),

  // GET /api/orders/stats
  getStats: () => api.get('/orders/stats'),
};

/**
 * Tracking API
 */
export const trackApi = {
  // GET /api/track/:claimNo
  lookup: (claimNo) => api.get(`/track/${encodeURIComponent(claimNo)}`),
};

/**
 * Reports API
 */
export const reportsApi = {
  // GET /api/reports/unclaimed
  unclaimed: (params = {}) => api.get('/reports/unclaimed', params),

  // GET /api/reports/daily
  daily: (params = {}) => api.get('/reports/daily', params),

  // GET /api/reports/range
  range: (params = {}) => api.get('/reports/range', params),
};

/**
 * Health Check
 */
export const healthApi = {
  check: () => api.get('/health'),
};

export default api;