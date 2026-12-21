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

  // PATCH /api/auth/me (own name fields only)
  updateMe: (data) => api.patch('/auth/me', data),

  // POST /api/auth/change-password
  changeMyPassword: (data) => api.post('/auth/change-password', data),
};

/**
 * Catalog API
 */
export const catalogApi = {
  // GET /api/services
  getServices: () => api.get('/services'),

  // GET /api/public/info (public shop info + delivery zones/slots)
  getPublicInfo: () => api.get('/public/info'),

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

  // Xendit QR payments (staff-shown QR: QRPh / GCash / Maya)
  // POST /api/orders/:id/payment-requests { channel, replacePending }
  createXenditPayment: (id, data) => api.post(`/orders/${id}/payment-requests`, data),

  // GET /api/orders/:id/payment-requests/latest
  getLatestXenditPayment: (id) => api.get(`/orders/${id}/payment-requests/latest`),

  // GET /api/orders/:id/payment-requests/:attemptId (reconciles against Xendit)
  getXenditPayment: (id, attemptId) => api.get(`/orders/${id}/payment-requests/${attemptId}`),

  // POST /api/orders/:id/payment-requests/:attemptId/refresh
  refreshXenditPayment: (id, attemptId) => api.post(`/orders/${id}/payment-requests/${attemptId}/refresh`),

  // POST /api/orders/:id/payment-requests/:attemptId/cancel
  cancelXenditPayment: (id, attemptId) => api.post(`/orders/${id}/payment-requests/${attemptId}/cancel`),

  // POST /api/orders/:id/payment-requests/:attemptId/simulate (test keys only)
  simulateXenditPayment: (id, attemptId) => api.post(`/orders/${id}/payment-requests/${attemptId}/simulate`),

  // PATCH /api/orders/:id/pay (legacy)
  markPaid: (id) => api.patch(`/orders/${id}/pay`),

  // GET /api/orders/stats
  getStats: () => api.get('/orders/stats'),

  // POST /api/orders/:id/weigh (record pickup weight, compute pending price)
  weigh: (id, weightKg) => api.post(`/orders/${id}/weigh`, { weightKg }),
};

/**
 * Deliveries API (staff pickup & return delivery management)
 */
