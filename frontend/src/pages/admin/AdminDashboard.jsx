import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiShield, FiUsers, FiClock, FiDollarSign, FiCheckCircle,
  FiXCircle, FiAlertTriangle, FiSend, FiCopy, FiExternalLink,
  FiRefreshCw, FiLogOut, FiSearch, FiCheck, FiLock, FiGlobe, FiLayers,
  FiUserPlus, FiKey, FiActivity, FiEye, FiSmartphone
} from 'react-icons/fi';
import api from '../../services/api';

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [admin, setAdmin] = useState(null);
  const [stats, setStats] = useState(null);
  const [pendingTenants, setPendingTenants] = useState([]);
  const [allTenants, setAllTenants] = useState([]);
  const [buyersAudit, setBuyersAudit] = useState({ summary: {}, tickets: [] });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const [activeTab, setActiveTab] = useState('audit'); // 'audit' | 'pending' | 'tenants' | 'packages'

  // Buyer Audit filter & detail modal state
  const [auditSearch, setAuditSearch] = useState('');
  const [auditRiskFilter, setAuditRiskFilter] = useState('ALL'); // 'ALL' | 'ISSUES' | 'HIGH' | 'SAFE'
  const [auditTenantFilter, setAuditTenantFilter] = useState('');
  const [selectedAudit, setSelectedAudit] = useState(null);

  // Create Tenant Account & Reset Password Modal state
  const [createTenantModal, setCreateTenantModal] = useState(false);
  const [newTenantForm, setNewTenantForm] = useState({
    name: '', email: '', domain_name: '', tenant_username: '', password: '', package_id: 'PACKAGE_1'
  });
  const [creatingTenant, setCreatingTenant] = useState(false);
  const [createTenantError, setCreateTenantError] = useState('');
  const [credentialModal, setCredentialModal] = useState(null);
  const [credCopied, setCredCopied] = useState(false);

  // Provisioning Modal State
  const [provisionModal, setProvisionModal] = useState(false);
  const [selectedApplicant, setSelectedApplicant] = useState(null);
  const [customDomainInput, setCustomDomainInput] = useState('');
  const [manualMode, setManualMode] = useState(false);
  const [subdomainInput, setSubdomainInput] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [isProvisioning, setIsProvisioning] = useState(false);
  const [provisionError, setProvisionError] = useState('');

  // Reject Modal State
  const [rejectModal, setRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectError, setRejectError] = useState('');

  // EO Detail Modal State
  const [detailModal, setDetailModal] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Block Modal State
  const [blockModal, setBlockModal] = useState(false);
  const [blockTarget, setBlockTarget] = useState(null);
  const [blockReason, setBlockReason] = useState('');
  const [blockNote, setBlockNote] = useState('');
  const [isBlocking, setIsBlocking] = useState(false);
  const [blockError, setBlockError] = useState('');

  // Dispatch Confirmation Modal State
  const [dispatchModal, setDispatchModal] = useState(false);
  const [dispatchData, setDispatchData] = useState(null);
  const [copied, setCopied] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendError, setResendError] = useState('');

  // Filter state for All Tenants tab
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const adminData = localStorage.getItem('lordaltren-admin');
    const adminToken = localStorage.getItem('lordaltren-admin-token');
    if (!adminToken) {
      navigate('/admin/login');
      return;
    }
    if (adminData) {
      setAdmin(JSON.parse(adminData));
    }
    fetchData();
  }, [navigate]);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3200);
  };

  const fetchData = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    setLoading(true);
    try {
      const ts = { params: { _t: Date.now() } };
      const [statsRes, pendingRes, tenantsRes, auditRes] = await Promise.all([
        api.get('/admin/stats', ts),
        api.get('/admin/pending', ts),
        api.get('/admin/tenants', ts),
        api.get('/admin/buyers-audit', ts).catch(() => ({ data: { data: { summary: {}, tickets: [] } } }))
      ]);

      setStats(statsRes.data.data);
      setPendingTenants(pendingRes.data.data || []);
      setAllTenants(tenantsRes.data.data || []);
      setBuyersAudit(auditRes.data?.data || { summary: {}, tickets: [] });
      setLastUpdated(new Date());
      if (isManual) showToast('✅ Semua data Super Admin berhasil diperbarui!');
    } catch (err) {
      console.error('Fetch admin data error:', err);
      if (isManual) showToast('⚠️ Gagal refresh data: ' + (err.response?.data?.message || err.message));
      if (err.response?.status === 401 || err.response?.status === 403) {
        navigate('/admin/login');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleCreateTenantSubmit = async (e) => {
    e.preventDefault();
    setCreateTenantError('');
    setCreatingTenant(true);
    try {
      const res = await api.post('/admin/tenants/create-account', newTenantForm);
      if (res.data.success) {
        setCreateTenantModal(false);
        setNewTenantForm({ name: '', email: '', domain_name: '', tenant_username: '', password: '', package_id: 'PACKAGE_1' });
        setCredentialModal({ title: 'Akun Tenant Berhasil Dibuat!', ...res.data.data });
        fetchData();
      }
    } catch (err) {
      setCreateTenantError(err.response?.data?.message || 'Gagal membuat akun tenant');
    } finally {
      setCreatingTenant(false);
    }
  };

  const handleResetTenantPassword = async (t) => {
    if (!window.confirm(`Reset password untuk akun tenant "${t.business_name}"? Password sementara baru akan dibuat.`)) return;
    try {
      const res = await api.post(`/admin/tenants/${t.tenant_id}/reset-password`);
      if (res.data.success) {
        setCredentialModal({ title: 'Password Tenant Berhasil Direset!', ...res.data.data });
        showToast(`🔑 Password ${t.business_name} berhasil direset!`);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal reset password tenant');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('lordaltren-admin-token');
    localStorage.removeItem('lordaltren-admin');
    navigate('/admin/login');
  };

  // Open Provisioning Modal — backend auto-generates @ordaldalam.in username +
  // random temp password on approve; manual override optional.
  const openProvisionModal = (applicant) => {
    setSelectedApplicant(applicant);
    setProvisionError('');
    setManualMode(false);

    const rawClean = (applicant.business_name || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .substring(0, 20);

    setSubdomainInput('');
    setUsernameInput('');
    setPasswordInput('');
    setCustomDomainInput('');
    setProvisionModal(true);
    void rawClean;
  };

  // Submit Provisioning (auto mode: empty body -> backend generates everything)
  const handleProvisionSubmit = async (e) => {
    e.preventDefault();
    setProvisionError('');
    setIsProvisioning(true);

    try {
      const body = manualMode
        ? {
            subdomain: subdomainInput || undefined,
            username: usernameInput || undefined,
            temporary_password: passwordInput || undefined,
            custom_domain: customDomainInput || undefined
          }
        : { custom_domain: customDomainInput || undefined };
      const res = await api.post(`/admin/tenants/${selectedApplicant.tenant_id}/provision`, body);

      setProvisionModal(false);
      setDispatchData(res.data.data);
      setDispatchModal(true);
      fetchData(); // Refresh lists
    } catch (err) {
      setProvisionError(err.response?.data?.message || 'Gagal memprovisi tenant.');
    } finally {
      setIsProvisioning(false);
    }
  };

  // Resend approval email — mints a FRESH temp password server-side
  // (original is unrecoverable bcrypt hash) and emails it to the EO.
  const handleResendEmail = async () => {
    if (!dispatchData?.tenant_id) return;
    setResendError('');
    setResendLoading(true);
    try {
      const res = await api.post(`/admin/tenants/${dispatchData.tenant_id}/resend-approval`);
      setDispatchData((prev) => ({ ...prev, ...res.data.data }));
      fetchData();
    } catch (err) {
      setResendError(err.response?.data?.message || 'Gagal mengirim ulang email.');
    } finally {
      setResendLoading(false);
    }
  };

  // Reject registration
  const openRejectModal = (applicant) => {
    setSelectedApplicant(applicant);
    setRejectReason('');
    setRejectError('');
    setRejectModal(true);
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    setRejectError('');
    setIsRejecting(true);
    try {
      await api.post(`/admin/tenants/${selectedApplicant.tenant_id}/reject`, {
        reason: rejectReason || undefined
      });
      setRejectModal(false);
      setProvisionModal(false);
      fetchData();
    } catch (err) {
      setRejectError(err.response?.data?.message || 'Gagal mereject pendaftaran.');
    } finally {
      setIsRejecting(false);
    }
  };

  // EO Detail
  const openDetailModal = async (t) => {
    setDetailModal(true);
    setDetailLoading(true);
    setDetailData(null);
    try {
      const res = await api.get(`/admin/tenants/${t.tenant_id}`);
      setDetailData(res.data.data);
    } catch (err) {
      setDetailData({ error: err.response?.data?.message || 'Gagal memuat detail EO.' });
    } finally {
      setDetailLoading(false);
    }
  };

  // Block / Reactivate EO
  const openBlockModal = (t) => {
    setBlockTarget(t);
    setBlockReason('');
    setBlockNote('');
    setBlockError('');
    setBlockModal(true);
  };

  const handleBlockSubmit = async (e) => {
    e.preventDefault();
    setBlockError('');
    setIsBlocking(true);
    try {
      await api.put(`/admin/tenants/${blockTarget.tenant_id}/status`, {
        status: 'BLOCKED',
        reason: blockReason,
        note: blockNote || undefined
      });
      setBlockModal(false);
      fetchData();
    } catch (err) {
      setBlockError(err.response?.data?.message || 'Gagal memblokir EO.');
    } finally {
      setIsBlocking(false);
    }
  };

  const handleReactivate = async (t) => {
    try {
      await api.put(`/admin/tenants/${t.tenant_id}/status`, { status: 'ACTIVE' });
      fetchData();
    } catch (err) {
      console.error('Reactivate error:', err.response?.data?.message || err.message);
    }
  };

  const copyDispatchMessage = () => {
    if (dispatchData?.dispatch?.message) {
      navigator.clipboard.writeText(dispatchData.dispatch.message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const formatCurrency = (val) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(val || 0);

  const filteredTenants = allTenants.filter(t => {
    const matchesStatus = !statusFilter || t.tenant_status === statusFilter;
    const matchesSearch = !searchQuery ||
      t.business_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.domain_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.email?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const filteredAuditTickets = (buyersAudit.tickets || []).filter((item) => {
    if (auditRiskFilter === 'ISSUES' && (!item.issues || item.issues.length === 0)) return false;
    if (auditRiskFilter === 'HIGH' && item.risk_level !== 'HIGH') return false;
    if (auditRiskFilter === 'SAFE' && item.risk_level !== 'SAFE') return false;
    if (auditTenantFilter && item.tenant_id !== auditTenantFilter) return false;
    if (auditSearch.trim()) {
      const q = auditSearch.toLowerCase();
      const hay = [
        item.customer_name, item.customer_email, item.customer_phone,
        item.qr_code_hash, item.event_name, item.tenant_name,
        item.scanner_name, item.order_id, item.ticket_status
      ].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      {toastMsg && (
        <div style={{
          position: 'fixed',
          top: '76px',
          right: '24px',
          zIndex: 9999,
          background: '#0f172a',
          color: '#ffffff',
          padding: '12px 18px',
          borderRadius: '12px',
          fontSize: '13px',
          fontWeight: '600',
          boxShadow: '0 12px 32px rgba(15, 23, 42, 0.25)',
          border: '1px solid rgba(94, 173, 182, 0.4)'
        }}>
          {toastMsg}
        </div>
      )}
      {/* Top Navbar */}
      <header style={{
        background: 'var(--bg-secondary)',
        borderBottom: '1px solid var(--border-glass)',
        padding: '14px 28px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        position: 'sticky',
        top: 0,
        zIndex: 50,
        backdropFilter: 'blur(12px)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '38px',
            height: '38px',
            borderRadius: '10px',
            background: 'linear-gradient(135deg, var(--accent-primary), #9b7af0)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#0b0f1a',
            fontWeight: 'bold'
          }}>
            <FiShield size={20} />
          </div>
          <div>
            <h1 style={{ fontSize: '17px', fontWeight: '700', margin: 0, lineHeight: 1.2 }}>
              L'OrdalTre.in <span style={{ color: 'var(--accent-primary)', fontSize: '13px', fontWeight: '600' }}>[SUPER ADMIN]</span>
            </h1>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              Manual Credential Provisioning & Tenant Management
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <button
            type="button"
            onClick={() => fetchData(true)}
            disabled={loading || refreshing}
            style={{
              background: 'var(--bg-glass)',
              border: '1px solid var(--border-glass)',
              borderRadius: 'var(--radius-md)',
              padding: '7px 14px',
              color: 'var(--text-primary)',
              cursor: (loading || refreshing) ? 'wait' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12px',
              fontWeight: '600'
            }}
          >
            <FiRefreshCw size={14} className={(loading || refreshing) ? 'animate-spin' : ''} />
            {(loading || refreshing) ? 'Memuat...' : 'Refresh Data'}
            {lastUpdated && !loading && (
              <span style={{ fontSize: '10.5px', color: 'var(--text-tertiary)', marginLeft: '4px' }}>
                ({lastUpdated.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })})
              </span>
            )}
          </button>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '6px 12px',
            borderRadius: 'var(--radius-md)',
            background: 'rgba(94, 173, 182, 0.1)',
            border: '1px solid rgba(94, 173, 182, 0.25)',
            fontSize: '12px'
          }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#22c55e' }} />
            <span>Admin: <strong>{admin?.username || 'superadmin'}</strong></span>
          </div>

          <button
            onClick={handleLogout}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '13px'
            }}
          >
            <FiLogOut size={16} /> Keluar
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main style={{ maxWidth: '1300px', margin: '0 auto', padding: '28px 20px' }}>
        {/* KPI Stats Cards Grid */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '16px',
          marginBottom: '28px'
        }}>
          {/* Pending Approvals Card */}
          <div className="glass-card" style={{
            padding: '20px',
            border: pendingTenants.length > 0 ? '1px solid rgba(234, 179, 8, 0.5)' : '1px solid var(--border-glass)',
            background: pendingTenants.length > 0 ? 'rgba(234, 179, 8, 0.06)' : undefined
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: '600' }}>ANTREAN PROVISI</span>
              <div style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'rgba(234, 179, 8, 0.15)',
                color: '#eab308',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <FiClock size={16} />
              </div>
            </div>
            <div style={{ fontSize: '28px', fontWeight: '800', color: pendingTenants.length > 0 ? '#eab308' : 'var(--text-primary)' }}>
              {pendingTenants.length}
            </div>
            <span style={{ fontSize: '11px', color: pendingTenants.length > 0 ? '#facc15' : 'var(--text-muted)' }}>
              {pendingTenants.length > 0 ? 'Perlu tindakan Super Admin Segera' : 'Semua tenant telah diprovisi'}
            </span>
          </div>

          {/* Active Tenants Card */}
          <div className="glass-card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: '600' }}>TENANT AKTIF</span>
              <div style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'rgba(34, 197, 94, 0.15)',
                color: '#22c55e',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <FiCheckCircle size={16} />
              </div>
            </div>
            <div style={{ fontSize: '28px', fontWeight: '800' }}>
              {stats?.tenants?.active_tenants || 0}
            </div>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              Total terdaftar: {stats?.tenants?.total_tenants || 0} tenant
            </span>
          </div>

          {/* Revenue Card */}
          <div className="glass-card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: '600' }}>PENDAPATAN SAAS</span>
              <div style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'rgba(59, 130, 246, 0.15)',
                color: '#3b82f6',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <FiDollarSign size={16} />
              </div>
            </div>
            <div style={{ fontSize: '22px', fontWeight: '800', color: 'var(--accent-primary)' }}>
              {formatCurrency(stats?.revenue?.total_revenue)}
            </div>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              {stats?.revenue?.paid_invoices || 0} invoice berlangganan terbayar
            </span>
          </div>

          {/* Active Events across platform */}
          <div className="glass-card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: '600' }}>EVENT AKTIF PLATFORM</span>
              <div style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'rgba(155, 122, 240, 0.15)',
                color: '#9b7af0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <FiLayers size={16} />
              </div>
            </div>
            <div style={{ fontSize: '28px', fontWeight: '800' }}>
              {stats?.platform?.active_events || 0}
            </div>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              {stats?.platform?.total_tickets_issued || 0} tiket diterbitkan
            </span>
          </div>
        </div>

        {/* Tabs Bar */}
        <div style={{
          display: 'flex',
          gap: '8px',
          borderBottom: '1px solid var(--border-glass)',
          marginBottom: '20px',
          paddingBottom: '2px',
          flexWrap: 'wrap'
        }}>
          <button
            onClick={() => setActiveTab('audit')}
            style={{
              padding: '10px 18px',
              border: 'none',
              background: 'none',
              color: activeTab === 'audit' ? 'var(--accent-primary)' : 'var(--text-secondary)',
              borderBottom: activeTab === 'audit' ? '2px solid var(--accent-primary)' : '2px solid transparent',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '14px'
            }}
          >
            <FiActivity size={16} /> Audit Pembeli & Anti-Kecurangan
            {(buyersAudit.summary?.flagged_issues || 0) > 0 && (
              <span style={{
                padding: '2px 8px',
                borderRadius: '12px',
                background: (buyersAudit.summary?.high_risk || 0) > 0 ? '#ef4444' : '#f59e0b',
                color: '#ffffff',
                fontSize: '11px',
                fontWeight: '700'
              }}>
                {buyersAudit.summary.flagged_issues}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('pending')}
            style={{
              padding: '10px 18px',
              border: 'none',
              background: 'none',
              color: activeTab === 'pending' ? 'var(--accent-primary)' : 'var(--text-secondary)',
              borderBottom: activeTab === 'pending' ? '2px solid var(--accent-primary)' : '2px solid transparent',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '14px'
            }}
          >
            <FiClock size={16} /> Antrean Pending Approvals
            {pendingTenants.length > 0 && (
              <span style={{
                padding: '2px 8px',
                borderRadius: '12px',
                background: '#eab308',
                color: '#0b0f1a',
                fontSize: '11px',
                fontWeight: '700'
              }}>
                {pendingTenants.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('tenants')}
            style={{
              padding: '10px 18px',
              border: 'none',
              background: 'none',
              color: activeTab === 'tenants' ? 'var(--accent-primary)' : 'var(--text-secondary)',
              borderBottom: activeTab === 'tenants' ? '2px solid var(--accent-primary)' : '2px solid transparent',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '14px'
            }}
          >
            <FiUsers size={16} /> Akun Tenant (EO) ({allTenants.length})
          </button>

          <button
            onClick={() => setActiveTab('packages')}
            style={{
              padding: '10px 18px',
              border: 'none',
              background: 'none',
              color: activeTab === 'packages' ? 'var(--accent-primary)' : 'var(--text-secondary)',
              borderBottom: activeTab === 'packages' ? '2px solid var(--accent-primary)' : '2px solid transparent',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '14px'
            }}
          >
            <FiShield size={16} /> Paket & Limit Aturan
          </button>
        </div>

        {/* TAB 0: Buyer Audit & Anti-Fraud Monitoring */}
        {activeTab === 'audit' && (
          <div className="animate-fadeInUp">
            {/* Audit KPI Strip */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '18px' }}>
              <div className="glass-card" style={{ padding: '16px 18px', borderRadius: 'var(--radius-lg)' }}>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Total Tiket Diaudit</div>
                <div style={{ fontSize: '24px', fontWeight: '800', marginTop: '4px' }}>{buyersAudit.summary?.total_tickets || 0}</div>
              </div>
              <div className="glass-card" style={{ padding: '16px 18px', borderRadius: 'var(--radius-lg)' }}>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Sudah Check-In (Gate)</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#2563eb', marginTop: '4px' }}>{buyersAudit.summary?.checked_in || 0}</div>
              </div>
              <div className="glass-card" style={{ padding: '16px 18px', borderRadius: 'var(--radius-lg)', borderLeft: '3px solid #f59e0b' }}>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Terdeteksi Anomali / Masalah</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#d97706', marginTop: '4px' }}>{buyersAudit.summary?.flagged_issues || 0}</div>
              </div>
              <div className="glass-card" style={{ padding: '16px 18px', borderRadius: 'var(--radius-lg)', borderLeft: '3px solid #ef4444' }}>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Risiko Tinggi (Indikasi Curang)</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#dc2626', marginTop: '4px' }}>{buyersAudit.summary?.high_risk || 0}</div>
              </div>
            </div>

            {/* Audit Filter Bar */}
            <div style={{ display: 'flex', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' }}>
              <div style={{
                flex: 1,
                minWidth: '240px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 14px',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-glass)',
                borderRadius: 'var(--radius-md)'
              }}>
                <FiSearch size={16} color="var(--text-tertiary)" />
                <input
                  type="text"
                  placeholder="Cari nama pembeli, email, QR, nama staff scanner, event..."
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  style={{ background: 'none', border: 'none', outline: 'none', color: 'var(--text-primary)', width: '100%', fontSize: '13px' }}
                />
              </div>

              <select
                value={auditRiskFilter}
                onChange={(e) => setAuditRiskFilter(e.target.value)}
                style={{
                  padding: '10px 14px',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: '13px',
                  outline: 'none'
                }}
              >
                <option value="ALL">Semua Kondisi Audit</option>
                <option value="ISSUES">⚠️ Ada Masalah / Anomali</option>
                <option value="HIGH">🚨 Risiko Tinggi (Curang)</option>
                <option value="SAFE">✅ Aman / Normal</option>
              </select>

              <select
                value={auditTenantFilter}
                onChange={(e) => setAuditTenantFilter(e.target.value)}
                style={{
                  padding: '10px 14px',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: '13px',
                  outline: 'none'
                }}
              >
                <option value="">Semua Tenant (EO)</option>
                {allTenants.map((t) => (
                  <option key={t.tenant_id} value={t.tenant_id}>{t.business_name}</option>
                ))}
              </select>
            </div>

            {/* Audit Table */}
            <div className="glass-card" style={{ overflowX: 'auto', borderRadius: 'var(--radius-lg)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-tertiary)', borderBottom: '1px solid var(--border-glass)', color: 'var(--text-secondary)' }}>
                    <th style={{ padding: '13px 14px', whiteSpace: 'nowrap' }}>Pembeli & Kontak</th>
                    <th style={{ padding: '13px 14px', whiteSpace: 'nowrap' }}>Event & EO</th>
                    <th style={{ padding: '13px 14px', whiteSpace: 'nowrap' }}>Tiket & Pembayaran</th>
                    <th style={{ padding: '13px 14px', whiteSpace: 'nowrap' }}>Petugas Scanner (Siapa yang Scan)</th>
                    <th style={{ padding: '13px 14px', whiteSpace: 'nowrap' }}>Status Audit / Masalah</th>
                    <th style={{ padding: '13px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAuditTickets.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: '36px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                        Belum ada data tiket pembeli yang cocok dengan filter audit.
                      </td>
                    </tr>
                  ) : filteredAuditTickets.map((item) => (
                    <tr key={item.ticket_id} style={{ borderBottom: '1px solid var(--border-glass)' }}>
                      <td style={{ padding: '13px 14px' }}>
                        <div style={{ fontWeight: '700', color: 'var(--text-primary)' }}>{item.customer_name}</div>
                        <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>{item.customer_email}</div>
                        <div style={{ fontSize: '11.5px', color: 'var(--text-tertiary)' }}>{item.customer_phone || '—'}</div>
                      </td>
                      <td style={{ padding: '13px 14px' }}>
                        <div style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{item.event_name}</div>
                        <div style={{ fontSize: '11.5px', color: 'var(--accent-primary)', fontWeight: '600' }}>
                          {item.tier_name} • {formatCurrency(item.unit_price)}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>EO: {item.tenant_name}</div>
                      </td>
                      <td style={{ padding: '13px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '4px' }}>
                          <code style={{ fontSize: '11px', padding: '2px 6px', borderRadius: '5px', background: 'var(--bg-tertiary)', color: 'var(--text-primary)', fontWeight: '600' }}>
                            {item.qr_code_hash}
                          </code>
                          <span style={{
                            padding: '2px 7px',
                            borderRadius: '99px',
                            fontSize: '10.5px',
                            fontWeight: '700',
                            background: item.ticket_status === 'USED' ? 'rgba(37, 99, 235, 0.14)' : item.ticket_status === 'VALID' ? 'rgba(22, 163, 74, 0.14)' : 'rgba(220, 38, 38, 0.14)',
                            color: item.ticket_status === 'USED' ? '#2563eb' : item.ticket_status === 'VALID' ? '#15803d' : '#dc2626'
                          }}>
                            {item.ticket_status}
                          </span>
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                          Order: <strong>{item.order_status}</strong> ({item.payment_method || 'QRIS'})
                        </div>
                      </td>
                      <td style={{ padding: '13px 14px' }}>
                        {item.scanner_name ? (
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700', color: 'var(--text-primary)' }}>
                              <FiSmartphone size={13} color="var(--accent-primary)" />
                              <span>{item.scanner_name}</span>
                              <span style={{ fontSize: '10px', padding: '1px 6px', borderRadius: '4px', background: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}>
                                {item.scanner_role || 'SCANNER'}
                              </span>
                            </div>
                            <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                              {item.scanned_at ? new Date(item.scanned_at).toLocaleString('id-ID') : '—'} • {item.scan_mode || 'ONLINE'} ({item.scan_count}x scan)
                            </div>
                          </div>
                        ) : (
                          <span style={{ fontSize: '12px', color: 'var(--text-tertiary)', fontStyle: 'italic' }}>
                            Belum di-scan staff
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '13px 14px' }}>
                        {item.issues && item.issues.length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {item.issues.map((iss, idx) => (
                              <span key={idx} style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                padding: '3px 8px',
                                borderRadius: '6px',
                                fontSize: '11px',
                                fontWeight: '700',
                                width: 'fit-content',
                                background: iss.severity === 'HIGH' ? 'rgba(220, 38, 38, 0.14)' : 'rgba(217, 119, 6, 0.14)',
                                color: iss.severity === 'HIGH' ? '#dc2626' : '#b45309',
                                border: `1px solid ${iss.severity === 'HIGH' ? 'rgba(220, 38, 38, 0.3)' : 'rgba(217, 119, 6, 0.3)'}`
                              }}>
                                <FiAlertTriangle size={11} /> {iss.label}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '3px 9px',
                            borderRadius: '99px',
                            fontSize: '11px',
                            fontWeight: '700',
                            background: 'rgba(22, 163, 74, 0.12)',
                            color: '#15803d',
                            border: '1px solid rgba(22, 163, 74, 0.28)'
                          }}>
                            <FiCheckCircle size={11} /> AMAN
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '13px 14px', textAlign: 'right' }}>
                        <button
                          type="button"
                          className="btn-outline"
                          onClick={() => setSelectedAudit(item)}
                          style={{ padding: '6px 12px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap' }}
                        >
                          <FiEye size={13} /> Detail Audit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 1: Pending Approvals Queue */}
        {activeTab === 'pending' && (
          <div className="animate-fadeInUp">
            <div style={{
              background: 'rgba(94, 173, 182, 0.05)',
              border: '1px solid rgba(94, 173, 182, 0.2)',
              borderRadius: 'var(--radius-md)',
              padding: '14px 18px',
              marginBottom: '20px',
              fontSize: '13px',
              color: 'var(--text-secondary)',
              lineHeight: 1.5
            }}>
              <strong>📌 Alur Kerja Super Admin:</strong> Di bawah ini adalah daftar pemesan (Budi & EO lainnya) yang telah mengisi formulir publik dan membayar langganan.
              Sebagai Super Admin, klik tombol <strong>"Provisi Kredensial & Setujui"</strong> untuk menetapkan subdomain unik, membuat username & kata sandi sementara, serta mengirimkan pesan dispatch ke WhatsApp & Email mereka.
            </div>

            {pendingTenants.length === 0 ? (
              <div className="glass-card" style={{ padding: '48px', textAlign: 'center' }}>
                <FiCheckCircle size={48} style={{ color: '#22c55e', marginBottom: '14px' }} />
                <h3 style={{ fontSize: '18px', fontWeight: '600', marginBottom: '6px' }}>
                  Tidak ada antrean pending!
                </h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '13px', maxWidth: '400px', margin: '0 auto 16px' }}>
                  Semua permohonan onboarding telah disetujui dan diprovisi oleh Super Admin.
                </p>
                <a
                  href="/#pricing"
                  target="_blank"
                  rel="noreferrer"
                  className="btn-outline"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                >
                  <FiExternalLink size={14} /> Buat Demo Onboarding Baru di Landing Page
                </a>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '16px' }}>
                {pendingTenants.map((applicant) => (
                  <div
                    key={applicant.tenant_id}
                    className="glass-card"
                    style={{
                      padding: '24px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '16px',
                      borderLeft: '4px solid #eab308'
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                        <h3 style={{ fontSize: '18px', fontWeight: '700', margin: 0 }}>
                          {applicant.business_name}
                        </h3>
                        <span style={{
                          padding: '3px 10px',
                          borderRadius: '12px',
                          background: 'rgba(234, 179, 8, 0.15)',
                          border: '1px solid rgba(234, 179, 8, 0.4)',
                          color: '#facc15',
                          fontSize: '11px',
                          fontWeight: '600'
                        }}>
                          PENDING PROVISION
                        </span>
                        <span style={{
                          padding: '3px 10px',
                          borderRadius: '12px',
                          background: 'rgba(59, 130, 246, 0.15)',
                          color: '#60a5fa',
                          fontSize: '11px',
                          fontWeight: '600'
                        }}>
                          {applicant.package_id} (Maks {applicant.max_event_limit} Event)
                        </span>
                      </div>

                      <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', fontSize: '13px', color: 'var(--text-secondary)' }}>
                        <div>📧 Email: <strong>{applicant.email}</strong></div>
                        <div>📱 WhatsApp: <strong>{applicant.whatsapp_number}</strong></div>
                        <div>📅 Durasi Sewa: <strong>{applicant.rental_days_bought} Hari</strong></div>
                        <div>💰 Pembayaran: <strong style={{ color: 'var(--accent-primary)' }}>{formatCurrency(applicant.amount_paid)}</strong></div>
                      </div>

                      <div style={{ marginTop: '8px', fontSize: '11px', color: 'var(--text-muted)' }}>
                        Diajukan pada: {new Date(applicant.created_at).toLocaleString('id-ID')}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                      <button
                        className="btn-primary"
                        onClick={() => openProvisionModal(applicant)}
                        style={{
                          padding: '12px 20px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          fontWeight: '600'
                        }}
                      >
                        <FiShield size={16} /> Setujui (Auto @ordaldalam.in)
                      </button>
                      <button
                        className="btn-outline"
                        onClick={() => openRejectModal(applicant)}
                        style={{
                          padding: '12px 20px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          fontWeight: '600',
                          color: '#f87171',
                          borderColor: 'rgba(239, 68, 68, 0.4)'
                        }}
                      >
                        <FiXCircle size={16} /> Tolak
                      </button>
                      <button
                        className="btn-outline"
                        onClick={() => openDetailModal(applicant)}
                        style={{ padding: '12px 20px', display: 'flex', alignItems: 'center', gap: '8px' }}
                      >
                        Detail EO
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: All Tenants Directory */}
        {activeTab === 'tenants' && (
          <div className="animate-fadeInUp">
            {/* Filter Bar */}
            <div style={{ display: 'flex', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' }}>
              <div style={{
                flex: 1,
                minWidth: '240px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 14px',
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid var(--border-glass)',
                borderRadius: 'var(--radius-md)'
              }}>
                <FiSearch size={16} color="var(--text-muted)" />
                <input
                  type="text"
                  placeholder="Cari nama bisnis, subdomain, atau email..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ background: 'none', border: 'none', outline: 'none', color: 'var(--text-primary)', width: '100%', fontSize: '13px' }}
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                style={{
                  padding: '10px 14px',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: '13px',
                  outline: 'none'
                }}
              >
                <option value="">Semua Status</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="PENDING_PROVISION">PENDING_PROVISION</option>
                <option value="EXPIRED">EXPIRED</option>
                <option value="BLOCKED_DEPOSIT">BLOCKED_DEPOSIT</option>
              </select>

              <button
                type="button"
                className="btn-primary"
                onClick={() => { setCreateTenantError(''); setCreateTenantModal(true); }}
                style={{ padding: '10px 18px', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '7px' }}
              >
                <FiUserPlus size={15} /> Buat Akun Tenant
              </button>
            </div>

            {/* Tenants Table */}
            <div className="glass-card" style={{ overflowX: 'auto', borderRadius: 'var(--radius-lg)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
                <thead>
                  <tr style={{ background: 'rgba(255, 255, 255, 0.03)', borderBottom: '1px solid var(--border-glass)', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '14px 16px' }}>Tenant / Bisnis</th>
                    <th style={{ padding: '14px 16px' }}>Subdomain</th>
                    <th style={{ padding: '14px 16px' }}>Paket & Limit</th>
                    <th style={{ padding: '14px 16px' }}>Status</th>
                    <th style={{ padding: '14px 16px' }}>Deposit (P1)</th>
                    <th style={{ padding: '14px 16px' }}>Masa Sewa</th>
                    <th style={{ padding: '14px 16px' }}>Username</th>
                    <th style={{ padding: '14px 16px' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTenants.map((t) => (
                    <tr key={t.tenant_id} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.04)' }}>
                      <td style={{ padding: '14px 16px' }}>
                        <strong>{t.business_name}</strong>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{t.email}</div>
                      </td>
                      <td style={{ padding: '14px 16px' }}>
                        {t.domain_name ? (
                          <span style={{ color: 'var(--accent-primary)', fontFamily: 'monospace' }}>
                            {t.domain_name}.lordaltren.in
                          </span>
                        ) : (
                          <span style={{ color: '#eab308', fontStyle: 'italic' }}>Belum Diprovisi</span>
                        )}
                      </td>
                      <td style={{ padding: '14px 16px' }}>
                        <span style={{
                          padding: '2px 8px',
                          borderRadius: '8px',
                          background: t.package_id === 'PACKAGE_1' ? 'rgba(59, 130, 246, 0.15)' : t.package_id === 'PACKAGE_2' ? 'rgba(94, 173, 182, 0.15)' : 'rgba(155, 122, 240, 0.15)',
                          color: t.package_id === 'PACKAGE_1' ? '#60a5fa' : t.package_id === 'PACKAGE_2' ? '#5eadb6' : '#c084fc',
                          fontWeight: '600',
                          fontSize: '11px'
                        }}>
                          {t.package_id} ({t.active_events_count || 0}/{t.max_event_limit} Event)
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px' }}>
                        <span style={{
                          padding: '3px 8px',
                          borderRadius: '6px',
                          fontSize: '11px',
                          fontWeight: '700',
                          background: t.tenant_status === 'ACTIVE' ? 'rgba(34, 197, 94, 0.15)' : t.tenant_status === 'PENDING_PROVISION' ? 'rgba(234, 179, 8, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                          color: t.tenant_status === 'ACTIVE' ? '#22c55e' : t.tenant_status === 'PENDING_PROVISION' ? '#facc15' : '#ef4444'
                        }}>
                          {t.tenant_status}
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px' }}>
                        {t.package_id === 'PACKAGE_1' ? (
                          <span style={{ fontWeight: '600', color: parseFloat(t.current_deposit_balance) > 0 ? '#22c55e' : '#ef4444' }}>
                            {formatCurrency(t.current_deposit_balance)}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>Flat Monthly</span>
                        )}
                      </td>
                      <td style={{ padding: '14px 16px', fontSize: '12px', color: 'var(--text-secondary)' }}>
                        {t.rental_start_date && t.rental_end_date ? (
                          `${new Date(t.rental_start_date).toLocaleDateString('id-ID')} — ${new Date(t.rental_end_date).toLocaleDateString('id-ID')}`
                        ) : (
                          '—'
                        )}
                      </td>
                      <td style={{ padding: '14px 16px', fontFamily: 'monospace', color: 'var(--text-secondary)' }}>
                        {t.tenant_username || '—'}
                      </td>
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn-outline"
                            onClick={() => openDetailModal(t)}
                            style={{ padding: '6px 12px', fontSize: '11px' }}
                          >
                            Detail
                          </button>
                          <button
                            type="button"
                            className="btn-outline"
                            onClick={() => handleResetTenantPassword(t)}
                            style={{ padding: '6px 12px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            title="Reset Password Akun Tenant"
                          >
                            <FiKey size={12} /> Reset PW
                          </button>
                          {t.tenant_status === 'ACTIVE' ? (
                            <button
                              type="button"
                              className="btn-outline"
                              onClick={() => openBlockModal(t)}
                              style={{ padding: '6px 12px', fontSize: '11px', color: '#f87171', borderColor: 'rgba(239, 68, 68, 0.4)' }}
                            >
                              <FiLock size={12} /> Block
                            </button>
                          ) : (t.tenant_status === 'BLOCKED' || t.tenant_status === 'EXPIRED') ? (
                            <button
                              type="button"
                              className="btn-outline"
                              onClick={() => handleReactivate(t)}
                              style={{ padding: '6px 12px', fontSize: '11px', color: '#22c55e', borderColor: 'rgba(34, 197, 94, 0.4)' }}
                            >
                              <FiCheck size={12} /> Aktifkan
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: Package Tiers Definition Overview */}
        {activeTab === 'packages' && (
          <div className="animate-fadeInUp" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
            {/* PACKAGE_1 */}
            <div className="glass-card" style={{ padding: '24px', borderTop: '4px solid #3b82f6' }}>
              <span style={{ color: '#60a5fa', fontSize: '12px', fontWeight: '700' }}>TIER 1</span>
              <h3 style={{ fontSize: '20px', fontWeight: '700', margin: '4px 0 12px' }}>PACKAGE_1 (Standard)</h3>
              <ul style={{ paddingLeft: '18px', fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.8 }}>
                <li><strong>Model Biaya:</strong> Pay-per-ticket (Rp 2.000 / tiket dari saldo deposit)</li>
                <li><strong>Biaya Sewa Bulanan:</strong> Rp 0 (Gratis)</li>
                <li><strong>Batas Event Aktif:</strong> Maksimal 2 Event</li>
                <li><strong>Mekanisme Deposit:</strong> Auto-block checkout jika saldo deposit ≤ 0</li>
                <li><strong>Cocok untuk:</strong> Komunitas kecil & penyelenggara baru</li>
              </ul>
            </div>

            {/* PACKAGE_2 */}
            <div className="glass-card" style={{ padding: '24px', borderTop: '4px solid #5eadb6' }}>
              <span style={{ color: '#5eadb6', fontSize: '12px', fontWeight: '700' }}>TIER 2 (POPULAR)</span>
              <h3 style={{ fontSize: '20px', fontWeight: '700', margin: '4px 0 12px' }}>PACKAGE_2 (Pro)</h3>
              <ul style={{ paddingLeft: '18px', fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.8 }}>
                <li><strong>Model Biaya:</strong> Rp 5.000.000 / bulan flat fee</li>
                <li><strong>Fee per Tiket:</strong> Rp 0 (Semua keuntungan milik EO)</li>
                <li><strong>Batas Event Aktif:</strong> Maksimal 6 Event</li>
                <li><strong>Mekanisme Deposit:</strong> Bebas deposit, verifikasi tanggal aktif</li>
                <li><strong>Fitur:</strong> Subdomain + opsi Custom Domain</li>
              </ul>
            </div>

            {/* PACKAGE_3 */}
            <div className="glass-card" style={{ padding: '24px', borderTop: '4px solid #9b7af0' }}>
              <span style={{ color: '#c084fc', fontSize: '12px', fontWeight: '700' }}>TIER 3</span>
              <h3 style={{ fontSize: '20px', fontWeight: '700', margin: '4px 0 12px' }}>PACKAGE_3 (Enterprise)</h3>
              <ul style={{ paddingLeft: '18px', fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.8 }}>
                <li><strong>Model Biaya:</strong> Flexible monthly duration flat fee</li>
                <li><strong>Fee per Tiket:</strong> Rp 0 (Bebas fee tiket)</li>
                <li><strong>Batas Event Aktif:</strong> Maksimal 10 Event</li>
                <li><strong>Mekanisme Deposit:</strong> Bebas deposit, multi-bulan rate</li>
                <li><strong>Fitur:</strong> Priority support, multi-staff scanner, unlimited kuota</li>
              </ul>
            </div>
          </div>
        )}
      </main>

      {/* ===== PROVISIONING MODAL ===== */}
      {provisionModal && selectedApplicant && (
        <div className="calc-modal-overlay" onClick={() => setProvisionModal(false)}>
          <div className="calc-modal glass-card-strong animate-fadeInUp" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '540px' }}>
            <button className="calc-modal-close" onClick={() => setProvisionModal(false)}>✕</button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
              <div style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                background: 'rgba(94, 173, 182, 0.15)',
                color: 'var(--accent-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <FiShield size={24} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '700' }}>Setujui Pendaftaran EO</h3>
                <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>
                  Backend otomatis membuat username @ordaldalam.in + password acak, lalu mengirim email approval ke {selectedApplicant.email}
                </p>
              </div>
            </div>

            {/* Applicant Summary */}
            <div style={{
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid var(--border-glass)',
              borderRadius: 'var(--radius-md)',
              padding: '12px 16px',
              fontSize: '12px',
              marginBottom: '20px',
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '8px'
            }}>
              <div>Pemesan: <strong>{selectedApplicant.business_name}</strong></div>
              <div>Paket: <strong>{selectedApplicant.package_id}</strong></div>
              <div>Email: <strong>{selectedApplicant.email}</strong></div>
              <div>WhatsApp: <strong>{selectedApplicant.whatsapp_number}</strong></div>
              <div>Durasi Sewa: <strong>{selectedApplicant.rental_days_bought} Hari</strong></div>
              <div>Total Bayar: <strong style={{ color: 'var(--accent-primary)' }}>{formatCurrency(selectedApplicant.amount_paid)}</strong></div>
            </div>

            {provisionError && (
              <div style={{
                padding: '10px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(239, 68, 68, 0.15)',
                color: '#f87171',
                fontSize: '12px',
                marginBottom: '16px'
              }}>
                {provisionError}
              </div>
            )}

            <form onSubmit={handleProvisionSubmit}>
              <div style={{
                background: 'rgba(34, 197, 94, 0.08)',
                border: '1px solid rgba(34, 197, 94, 0.25)',
                borderRadius: 'var(--radius-md)',
                padding: '12px 16px',
                fontSize: '12.5px',
                color: 'var(--text-secondary)',
                marginBottom: '16px',
                lineHeight: 1.6
              }}>
                Sistem otomatis membuat: <strong>username &lt;nama-eo&gt;@ordaldalam.in</strong> (suffix unik jika duplikat)
                + <strong>password acak sementara</strong>. EO wajib ganti password saat login pertama.
                Email approval dikirim otomatis — status pengiriman tercatat untuk admin.
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '16px', cursor: 'pointer' }}>
                <input type="checkbox" checked={manualMode} onChange={(e) => setManualMode(e.target.checked)} />
                Override manual (isi subdomain/username/password sendiri)
              </label>

              {manualMode && (
              <>
              {/* Subdomain Input */}
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Tetapkan Subdomain Platform
                </label>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  background: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden'
                }}>
                  <input
                    type="text"
                    value={subdomainInput}
                    onChange={(e) => setSubdomainInput(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                    placeholder="budi"
                    required
                    style={{
                      flex: 1,
                      padding: '10px 14px',
                      background: 'none',
                      border: 'none',
                      outline: 'none',
                      color: 'var(--accent-primary)',
                      fontWeight: '700',
                      fontSize: '14px'
                    }}
                  />
                  <span style={{ padding: '10px 14px', background: 'rgba(255, 255, 255, 0.06)', color: 'var(--text-muted)', fontSize: '13px' }}>
                    .lordaltren.in
                  </span>
                </div>
              </div>

              {/* Username Input */}
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Username Login Tenant
                </label>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '10px 14px',
                  background: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: 'var(--radius-md)'
                }}>
                  <input
                    type="text"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="budi_events"
                    required
                    style={{ flex: 1, background: 'none', border: 'none', outline: 'none', color: 'var(--text-primary)', fontSize: '14px' }}
                  />
                </div>
              </div>

              {/* Password Input */}
              <div style={{ marginBottom: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <label style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)' }}>
                    Password Sementara
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
                      let randStr = '';
                      for (let i = 0; i < 6; i++) randStr += chars.charAt(Math.floor(Math.random() * chars.length));
                      setPasswordInput(`Pass@${randStr}`);
                    }}
                    style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', fontSize: '11px', cursor: 'pointer' }}
                  >
                    🎲 Acak Ulang Password
                  </button>
                </div>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '10px 14px',
                  background: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: 'var(--radius-md)'
                }}>
                  <input
                    type="text"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Temporary Password"
                    required
                    style={{ flex: 1, background: 'none', border: 'none', outline: 'none', color: '#60a5fa', fontWeight: 'bold', fontSize: '14px', fontFamily: 'monospace' }}
                  />
                </div>
              </div>

              {/* Custom Domain (Optional) */}
              <div style={{ marginBottom: '24px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Custom Domain Pribadi (Opsional)
                </label>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '10px 14px',
                  background: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: 'var(--radius-md)'
                }}>
                  <input
                    type="text"
                    value={customDomainInput}
                    onChange={(e) => setCustomDomainInput(e.target.value)}
                    placeholder="contoh: tiket.budifest.com"
                    style={{ flex: 1, background: 'none', border: 'none', outline: 'none', color: 'var(--text-primary)', fontSize: '13px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px' }}>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setProvisionModal(false)}
                  style={{ flex: 1 }}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={isProvisioning}
                  style={{ flex: 1.5, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
                >
                  {isProvisioning ? 'Memproses...' : <><FiCheck size={16} /> Setujui & Buat Akun Otomatis</>}
                </button>
              </div>
              </>
              )}
              {!manualMode && (
                <div style={{ display: 'flex', gap: '12px' }}>
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => setProvisionModal(false)}
                    style={{ flex: 1 }}
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={isProvisioning}
                    style={{ flex: 1.5, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
                  >
                    {isProvisioning ? 'Memproses...' : <><FiCheck size={16} /> Setujui & Buat Akun Otomatis</>}
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* ===== DISPATCH NOTIFICATION MODAL ===== */}
      {dispatchModal && dispatchData && (
        <div className="calc-modal-overlay" onClick={() => setDispatchModal(false)}>
          <div className="calc-modal glass-card-strong animate-fadeInUp" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '580px' }}>
            <button className="calc-modal-close" onClick={() => setDispatchModal(false)}>✕</button>

            <div style={{ textAlign: 'center', marginBottom: '18px' }}>
              <div style={{
                width: '56px',
                height: '56px',
                borderRadius: '50%',
                background: 'rgba(34, 197, 94, 0.15)',
                color: '#22c55e',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 12px'
              }}>
                <FiCheckCircle size={32} />
              </div>
              <h3 style={{ fontSize: '20px', fontWeight: '800', margin: '0 0 6px' }}>
                Tenant Berhasil Diprovisi! 🎉
              </h3>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>
                Kredensial login telah dibuat di database. Kirimkan pesan resmi di bawah ini ke pemesan.
              </p>
            </div>

            {/* Generated Credentials Highlights */}
            <div style={{
              background: 'rgba(94, 173, 182, 0.08)',
              border: '1px solid rgba(94, 173, 182, 0.25)',
              borderRadius: 'var(--radius-md)',
              padding: '14px 18px',
              fontSize: '13px',
              marginBottom: '16px'
            }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div>Subdomain: <strong style={{ color: 'var(--accent-primary)' }}>{dispatchData.domain_name}.lordaltren.in</strong></div>
                <div>Paket: <strong>{dispatchData.package_id}</strong></div>
                <div>Username: <strong style={{ fontFamily: 'monospace' }}>{dispatchData.tenant_username}</strong></div>
                <div>Password: <strong style={{ fontFamily: 'monospace', color: '#60a5fa' }}>{dispatchData.temporary_password}</strong></div>
                <div style={{ gridColumn: '1 / -1' }}>
                  Email approval: <strong style={{ color: dispatchData.email_delivery_status === 'SENT' ? '#22c55e' : '#f87171' }}>
                    {dispatchData.email_delivery_status || 'SKIPPED'}
                  </strong>
                  {dispatchData.email_delivery_error && (
                    <span style={{ color: 'var(--text-muted)' }}> — {dispatchData.email_delivery_error}</span>
                  )}
                    {dispatchData.email_delivery_status === 'FAILED' && (
                      <button type="button" onClick={handleResendEmail} disabled={resendLoading}
                        style={{ marginLeft: '10px', padding: '4px 12px', fontSize: '11px', background: 'rgba(34, 197, 94, 0.15)', border: '1px solid rgba(34, 197, 94, 0.4)', borderRadius: '6px', color: '#22c55e', cursor: resendLoading ? 'wait' : 'pointer', fontWeight: '600' }}>
                        {resendLoading ? 'Mengirim…' : 'Kirim Ulang Email'}
                      </button>
                    )}
                    {resendError && (
                      <span style={{ color: '#f87171', marginLeft: '8px', fontSize: '12px' }}> — {resendError}</span>
                    )}
                </div>
              </div>
            </div>

            {/* Formatted Dispatch Message Preview */}
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Format Pesan WhatsApp / Email Siap Kirim:
              </label>
              <textarea
                readOnly
                value={dispatchData?.dispatch?.message || ''}
                rows={8}
                style={{
                  width: '100%',
                  padding: '12px',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: '12px',
                  lineHeight: '1.5',
                  fontFamily: 'monospace',
                  resize: 'none',
                  outline: 'none'
                }}
              />
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <a
                href={dispatchData?.dispatch?.wa_click_link}
                target="_blank"
                rel="noreferrer"
                className="btn-primary"
                style={{
                  flex: 1.4,
                  minWidth: '220px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  background: '#25D366',
                  color: '#ffffff',
                  textDecoration: 'none',
                  padding: '12px'
                }}
              >
                <FiSend size={16} /> Kirim via WhatsApp (wa.me)
              </a>

              <button
                type="button"
                className="btn-outline"
                onClick={copyDispatchMessage}
                style={{ flex: 1, minWidth: '160px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                {copied ? <><FiCheck size={16} color="#22c55e" /> Tersalin!</> : <><FiCopy size={16} /> Salin Pesan</>}
              </button>

              <button
                type="button"
                className="btn-outline"
                onClick={() => {
                  setDispatchModal(false);
                  navigate('/login');
                }}
                style={{ width: '100%', marginTop: '4px', textAlign: 'center' }}
              >
                Uji Coba Login dengan Kredensial Ini →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== REJECT MODAL ===== */}
      {rejectModal && selectedApplicant && (
        <div className="calc-modal-overlay" onClick={() => setRejectModal(false)}>
          <div className="calc-modal glass-card-strong animate-fadeInUp" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '460px' }}>
            <button className="calc-modal-close" onClick={() => setRejectModal(false)}>✕</button>
            <h3 style={{ margin: '0 0 6px', fontSize: '17px', fontWeight: '700' }}>Tolak Pendaftaran</h3>
            <p style={{ margin: '0 0 16px', fontSize: '12px', color: 'var(--text-muted)' }}>
              {selectedApplicant.business_name} ({selectedApplicant.email}) — kredensial tidak akan dibuat.
            </p>
            {rejectError && (
              <div style={{ padding: '10px 14px', borderRadius: 'var(--radius-md)', background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', fontSize: '12px', marginBottom: '16px' }}>
                {rejectError}
              </div>
            )}
            <form onSubmit={handleRejectSubmit}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Alasan penolakan (opsional)
              </label>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                rows={3}
                placeholder="Contoh: Dokumen tidak lengkap..."
                style={{ width: '100%', padding: '10px 14px', background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', color: 'var(--text-primary)', fontSize: '13px', outline: 'none', resize: 'vertical', marginBottom: '16px' }}
              />
              <div style={{ display: 'flex', gap: '12px' }}>
                <button type="button" className="btn-outline" onClick={() => setRejectModal(false)} style={{ flex: 1 }}>Batal</button>
                <button type="submit" className="btn-primary" disabled={isRejecting} style={{ flex: 1.5, background: '#dc2626' }}>
                  {isRejecting ? 'Memproses...' : 'Tolak Pendaftaran'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===== EO DETAIL MODAL ===== */}
      {detailModal && (
        <div className="calc-modal-overlay" onClick={() => setDetailModal(false)}>
          <div className="calc-modal glass-card-strong animate-fadeInUp" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '640px', maxHeight: '85vh', overflowY: 'auto' }}>
            <button className="calc-modal-close" onClick={() => setDetailModal(false)}>✕</button>
            <h3 style={{ margin: '0 0 16px', fontSize: '18px', fontWeight: '700' }}>Detail EO</h3>
            {detailLoading && <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Memuat...</p>}
            {detailData && !detailLoading && detailData.error && (
              <p style={{ fontSize: '13px', color: '#f87171' }}>{detailData.error}</p>
            )}
            {detailData && !detailLoading && !detailData.error && (
              <div style={{ fontSize: '13px', lineHeight: 1.9 }}>
                <h4 style={{ margin: '0 0 8px', fontSize: '13px', color: 'var(--accent-primary)' }}>IDENTITAS EO</h4>
                <div>Nama Lengkap: <strong>{detailData.contact_name || '—'}</strong></div>
                <div>Nama Perusahaan / EO: <strong>{detailData.business_name}</strong></div>
                <div>Email: <strong>{detailData.email}</strong></div>
                <div>WhatsApp: <strong>{detailData.whatsapp_number || '—'}</strong></div>
                <div>Username: <strong style={{ fontFamily: 'monospace' }}>{detailData.tenant_username || 'Belum diprovisi'}</strong></div>
                <div>Status: <strong>{detailData.tenant_status}</strong></div>
                <div>Registrasi: <strong>{detailData.registered_at ? new Date(detailData.registered_at).toLocaleString('id-ID') : '—'}</strong></div>
                <div>Approval: <strong>{detailData.approved_at ? new Date(detailData.approved_at).toLocaleString('id-ID') : '—'}</strong></div>
                <div>Email approval: <strong>{detailData.email_delivery_status || '—'}</strong>
                  {detailData.email_delivery_error && <span style={{ color: 'var(--text-muted)' }}> ({detailData.email_delivery_error})</span>}
                </div>
                {detailData.tenant_status === 'BLOCKED' && (
                  <>
                    <div>Diblokir oleh: <strong>{detailData.blocked_by_username || detailData.blocked_by || '—'}</strong></div>
                    <div>Waktu block: <strong>{detailData.blocked_at ? new Date(detailData.blocked_at).toLocaleString('id-ID') : '—'}</strong></div>
                    <div>Alasan: <strong>{detailData.block_reason || '—'}</strong></div>
                    {detailData.block_note && <div>Catatan: <strong>{detailData.block_note}</strong></div>}
                  </>
                )}
                <h4 style={{ margin: '16px 0 8px', fontSize: '13px', color: 'var(--accent-primary)' }}>AKTIVITAS EO</h4>
                <div>Total event dibuat: <strong>{detailData.total_events}</strong> (aktif: {detailData.active_events}, nonaktif: {detailData.inactive_events})</div>
                <div>Order PAID: <strong>{detailData.paid_orders}</strong> — Tiket terjual: <strong>{detailData.tickets_sold}</strong></div>
                <div>Last login: <strong>{detailData.last_login_at ? new Date(detailData.last_login_at).toLocaleString('id-ID') : 'Belum pernah'}</strong></div>
                {detailData.recent_events && detailData.recent_events.length > 0 && (
                  <>
                    <h4 style={{ margin: '16px 0 8px', fontSize: '13px', color: 'var(--accent-primary)' }}>EVENT TERBARU</h4>
                    {detailData.recent_events.map((ev) => (
                      <div key={ev.event_id} style={{ padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                        {ev.event_name} — {ev.is_active ? 'Aktif' : 'Nonaktif'} ({ev.tier_count} tier)
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===== BLOCK MODAL ===== */}
      {blockModal && blockTarget && (
        <div className="calc-modal-overlay" onClick={() => setBlockModal(false)}>
          <div className="calc-modal glass-card-strong animate-fadeInUp" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '460px' }}>
            <button className="calc-modal-close" onClick={() => setBlockModal(false)}>✕</button>
            <h3 style={{ margin: '0 0 6px', fontSize: '17px', fontWeight: '700' }}>Blokir EO</h3>
            <p style={{ margin: '0 0 16px', fontSize: '12px', color: 'var(--text-muted)' }}>
              {blockTarget.business_name} ({blockTarget.email}) — login & semua aktivitas backend dihentikan. Data tidak dihapus.
            </p>
            {blockError && (
              <div style={{ padding: '10px 14px', borderRadius: 'var(--radius-md)', background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', fontSize: '12px', marginBottom: '16px' }}>
                {blockError}
              </div>
            )}
            <form onSubmit={handleBlockSubmit}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Alasan block (wajib)
              </label>
              <textarea
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                rows={3}
                required
                placeholder="Contoh: Manipulasi data tiket / pelanggaran Terms & Conditions..."
                style={{ width: '100%', padding: '10px 14px', background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', color: 'var(--text-primary)', fontSize: '13px', outline: 'none', resize: 'vertical', marginBottom: '12px' }}
              />
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Catatan admin (opsional)
              </label>
              <textarea
                value={blockNote}
                onChange={(e) => setBlockNote(e.target.value)}
                rows={2}
                placeholder="Catatan internal..."
                style={{ width: '100%', padding: '10px 14px', background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', color: 'var(--text-primary)', fontSize: '13px', outline: 'none', resize: 'vertical', marginBottom: '16px' }}
              />
              <div style={{ display: 'flex', gap: '12px' }}>
                <button type="button" className="btn-outline" onClick={() => setBlockModal(false)} style={{ flex: 1 }}>Batal</button>
                <button type="submit" className="btn-primary" disabled={isBlocking} style={{ flex: 1.5, background: '#dc2626' }}>
                  {isBlocking ? 'Memproses...' : <><FiLock size={14} /> Blokir EO</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Detail Audit Pembeli & Anti-Kecurangan */}
      {selectedAudit && (
        <div className="calc-modal-overlay" onClick={() => setSelectedAudit(null)}>
          <div className="calc-modal glass-card-strong animate-fadeInUp" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '680px', maxHeight: '88vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px', gap: '12px' }}>
              <div>
                <h3 style={{ margin: '0 0 4px 0', fontSize: '18px' }}>Detail Audit Tiket & Anti-Kecurangan</h3>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
                  QR: {selectedAudit.qr_code_hash} • Order: {selectedAudit.order_id}
                </div>
              </div>
              <button type="button" className="btn-outline" onClick={() => setSelectedAudit(null)} style={{ padding: '6px 12px', fontSize: '12px' }}>
                Tutup
              </button>
            </div>

            {/* Anti-Fraud Issues Box */}
            <div style={{
              padding: '14px 16px',
              borderRadius: '12px',
              marginBottom: '16px',
              background: selectedAudit.risk_level === 'HIGH' ? 'rgba(220, 38, 38, 0.1)' : selectedAudit.risk_level === 'WARNING' ? 'rgba(217, 119, 6, 0.1)' : 'rgba(22, 163, 74, 0.1)',
              border: `1px solid ${selectedAudit.risk_level === 'HIGH' ? 'rgba(220, 38, 38, 0.35)' : selectedAudit.risk_level === 'WARNING' ? 'rgba(217, 119, 6, 0.35)' : 'rgba(22, 163, 74, 0.35)'}`
            }}>
              <div style={{ fontWeight: '700', fontSize: '13.5px', marginBottom: '6px', color: selectedAudit.risk_level === 'HIGH' ? '#dc2626' : selectedAudit.risk_level === 'WARNING' ? '#b45309' : '#15803d' }}>
                {selectedAudit.issues?.length > 0
                  ? `⚠️ Ditemukan ${selectedAudit.issues.length} Catatan / Indikasi Masalah (${selectedAudit.risk_level})`
                  : '✅ Tidak Ada Indikasi Kecurangan (Tiket & Transaksi Aman)'}
              </div>
              {selectedAudit.issues?.length > 0 ? (
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12.5px', color: 'var(--text-primary)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {selectedAudit.issues.map((iss, i) => (
                    <li key={i}><strong>{iss.label}:</strong> {iss.detail}</li>
                  ))}
                </ul>
              ) : (
                <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                  Pembayaran lunas, log scanner valid, tidak ada duplikasi scan ataupun anomali pembelian.
                </p>
              )}
            </div>

            {/* Detail Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', padding: '14px', borderRadius: '12px', background: 'var(--bg-primary)', border: '1px solid var(--border-glass)', marginBottom: '16px', fontSize: '13px' }}>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>NAMA PEMBELI</div>
                <strong>{selectedAudit.customer_name}</strong>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>EMAIL & WHATSAPP</div>
                <div>{selectedAudit.customer_email}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{selectedAudit.customer_phone || '—'}</div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>EVENT & EO (TENANT)</div>
                <strong>{selectedAudit.event_name}</strong>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>EO: {selectedAudit.tenant_name} ({selectedAudit.tenant_domain}.lordaltren.in)</div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>TIKET & PEMBAYARAN</div>
                <strong>{selectedAudit.tier_name} • {formatCurrency(selectedAudit.unit_price)}</strong>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Status Tiket: {selectedAudit.ticket_status} • Order: {selectedAudit.order_status} ({selectedAudit.payment_method || 'QRIS'})</div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>JUMLAH TIKET PEMBELI DI EVENT INI</div>
                <strong>{selectedAudit.buyer_event_ticket_count} Tiket</strong>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>STATUS REFUND</div>
                <strong>{selectedAudit.refund_status || 'Tidak ada pengajuan'}</strong>
                {selectedAudit.refund_reason && <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Alasan: {selectedAudit.refund_reason}</div>}
              </div>
            </div>

            {/* Riwayat Scan Gate (Siapa yang Scan) */}
            <div style={{ padding: '14px', borderRadius: '12px', background: 'var(--bg-primary)', border: '1px solid var(--border-glass)' }}>
              <div style={{ fontWeight: '700', fontSize: '13px', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <FiSmartphone size={15} color="var(--accent-primary)" /> Riwayat Scan Gate ({selectedAudit.scan_history?.length || 0} Log)
              </div>
              {selectedAudit.scan_history && selectedAudit.scan_history.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {selectedAudit.scan_history.map((log) => (
                    <div key={log.checkin_id} style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-glass)', fontSize: '12.5px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <div>
                        <strong>{log.staff_name || 'Staff Tidak Dikenal'}</strong>{' '}
                        <span style={{ fontSize: '11px', color: 'var(--accent-primary)' }}>({log.staff_role || 'SCANNER'})</span>
                        <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>Key: {log.staff_key || '—'}</div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontWeight: '600' }}>{new Date(log.timestamp).toLocaleString('id-ID')}</div>
                        <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{log.online_offline} • {log.sync_status}</div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                  Belum ada catatan scan dari aplikasi staff untuk tiket ini.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Buat Akun Tenant Baru (Langsung Aktif) */}
      {createTenantModal && (
        <div className="calc-modal-overlay" onClick={() => setCreateTenantModal(false)}>
          <div className="calc-modal glass-card-strong animate-fadeInUp" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '500px' }}>
            <h3 style={{ margin: '0 0 6px 0', fontSize: '18px' }}>Buat Akun Tenant (EO) Baru</h3>
            <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginBottom: '16px' }}>
              Akun EO langsung berstatus <strong>ACTIVE</strong> dan siap digunakan untuk login & membuat event.
            </p>
            {createTenantError && (
              <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'rgba(220, 38, 38, 0.12)', color: '#dc2626', fontSize: '12.5px', marginBottom: '12px' }}>
                {createTenantError}
              </div>
            )}
            <form onSubmit={handleCreateTenantSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px' }}>Nama EO / Bisnis *</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Nusantara Live Concert"
                  value={newTenantForm.name}
                  onChange={(e) => setNewTenantForm({ ...newTenantForm, name: e.target.value })}
                  style={{ width: '100%', padding: '10px 12px', background: 'var(--bg-primary)', border: '1px solid var(--border-glass)', borderRadius: '8px', color: 'var(--text-primary)', fontSize: '13px' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px' }}>Email Resmi EO *</label>
                <input
                  type="email"
                  required
                  placeholder="eo@contoh.com"
                  value={newTenantForm.email}
                  onChange={(e) => setNewTenantForm({ ...newTenantForm, email: e.target.value })}
                  style={{ width: '100%', padding: '10px 12px', background: 'var(--bg-primary)', border: '1px solid var(--border-glass)', borderRadius: '8px', color: 'var(--text-primary)', fontSize: '13px' }}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px' }}>Subdomain (opsional)</label>
                  <input
                    type="text"
                    placeholder="nusantara"
                    value={newTenantForm.domain_name}
                    onChange={(e) => setNewTenantForm({ ...newTenantForm, domain_name: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', background: 'var(--bg-primary)', border: '1px solid var(--border-glass)', borderRadius: '8px', color: 'var(--text-primary)', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px' }}>Paket Layanan</label>
                  <select
                    value={newTenantForm.package_id}
                    onChange={(e) => setNewTenantForm({ ...newTenantForm, package_id: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', background: 'var(--bg-primary)', border: '1px solid var(--border-glass)', borderRadius: '8px', color: 'var(--text-primary)', fontSize: '13px' }}
                  >
                    <option value="PACKAGE_1">Paket 1 (Standard - Max 2 Event)</option>
                    <option value="PACKAGE_2">Paket 2 (Pro - Max 6 Event)</option>
                    <option value="PACKAGE_3">Paket 3 (Enterprise - Max 10 Event)</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px' }}>Username (opsional)</label>
                  <input
                    type="text"
                    placeholder="otomatis @ordaldalam.in"
                    value={newTenantForm.tenant_username}
                    onChange={(e) => setNewTenantForm({ ...newTenantForm, tenant_username: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', background: 'var(--bg-primary)', border: '1px solid var(--border-glass)', borderRadius: '8px', color: 'var(--text-primary)', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px' }}>Password (opsional)</label>
                  <input
                    type="text"
                    placeholder="kosongkan = acak otomatis"
                    value={newTenantForm.password}
                    onChange={(e) => setNewTenantForm({ ...newTenantForm, password: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', background: 'var(--bg-primary)', border: '1px solid var(--border-glass)', borderRadius: '8px', color: 'var(--text-primary)', fontSize: '13px' }}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
                <button type="button" className="btn-outline" onClick={() => setCreateTenantModal(false)} style={{ flex: 1 }}>Batal</button>
                <button type="submit" className="btn-primary" disabled={creatingTenant} style={{ flex: 1.5 }}>
                  {creatingTenant ? 'Membuat Akun...' : <><FiUserPlus size={14} /> Buat & Aktifkan Akun</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Kredensial Akun Tenant (Hasil Buat Akun / Reset Password) */}
      {credentialModal && (
        <div className="calc-modal-overlay" onClick={() => setCredentialModal(null)}>
          <div className="calc-modal glass-card-strong animate-fadeInUp" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '460px' }}>
            <h3 style={{ margin: '0 0 6px 0', fontSize: '18px', color: '#15803d' }}>✅ {credentialModal.title}</h3>
            <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginBottom: '14px' }}>
              Salin kredensial berikut dan berikan kepada Event Organizer:
            </p>
            <div style={{ padding: '14px', borderRadius: '10px', background: 'var(--bg-primary)', border: '1px solid var(--border-glass)', fontFamily: 'monospace', fontSize: '12.5px', lineHeight: 1.7, marginBottom: '14px' }}>
              <div><strong>EO:</strong> {credentialModal.name}</div>
              <div><strong>Subdomain:</strong> {credentialModal.domain_name}.lordaltren.in</div>
              <div><strong>Username:</strong> {credentialModal.tenant_username}</div>
              <div><strong>Password Sementara:</strong> <span style={{ color: 'var(--accent-primary)', fontWeight: '800' }}>{credentialModal.temp_password}</span></div>
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                className="btn-primary"
                style={{ flex: 1 }}
                onClick={() => {
                  const text = `Akun L'OrdalTre.in EO\nNama: ${credentialModal.name}\nSubdomain: ${credentialModal.domain_name}\nUsername: ${credentialModal.tenant_username}\nPassword: ${credentialModal.temp_password}`;
                  navigator.clipboard.writeText(text);
                  setCredCopied(true);
                  setTimeout(() => setCredCopied(false), 2000);
                }}
              >
                {credCopied ? <><FiCheck size={14} /> Tersalin!</> : <><FiCopy size={14} /> Salin Kredensial</>}
              </button>
              <button type="button" className="btn-outline" onClick={() => setCredentialModal(null)}>Tutup</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
