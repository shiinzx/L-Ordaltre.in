import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' }
});

// Request interceptor - attach admin token for /admin routes, EO token otherwise,
// never clobber an explicit Authorization, and always attach customer token on its own header.
api.interceptors.request.use(config => {
  config.headers = config.headers || {};
  const url = config.url || '';
  const isAdminCall = typeof url === 'string' && url.startsWith('/admin');
  if (!config.headers.Authorization && !config.headers.authorization) {
    const token = isAdminCall
      ? (localStorage.getItem('lordaltren-admin-token') || localStorage.getItem('lordaltren-token'))
      : localStorage.getItem('lordaltren-token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  try {
    const cToken = localStorage.getItem('lordaltren-customer-token');
    if (cToken && !config.headers['x-customer-token']) {
      config.headers['x-customer-token'] = cToken;
    }
  } catch { /* ignore */ }
  return config;
});

// Response interceptor - handle errors
api.interceptors.response.use(
  response => response,
  error => {
    const url = error.config?.url || '';
    const isCustomerCall = typeof url === 'string' && url.includes('/customer/');
    const isAdminCall = typeof url === 'string' && url.startsWith('/admin');
    // Only clear EO token on 401 (expired/invalid JWT), NEVER on 403 business-rule errors (e.g. EVENT_LIMIT_REACHED)
    if (error.response?.status === 401 && !isCustomerCall && !isAdminCall) {
      localStorage.removeItem('lordaltren-token');
    }
    return Promise.reject(error);
  }
);

export default api;