export const deliveriesApi = {
  // GET /api/deliveries
  list: (params = {}) => api.get('/deliveries', params),

  // GET /api/deliveries/config
  config: () => api.get('/deliveries/config'),

  // GET /api/deliveries/riders
  riders: () => api.get('/deliveries/riders'),

  // GET /api/deliveries/:id
  get: (id) => api.get(`/deliveries/${id}`),

  // PATCH /api/deliveries/:id/assign
  assign: (id, riderId) => api.patch(`/deliveries/${id}/assign`, { riderId }),

  // PATCH /api/deliveries/:id/unassign
  unassign: (id) => api.patch(`/deliveries/${id}/unassign`),

  // PATCH /api/deliveries/:id/dispatch
  dispatch: (id) => api.patch(`/deliveries/${id}/dispatch`),

  // PATCH /api/deliveries/:id/deliver (pickup: { weightKg }; return: { payment? })
  deliver: (id, data = {}) => api.patch(`/deliveries/${id}/deliver`, data),

  // PATCH /api/deliveries/:id/fail
  fail: (id, reason) => api.patch(`/deliveries/${id}/fail`, { reason }),

  // PATCH /api/deliveries/:id/cancel
  cancel: (id, reason) => api.patch(`/deliveries/${id}/cancel`, { reason }),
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
 * Geo API (Philippine address directory — PSGC via backend proxy)
 */
export const geoApi = {
  regions: () => api.get('/geo/regions'),
  provincesByRegion: (regionCode) => api.get(`/geo/regions/${encodeURIComponent(regionCode)}/provinces`),
  citiesByRegion: (regionCode) => api.get(`/geo/regions/${encodeURIComponent(regionCode)}/cities-municipalities`),
  citiesByProvince: (provinceCode) => api.get(`/geo/provinces/${encodeURIComponent(provinceCode)}/cities-municipalities`),
  barangaysByCity: (cityCode) => api.get(`/geo/cities-municipalities/${encodeURIComponent(cityCode)}/barangays`),
};

/**
 * Customers API
 */
export const customersApi = {
  // GET /api/customers
  list: (params = {}) => api.get('/customers', params),

  // GET /api/customers/:id
  get: (id) => api.get(`/customers/${id}`),

  // POST /api/customers
  create: (data) => api.post('/customers', data),

  // PATCH /api/customers/:id
  update: (id, data) => api.patch(`/customers/${id}`, data),

  // GET /api/customers/search/phone/:phone
  findByPhone: (phone) => api.get(`/customers/search/phone/${encodeURIComponent(phone)}`),
};

/**
 * Employees API
 */
export const employeesApi = {
  // GET /api/employees
  list: (params = {}) => api.get('/employees', params),

  // GET /api/employees/:id
  get: (id) => api.get(`/employees/${id}`),

  // POST /api/employees
  create: (data) => api.post('/employees', data),

  // PATCH /api/employees/:id
  update: (id, data) => api.patch(`/employees/${id}`, data),

  // PATCH /api/employees/:id/password
  changePassword: (id, newPassword) => api.patch(`/employees/${id}/password`, { newPassword }),

  // GET /api/employees/roles/list
  getRoles: () => api.get('/employees/roles/list'),

  // GET /api/employees/permissions/list
  getPermissions: () => api.get('/employees/permissions/list'),

  // GET /api/employees/roles/:roleId/permissions
  getRolePermissions: (roleId) => api.get(`/employees/roles/${roleId}/permissions`),

  // POST /api/employees/roles/:roleId/permissions
  setRolePermissions: (roleId, permissionIds) => api.post(`/employees/roles/${roleId}/permissions`, { permissionIds }),
};

/**
 * Services API (management endpoints)
 */
export const servicesApi = {
  // GET /api/services/list
  list: (params = {}) => api.get('/services/list', params),

  // GET /api/services/:id
  get: (id) => api.get(`/services/${id}`),

  // POST /api/services
  create: (data) => api.post('/services', data),

  // PATCH /api/services/:id
  update: (id, data) => api.patch(`/services/${id}`, data),

  // PATCH /api/services/:id/deactivate
  deactivate: (id) => api.patch(`/services/${id}/deactivate`),
};

/**
 * Addons API (mounted under /services)
 */
export const addonsApi = {
  // GET /api/services/addons/list
  list: (params = {}) => api.get('/services/addons/list', params),

  // GET /api/services/addons/:id
  get: (id) => api.get(`/services/addons/${id}`),

  // POST /api/services/addons
  create: (data) => api.post('/services/addons', data),

  // PATCH /api/services/addons/:id
  update: (id, data) => api.patch(`/services/addons/${id}`, data),

  // PATCH /api/services/addons/:id/deactivate
  deactivate: (id) => api.patch(`/services/addons/${id}/deactivate`),
};

/**
 * Settings API
 */
export const settingsApi = {
  // GET /api/settings
  get: () => api.get('/settings'),

  // PATCH /api/settings
  update: (data) => api.patch('/settings', data),

  // GET /api/settings/hours/:day
  getHours: (day) => api.get(`/settings/hours/${day}`),

  // GET /api/settings/open/:day
  isOpen: (day) => api.get(`/settings/open/${day}`),

  // Delivery zones (OWNER only): GET/POST /api/settings/delivery-zones
  listZones: () => api.get('/settings/delivery-zones'),
  createZone: (data) => api.post('/settings/delivery-zones', data),
  updateZone: (id, data) => api.patch(`/settings/delivery-zones/${id}`, data),
  deleteZone: (id) => api.delete(`/settings/delivery-zones/${id}`),
};

/**
 * Health Check
 */
export const healthApi = {
  check: () => api.get('/health'),
};

export default api;