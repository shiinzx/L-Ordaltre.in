import { createContext, useContext, useCallback, useEffect, useMemo, useState } from 'react';
import api from '../services/api';

const TOKEN_KEY = 'lordaltren-customer-token';
const CUSTOMER_KEY = 'lordaltren-customer';
const PENDING_KEY = 'lordaltren-pending-checkout';

const CustomerContext = createContext(null);

export const getCustomerToken = () => {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
};

export const getPendingCheckout = () => {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
};

export const setPendingCheckout = (val) => {
  try {
    if (!val) localStorage.removeItem(PENDING_KEY);
    else localStorage.setItem(PENDING_KEY, JSON.stringify(val));
  } catch { /* ignore */ }
};

export function CustomerProvider({ children }) {
  const [customer, setCustomer] = useState(() => {
    try {
      const raw = localStorage.getItem(CUSTOMER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  });
  const [token, setToken] = useState(() => getCustomerToken());
  const [loading, setLoading] = useState(false);
  const [oauthError, setOauthError] = useState('');
  const [oauthPendingProvider, setOauthPendingProvider] = useState(null);

  const saveSession = useCallback((nextToken, nextCustomer) => {
    setToken(nextToken || null);
    setCustomer(nextCustomer || null);
    try {
      if (nextToken) localStorage.setItem(TOKEN_KEY, nextToken);
      else localStorage.removeItem(TOKEN_KEY);
      if (nextCustomer) localStorage.setItem(CUSTOMER_KEY, JSON.stringify(nextCustomer));
      else localStorage.removeItem(CUSTOMER_KEY);
    } catch { /* ignore */ }
  }, []);

  const refreshMe = useCallback(async () => {
    const t = getCustomerToken();
    if (!t) return null;
    try {
      // Customer identity travels on x-customer-token ONLY — never
      // Authorization (interceptor EO stamps that one, would collide).
      const res = await api.get('/customer/me', {
        headers: { 'x-customer-token': t },
      });
      const me = res.data?.data || null;
      if (me) {
        setCustomer(me);
        try { localStorage.setItem(CUSTOMER_KEY, JSON.stringify(me)); } catch { /* ignore */ }
      }
      return me;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (token && !customer) refreshMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Start REAL Google OAuth: fetch official Google authorize URL from backend, then full redirect.
  const startOAuth = useCallback(async (_provider, pending) => {
    const p = 'google';
    setOauthError('');
    setOauthPendingProvider(p);
    try {
      if (pending) setPendingCheckout({ ...pending, provider: p, createdAt: Date.now() });
      const returnTo = pending?.returnTo || (window.location.pathname + window.location.search);
      const res = await api.get(`/customer/auth/google/url`, { params: { returnTo } });
      const url = res.data?.data?.authorize_url;
      if (!url) throw new Error(res.data?.message || 'Gagal memulai login Google');
      window.location.href = url;
      return true;
    } catch (err) {
      const code = err.response?.data?.code;
      const msg = err.response?.data?.message || err.message || 'Gagal memulai login Google';
      setOauthError(code === 'OAUTH_NOT_CONFIGURED'
        ? `${msg} (Backend: kredensial Google belum diisi di .env)`
        : msg);
      return false;
    } finally {
      setOauthPendingProvider(null);
    }
  }, []);

  const logoutCustomer = useCallback(() => {
    saveSession(null, null);
  }, [saveSession]);

  // Complete buyer biodata (phone + NIK) for a social-login customer.
  // Customer auth only (x-customer-token via interceptor). EO auth untouched.
  const updateBiodata = useCallback(async ({ phone_number, nik, name }) => {
    try {
      const res = await api.patch('/customer/me', {
        ...(phone_number !== undefined ? { phone_number } : {}),
        ...(nik !== undefined ? { nik } : {}),
        ...(name !== undefined ? { name } : {}),
      });
      const me = res.data?.data || null;
      if (me) {
        setCustomer(me);
        try { localStorage.setItem(CUSTOMER_KEY, JSON.stringify(me)); } catch { /* ignore */ }
      }
      return { ok: true, customer: me };
    } catch (err) {
      return {
        ok: false,
        message: err.response?.data?.message || err.message || 'Gagal menyimpan biodata',
        errors: err.response?.data?.errors || {},
      };
    }
  }, []);

  const isCustomerAuthenticated = !!token && !!customer;

  const value = useMemo(() => ({
    customer, token, loading, oauthError, setOauthError, oauthPendingProvider,
    isCustomerAuthenticated,
    startOAuth, saveSession, refreshMe, logoutCustomer, updateBiodata,
  }), [customer, token, loading, oauthError, oauthPendingProvider, isCustomerAuthenticated, startOAuth, saveSession, refreshMe, logoutCustomer, updateBiodata]);

  return <CustomerContext.Provider value={value}>{children}</CustomerContext.Provider>;
}

export function useCustomer() {
  const ctx = useContext(CustomerContext);
  if (!ctx) throw new Error('useCustomer must be used inside <CustomerProvider>');
  return ctx;
}
