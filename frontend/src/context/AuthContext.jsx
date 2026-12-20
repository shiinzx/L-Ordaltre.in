import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [tenant, setTenant] = useState(null);
  const [loading, setLoading] = useState(true);

  const [admin, setAdmin] = useState(null);

  // Initialize from localStorage
  useEffect(() => {
    const token = localStorage.getItem('lordaltren-token');
    const savedTenant = localStorage.getItem('lordaltren-tenant');
    const savedAdmin = localStorage.getItem('lordaltren-admin');

    if (token) {
      setUser({ token });
      if (savedTenant) {
        try { setTenant(JSON.parse(savedTenant)); } catch (e) {}
      }
      if (savedAdmin) {
        try { setAdmin(JSON.parse(savedAdmin)); } catch (e) {}
      }
    }
    setLoading(false);
  }, []);

  // Unified Login (Auto-detects Super Admin vs Tenant EO)
  const login = useCallback(async (domain_name, identifier, password) => {
    try {
      const res = await api.post('/auth/login', {
        domain_name: domain_name || undefined,
        username: identifier,
        email: identifier,
        password
      });

      const { token, role, redirect, tenant: tenantData, admin: adminData } = res.data.data;
      localStorage.setItem('lordaltren-token', token);
      setUser({ token, role });

      if (role === 'SUPER_ADMIN') {
        localStorage.removeItem('lordaltren-tenant');
        localStorage.setItem('lordaltren-admin-token', token);
        localStorage.setItem('lordaltren-admin', JSON.stringify(adminData));
        setAdmin(adminData);
        setTenant(null);
      } else {
        localStorage.removeItem('lordaltren-admin-token');
        localStorage.removeItem('lordaltren-admin');
        localStorage.setItem('lordaltren-tenant', JSON.stringify(tenantData));
        setTenant(tenantData);
        setAdmin(null);
      }

      // First login with temp password -> force password change in Settings
      const finalRedirect = tenantData?.must_change_password ? '/dashboard/settings?force_password=1' : redirect;
      return { ...res.data, redirect: finalRedirect };
    } catch (err) {
      console.warn('Backend login gagal:', err.message);
      throw err;
    }
  }, []);

  // Logout
  const logout = useCallback(() => {
    localStorage.removeItem('lordaltren-token');
    localStorage.removeItem('lordaltren-tenant');
    localStorage.removeItem('lordaltren-admin-token');
    localStorage.removeItem('lordaltren-admin');
    setUser(null);
    setTenant(null);
    setAdmin(null);
  }, []);

  // Refresh tenant profile
  const refreshTenant = useCallback(async () => {
    if (!tenant?.tenant_id) return;
    try {
      const res = await api.get(`/tenant/${tenant.tenant_id}/profile`);
      const updated = res.data.data;
      setTenant(prev => ({ ...prev, ...updated }));
      localStorage.setItem('lordaltren-tenant', JSON.stringify({ ...tenant, ...updated }));
    } catch (e) {
      console.error('Refresh tenant error:', e);
    }
  }, [tenant]);

  const value = {
    user,
    tenant,
    admin,
    loading,
    isAuthenticated: !!user,
    isAdmin: !!admin || user?.role === 'SUPER_ADMIN',
    login,
    logout,
    refreshTenant
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
